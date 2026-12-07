import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import serviceRoutes from "../routes/service/service.routes.js";
import reportRoutes from "../routes/report/report.routes.js";
import { Service } from "../models/service/service.model.js";
import { Report } from "../models/report/report.model.js";
import { User } from "../models/user/user.model.js";

const JWT_SECRET = "test-secret";
process.env.JWT_SECRET = JWT_SECRET;

let mongo;
let server;
let baseUrl;
let adminToken;
let ownerToken;
let adminId;
let ownerId;

function tokenFor(user) {
  return jwt.sign({ role: user.role }, JWT_SECRET, {
    subject: user._id.toString(),
    expiresIn: "1h",
  });
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const admin = await User.create({
    name: "Test Admin",
    email: "admin@example.com",
    password: "password123",
    role: "admin",
  });
  const owner = await User.create({
    name: "Test Owner",
    email: "owner@example.com",
    password: "password123",
    role: "owner",
  });
  adminId = admin._id.toString();
  ownerId = owner._id.toString();
  adminToken = tokenFor(admin);
  ownerToken = tokenFor(owner);

  const app = express();
  app.use(express.json());
  app.use("/api/services", serviceRoutes);
  app.use("/api/reports", reportRoutes);

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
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

async function request(path, { method = "GET", body, token, form } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: form || (body === undefined ? undefined : JSON.stringify(body)),
  });

  return { response, data: await response.json() };
}

const validService = {
  name: "Oil and filter change",
  description: "Full engine oil change with a new oil filter and a 20 point check.",
  category: "Maintenance",
  price: 450,
};

