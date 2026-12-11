import assert from "node:assert/strict";
import crypto from "node:crypto";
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

// Generated per run: no credential is written into the source.
const JWT_SECRET = crypto.randomUUID();
process.env.JWT_SECRET = JWT_SECRET;
const TEST_ACCOUNT_PASSWORD = crypto.randomUUID();

const validService = {
  name: "Oil and filter change",
  description: "Full engine oil change with a new oil filter and a 20 point check.",
  category: "Maintenance",
  price: 450,
};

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

async function seedUsers() {
  const admin = await User.create({
    name: "Test Admin",
    email: "admin@example.com",
    password: TEST_ACCOUNT_PASSWORD,
    role: "admin",
  });
  const owner = await User.create({
    name: "Test Owner",
    email: "owner@example.com",
    password: TEST_ACCOUNT_PASSWORD,
    role: "owner",
  });

  adminId = admin._id.toString();
  ownerId = owner._id.toString();
  adminToken = tokenFor(admin);
  ownerToken = tokenFor(owner);
}

async function startTestServer() {
  const app = express();
  app.use(express.json());
  app.use("/api/services", serviceRoutes);
  app.use("/api/reports", reportRoutes);

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await seedUsers();
  await startTestServer();
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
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

function imageForm(blob, filename) {
  const form = new FormData();
  form.append("name", "Wash");
  form.append("description", "Exterior car wash with drying.");
  form.append("category", "cleaning");
  form.append("price", "100");
  form.append("image", blob, filename);
  return form;
}

async function checkCreateGuards() {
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
}

async function createValidService() {
  const created = await request("/api/services", {
    method: "POST",
    body: validService,
    token: adminToken,
  });
  assert.equal(created.response.status, 201);

  const service = created.data.service;
  assert.equal(service.name, validService.name);
  assert.equal(service.category, "maintenance");
  assert.equal(service.price, 450);
  assert.equal(service.isActive, true);
  assert.equal(service.image, undefined);

  const saved = await Service.findById(service._id).lean();
  assert.equal(saved.name, validService.name);
  assert.equal(saved.isActive, true);

  return service._id;
}

async function checkReads(serviceId) {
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
}

async function checkUpdates(serviceId) {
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
}

async function checkUploadGuards() {
  const wrongType = await request("/api/services", {
    method: "POST",
    form: imageForm(new Blob(["hello"], { type: "text/plain" }), "notes.txt"),
    token: adminToken,
  });
  assert.equal(wrongType.response.status, 400);
  assert.equal(wrongType.data.message, "Only JPG, PNG or WebP images are allowed.");

  const tooBig = await request("/api/services", {
    method: "POST",
    form: imageForm(new Blob([new Uint8Array(6 * 1024 * 1024)], { type: "image/png" }), "big.png"),
    token: adminToken,
  });
  assert.equal(tooBig.response.status, 400);
  assert.equal(tooBig.data.message, "Image is too large. Maximum size is 5MB.");

  const tooLargeAfterResize = await request("/api/services", {
    method: "POST",
    form: imageForm(new Blob([new Uint8Array(1300 * 1024)], { type: "image/png" }), "resized.png"),
    token: adminToken,
  });
  assert.equal(tooLargeAfterResize.response.status, 400);
  assert.equal(
    tooLargeAfterResize.data.message,
    "Image is too large after resizing. Please choose a smaller image.",
  );

  // A small image is stored in MongoDB as a data URL and comes back the same way.
  const uploaded = await request("/api/services", {
    method: "POST",
    form: imageForm(new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }), "small.png"),
    token: adminToken,
  });
  assert.equal(uploaded.response.status, 201);
  assert.match(uploaded.data.service.image, /^data:image\/png;base64,/);

  const uploadedId = uploaded.data.service._id;
  assert.match((await Service.findById(uploadedId).lean()).image, /^data:image\/png;base64,/);

  const replacedImage = await request(`/api/services/${uploadedId}`, {
    method: "PUT",
    form: imageForm(new Blob([new Uint8Array([255, 216, 255])], { type: "image/jpeg" }), "small.jpg"),
    token: adminToken,
  });
  assert.equal(replacedImage.response.status, 200);
  assert.match(replacedImage.data.service.image, /^data:image\/jpeg;base64,/);

  const removedImage = await request(`/api/services/${uploadedId}`, {
    method: "PUT",
    body: { removeImage: true },
    token: adminToken,
  });
  assert.equal(removedImage.response.status, 200);
  assert.equal(removedImage.data.service.image, undefined);

  await request(`/api/services/${uploadedId}`, { method: "DELETE", token: adminToken });
}

async function checkReportGuards(serviceId) {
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
}

async function createValidReport(serviceId) {
  const report = await request("/api/reports", {
    method: "POST",
    body: { service: serviceId, reason: "The price was not what was agreed." },
    token: ownerToken,
  });
  assert.equal(report.response.status, 201);

  const created = report.data.report;
  assert.equal(created.status, "open");
  assert.equal(created.user._id, ownerId);
  assert.equal(created.service._id, serviceId);
  assert.equal(created.service.name, validService.name);
  assert.equal(created.resolvedBy, null);

  const ownerReports = await request("/api/reports", { token: ownerToken });
  assert.equal(ownerReports.response.status, 403);

  const openReports = await request("/api/reports?status=open", { token: adminToken });
  assert.equal(openReports.response.status, 200);
  assert.equal(openReports.data.reports.length, 1);
  assert.equal(openReports.data.reports[0].user.email, "owner@example.com");

  const badStatusFilter = await request("/api/reports?status=closed", { token: adminToken });
  assert.equal(badStatusFilter.response.status, 200);
  assert.equal(badStatusFilter.data.reports.length, 1);

  return created._id;
}

async function checkResolveFlow(reportId) {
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
}

async function checkDeleteCascade(serviceId, reportId) {
  const deleted = await request(`/api/services/${serviceId}`, {
    method: "DELETE",
    token: adminToken,
  });
  assert.equal(deleted.response.status, 200);
  assert.equal(deleted.data.deletedReports, 1);
  assert.equal(await Service.findById(serviceId), null);
  assert.equal(await Report.findById(reportId), null);
}

test("service and report routes validate, persist and authorize", async () => {
  await checkCreateGuards();
  const serviceId = await createValidService();
  await checkReads(serviceId);
  await checkUpdates(serviceId);
  await checkUploadGuards();
  await checkReportGuards(serviceId);
  const reportId = await createValidReport(serviceId);
  await checkResolveFlow(reportId);
  await checkDeleteCascade(serviceId, reportId);
});
