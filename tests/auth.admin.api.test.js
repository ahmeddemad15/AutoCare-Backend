import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import authRoutes from "../routes/auth/auth.routes.js";
import userRoutes from "../routes/user/user.routes.js";
import adminRoutes from "../routes/admin/admin.routes.js";
import { User } from "../models/user/user.model.js";
import { ServiceCenter } from "../models/center/center.model.js";

let mongo;
let server;
let baseUrl;

before(async () => {
  process.env.JWT_SECRET = "test-secret";
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/admin", adminRoutes);

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

async function request(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

test("register, login, profile and admin center approval", async () => {
  const invalid = await request("/auth/register", {
    method: "POST",
    body: { name: "Al", email: "bad", password: "123" },
  });
  assert.equal(invalid.status, 400);

  const owner = await request("/auth/register", {
    method: "POST",
    body: { name: "Car Owner", email: "Owner@Example.com", phone: "01012345678", password: "password123" },
  });
  assert.equal(owner.status, 201);
  assert.equal(owner.data.user.email, "owner@example.com");
  assert.equal(owner.data.user.role, "owner");
  assert.equal(owner.data.user.password, undefined);

  const duplicate = await request("/auth/register", {
    method: "POST",
    body: { name: "Again", email: "owner@example.com", password: "password123" },
  });
  assert.equal(duplicate.status, 409);

  const wrongPassword = await request("/auth/login", {
    method: "POST",
    body: { email: "owner@example.com", password: "wrong-password" },
  });
  assert.equal(wrongPassword.status, 401);

  const login = await request("/auth/login", {
    method: "POST",
    body: { email: "owner@example.com", password: "password123" },
  });
  assert.equal(login.status, 200);
  const ownerToken = login.data.token;

  assert.equal((await request("/users/me")).status, 401);
  const me = await request("/users/me", { token: ownerToken });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.name, "Car Owner");

  const updated = await request("/users/me", {
    method: "PATCH",
    token: ownerToken,
    body: { name: "Updated Owner", role: "admin" },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.user.name, "Updated Owner");
  assert.equal(updated.data.user.role, "owner");

  assert.equal((await request("/admin/users", { token: ownerToken })).status, 403);

  const centerSignup = await request("/auth/register", {
    method: "POST",
    body: {
      name: "Center Owner",
      email: "center@example.com",
      phone: "01112345678",
      password: "password123",
      accountType: "center",
      centerName: "AutoFix",
      centerAddress: "Cairo",
    },
  });
  assert.equal(centerSignup.status, 201);
  assert.equal(centerSignup.data.application.status, "pending");

  const rejectedSignup = await request("/auth/register", {
    method: "POST",
    body: {
      name: "Other Center",
      email: "other@example.com",
      phone: "01212345678",
      password: "password123",
      accountType: "center",
      centerName: "Other",
    },
  });

  await User.create({ name: "Admin", email: "admin@example.com", password: "password123", role: "admin" });
  const adminLogin = await request("/auth/login", {
    method: "POST",
    body: { email: "admin@example.com", password: "password123" },
  });
  const adminToken = adminLogin.data.token;

  const users = await request("/admin/users", { token: adminToken });
  assert.equal(users.status, 200);
  assert.equal(users.data.users.length, 4);

  const otherUser = await request(`/users/${owner.data.user._id}`, { token: adminToken });
  assert.equal(otherUser.status, 200);

  const pending = await request("/admin/center-applications", { token: adminToken });
  assert.equal(pending.data.applications.length, 2);

  const approved = await request(
    `/admin/center-applications/${centerSignup.data.application._id}/approve`,
    { method: "PATCH", token: adminToken },
  );
  assert.equal(approved.status, 200);
  assert.equal(approved.data.center.status, "approved");
  assert.equal((await User.findOne({ email: "center@example.com" })).role, "center");

  const approveAgain = await request(
    `/admin/center-applications/${centerSignup.data.application._id}/approve`,
    { method: "PATCH", token: adminToken },
  );
  assert.equal(approveAgain.status, 409);

  const noReason = await request(
    `/admin/center-applications/${rejectedSignup.data.application._id}/reject`,
    { method: "PATCH", token: adminToken, body: {} },
  );
  assert.equal(noReason.status, 400);
  const rejected = await request(
    `/admin/center-applications/${rejectedSignup.data.application._id}/reject`,
    { method: "PATCH", token: adminToken, body: { reason: "Missing documents" } },
  );
  assert.equal(rejected.data.application.status, "rejected");

  const centers = await request("/admin/centers?status=approved", { token: adminToken });
  assert.equal(centers.data.centers.length, 1);
  assert.equal(centers.data.centers[0].owner.email, "center@example.com");
  assert.equal(await ServiceCenter.countDocuments(), 1);

  const suspend = await request(`/admin/users/${owner.data.user._id}/status`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "suspended" },
  });
  assert.equal(suspend.data.user.status, "suspended");
  assert.equal((await request("/users/me", { token: ownerToken })).status, 403);
  const suspendedLogin = await request("/auth/login", {
    method: "POST",
    body: { email: "owner@example.com", password: "password123" },
  });
  assert.equal(suspendedLogin.status, 403);
});