test("service and report routes validate, persist and authorize", async () => {
  // --- services: auth and validation ---
  const anonymousCreate = await request("/api/services", { method: "POST", body: validService });
  assert.equal(anonymousCreate.response.status, 401);
  assert.equal(anonymousCreate.data.message, "Authentication required.");

  const ownerCreate = await request("/api/services", {
    method: "POST",
    body: validService,
    token: ownerToken,
  });
  assert.equal(ownerCreate.response.status, 403);

  const missingPrice = await request("/api/services", {
    method: "POST",
    body: { name: "Brake check", description: "Check the brake pads and discs.", category: "brakes" },
    token: adminToken,
  });
  assert.equal(missingPrice.response.status, 400);
  assert.equal(missingPrice.data.message, "Service price is required.");

  const negativePrice = await request("/api/services", {
    method: "POST",
    body: { ...validService, price: -10 },
    token: adminToken,
  });
  assert.equal(negativePrice.response.status, 400);
  assert.equal(negativePrice.data.message, "Price cannot be negative.");

  const created = await request("/api/services", {
    method: "POST",
    body: validService,
    token: adminToken,
  });
  assert.equal(created.response.status, 201);
  const serviceId = created.data.service._id;
  assert.equal(created.data.service.name, validService.name);
  assert.equal(created.data.service.category, "maintenance");
  assert.equal(created.data.service.price, 450);
  assert.equal(created.data.service.isActive, true);
  assert.equal(created.data.service.imagePublicId, undefined);

  const saved = await Service.findById(serviceId).lean();
  assert.equal(saved.name, validService.name);
  assert.equal(saved.isActive, true);

  // --- services: reads ---
  const active = await request("/api/services/active");
  assert.equal(active.response.status, 200);
  assert.equal(active.data.services.length, 1);
  assert.equal(active.data.total, 1);

  const adminList = await request("/api/services?search=oil", { token: adminToken });
  assert.equal(adminList.response.status, 200);
  assert.equal(adminList.data.services.length, 1);

  const emptySearch = await request("/api/services?search=tyres", { token: adminToken });
  assert.equal(emptySearch.data.services.length, 0);

  const single = await request(`/api/services/${serviceId}`);
  assert.equal(single.response.status, 200);
  assert.equal(single.data.service._id, serviceId);

  const badId = await request("/api/services/not-an-id");
  assert.equal(badId.response.status, 400);
  assert.equal(badId.data.message, "Invalid service id.");

  const missing = await request(`/api/services/${new mongoose.Types.ObjectId()}`);
  assert.equal(missing.response.status, 404);

  // --- services: update and status ---
  const updated = await request(`/api/services/${serviceId}`, {
    method: "PUT",
    body: { price: 500, description: "Oil change with filter, plus a free wash." },
    token: adminToken,
  });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.data.service.price, 500);
  assert.equal((await Service.findById(serviceId).lean()).price, 500);

  const invalidPrice = await request(`/api/services/${serviceId}`, {
    method: "PUT",
    body: { price: "not a number" },
    token: adminToken,
  });
  assert.equal(invalidPrice.response.status, 400);

  const disabled = await request(`/api/services/${serviceId}/status`, {
    method: "PATCH",
    body: { isActive: false },
    token: adminToken,
  });
  assert.equal(disabled.response.status, 200);
  assert.equal(disabled.data.service.isActive, false);
  assert.equal((await Service.findById(serviceId).lean()).isActive, false);

  const activeAfterDisable = await request("/api/services/active");
  assert.equal(activeAfterDisable.data.services.length, 0);

  const inactiveList = await request("/api/services?isActive=false", { token: adminToken });
  assert.equal(inactiveList.data.services.length, 1);

  const flipped = await request(`/api/services/${serviceId}/status`, {
    method: "PATCH",
    token: adminToken,
  });
  assert.equal(flipped.response.status, 200);
  assert.equal(flipped.data.service.isActive, true);

  const badStatus = await request(`/api/services/${serviceId}/status`, {
    method: "PATCH",
    body: { isActive: "maybe" },
    token: adminToken,
  });
  assert.equal(badStatus.response.status, 400);

  // --- uploads: multer guards ---
  const wrongType = new FormData();
  wrongType.append("name", "Wash");
  wrongType.append("description", "Exterior car wash with drying.");
  wrongType.append("category", "cleaning");
  wrongType.append("price", "100");
  wrongType.append("image", new Blob(["hello"], { type: "text/plain" }), "notes.txt");
  const wrongTypeResponse = await request("/api/services", {
    method: "POST",
    form: wrongType,
    token: adminToken,
  });
  assert.equal(wrongTypeResponse.response.status, 400);
  assert.equal(wrongTypeResponse.data.message, "Only JPG, PNG or WebP images are allowed.");

  const tooBig = new FormData();
  tooBig.append("name", "Wash");
  tooBig.append("description", "Exterior car wash with drying.");
  tooBig.append("category", "cleaning");
  tooBig.append("price", "100");
  tooBig.append("image", new Blob([new Uint8Array(6 * 1024 * 1024)], { type: "image/png" }), "big.png");
  const tooBigResponse = await request("/api/services", {
    method: "POST",
    form: tooBig,
    token: adminToken,
  });
  assert.equal(tooBigResponse.response.status, 400);
  assert.equal(tooBigResponse.data.message, "Image is too large. Maximum size is 5MB.");

  const notConfigured = new FormData();
  notConfigured.append("name", "Wash");
  notConfigured.append("description", "Exterior car wash with drying.");
  notConfigured.append("category", "cleaning");
  notConfigured.append("price", "100");
  notConfigured.append("image", new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }), "small.png");
  const notConfiguredResponse = await request("/api/services", {
    method: "POST",
    form: notConfigured,
    token: adminToken,
  });
  assert.equal(notConfiguredResponse.response.status, 503);
  assert.equal(notConfiguredResponse.data.message, "Image upload is not configured.");

  // --- reports ---
  const shortReason = await request("/api/reports", {
    method: "POST",
    body: { service: serviceId, reason: "bad" },
    token: ownerToken,
  });
  assert.equal(shortReason.response.status, 400);

  const unknownService = await request("/api/reports", {
    method: "POST",
    body: { service: new mongoose.Types.ObjectId().toString(), reason: "The price was not what was agreed." },
    token: ownerToken,
  });
  assert.equal(unknownService.response.status, 404);

  const anonymousReport = await request("/api/reports", {
    method: "POST",
    body: { service: serviceId, reason: "The price was not what was agreed." },
  });
  assert.equal(anonymousReport.response.status, 401);

  const report = await request("/api/reports", {
    method: "POST",
    body: { service: serviceId, reason: "The price was not what was agreed." },
    token: ownerToken,
  });
  assert.equal(report.response.status, 201);
  const reportId = report.data.report._id;
  assert.equal(report.data.report.status, "open");
  assert.equal(report.data.report.user._id, ownerId);
  assert.equal(report.data.report.service._id, serviceId);
  assert.equal(report.data.report.service.name, validService.name);
  assert.equal(report.data.report.resolvedBy, null);

  const ownerReports = await request("/api/reports", { token: ownerToken });
  assert.equal(ownerReports.response.status, 403);

  const openReports = await request("/api/reports?status=open", { token: adminToken });
  assert.equal(openReports.response.status, 200);
  assert.equal(openReports.data.reports.length, 1);
  assert.equal(openReports.data.reports[0].user.email, "owner@example.com");

  const badStatusFilter = await request("/api/reports?status=closed", { token: adminToken });
  assert.equal(badStatusFilter.response.status, 200);
  assert.equal(badStatusFilter.data.reports.length, 1);

  const resolved = await request(`/api/reports/${reportId}/resolve`, {
    method: "PATCH",
    body: { resolutionNote: "The center refunded the difference." },
    token: adminToken,
  });
  assert.equal(resolved.response.status, 200);
  assert.equal(resolved.data.report.status, "resolved");
  assert.equal(resolved.data.report.resolvedBy._id, adminId);
  assert.ok(resolved.data.report.resolvedAt);
  assert.equal(resolved.data.report.resolutionNote, "The center refunded the difference.");

  const resolvedTwice = await request(`/api/reports/${reportId}/resolve`, {
    method: "PATCH",
    token: adminToken,
  });
  assert.equal(resolvedTwice.response.status, 409);

  const resolvedList = await request("/api/reports?status=resolved", { token: adminToken });
  assert.equal(resolvedList.data.reports.length, 1);
  assert.equal((await Report.findById(reportId).lean()).status, "resolved");

  // --- delete cascades to reports ---
  const deleted = await request(`/api/services/${serviceId}`, {
    method: "DELETE",
    token: adminToken,
  });
  assert.equal(deleted.response.status, 200);
  assert.equal(deleted.data.deletedReports, 1);
  assert.equal(await Service.findById(serviceId), null);
  assert.equal(await Report.findById(reportId), null);
});
