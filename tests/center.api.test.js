import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import centerRoutes from "../routes/center/center.routes.js";
import { Branch } from "../models/center/branch.model.js";
import { ServiceCenter } from "../models/center/center.model.js";

const ownerId = new mongoose.Types.ObjectId();
let mongo;
let server;
let baseUrl;

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (req.get("x-test-user") === "authenticated") {
      req.user = { _id: ownerId, role: "center" };
    }
    next();
  });
  app.use("/api/centers", centerRoutes);

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/centers`;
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

async function request(path, { method = "GET", body, authenticated = true } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (authenticated) headers["x-test-user"] = "authenticated";

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  return { response, data };
}

test("center and branch routes persist CRUD data in MongoDB", async () => {
  const unauthenticated = await request("/register", {
    method: "POST",
    authenticated: false,
    body: {
      name: "Test Auto Center",
      email: "test@example.com",
      phone: "+201000000000",
    },
  });
  assert.equal(unauthenticated.response.status, 401);
  assert.equal(unauthenticated.data.message, "Authentication required.");

  const registered = await request("/register", {
    method: "POST",
    body: {
      name: "Test Auto Center",
      email: "test@example.com",
      phone: "+201000000000",
      owner: new mongoose.Types.ObjectId().toString(),
      status: "approved",
    },
  });
  assert.equal(registered.response.status, 201);
  assert.equal(registered.data.center.status, "pending");
  assert.equal(registered.data.center.owner, ownerId.toString());

  const centerId = registered.data.center._id;
  const currentCenter = await request("/current");
  assert.equal(currentCenter.response.status, 200);
  assert.equal(currentCenter.data.center._id, centerId);

  const unauthenticatedCurrentCenter = await request("/current", {
    authenticated: false,
  });
  assert.equal(unauthenticatedCurrentCenter.response.status, 403);

  const savedCenter = await ServiceCenter.findById(centerId).lean();
  assert.equal(savedCenter.name, "Test Auto Center");
  assert.equal(savedCenter.status, "pending");

  const duplicate = await request("/register", {
    method: "POST",
    body: {
      name: "Duplicate Center",
      email: "duplicate@example.com",
      phone: "+201000000001",
    },
  });
  assert.equal(duplicate.response.status, 409);

  const profile = await request(`/${centerId}/profile`);
  assert.equal(profile.response.status, 200);
  assert.equal(profile.data.center.email, "test@example.com");

  const updatedProfile = await request(`/${centerId}/profile`, {
    method: "PUT",
    body: {
      name: "Updated Auto Center",
      address: "Cairo",
      status: "approved",
      owner: new mongoose.Types.ObjectId().toString(),
    },
  });
  assert.equal(updatedProfile.response.status, 200);
  assert.equal(updatedProfile.data.center.name, "Updated Auto Center");
  assert.equal(
    (await ServiceCenter.findById(centerId).lean()).address,
    "Cairo",
  );
  assert.equal((await ServiceCenter.findById(centerId).lean()).status, "pending");

  const settings = await request(`/${centerId}/settings`, {
    method: "PATCH",
    body: {
      automaticConfirmation: false,
      advanceBookingHours: 48,
      $set: { status: "approved" },
    },
  });
  assert.equal(settings.response.status, 200);
  assert.equal(settings.data.settings.automaticConfirmation, false);
  const savedSettings = await ServiceCenter.findById(centerId).lean();
  assert.equal(savedSettings.settings.advanceBookingHours, 48);

  const invalidBranch = await request(`/${centerId}/branches`, {
    method: "POST",
    body: { name: "Missing Address" },
  });
  assert.equal(invalidBranch.response.status, 400);

  const requestedBranchId = new mongoose.Types.ObjectId().toString();
  const createdBranch = await request(`/${centerId}/branches`, {
    method: "POST",
    body: {
      name: "Nasr City Branch",
      address: "Cairo",
      bays: 5,
      center: new mongoose.Types.ObjectId().toString(),
      _id: requestedBranchId,
    },
  });
  assert.equal(createdBranch.response.status, 201);
  const branchId = createdBranch.data.branch._id;
  assert.equal(
    (await Branch.findById(branchId).lean()).center.toString(),
    centerId,
  );
  assert.notEqual(createdBranch.data.branch._id, requestedBranchId);

  const branches = await request(`/${centerId}/branches`);
  assert.equal(branches.response.status, 200);
  assert.equal(branches.data.branches.length, 1);

  const branch = await request(`/${centerId}/branches/${branchId}`);
  assert.equal(branch.response.status, 200);
  assert.equal(branch.data.branch.name, "Nasr City Branch");

  const updatedBranch = await request(`/${centerId}/branches/${branchId}`, {
    method: "PUT",
    body: { name: "Nasr City Updated", bays: 7 },
  });
  assert.equal(updatedBranch.response.status, 200);
  const savedBranch = await Branch.findById(branchId).lean();
  assert.equal(savedBranch.name, "Nasr City Updated");
  assert.equal(savedBranch.bays, 7);

  const status = await request(`/${centerId}/branches/${branchId}/status`, {
    method: "PATCH",
    body: { active: false },
  });
  assert.equal(status.response.status, 200);
  assert.equal((await Branch.findById(branchId).lean()).active, false);

  const dashboard = await request(`/${centerId}/dashboard`);
  assert.equal(dashboard.response.status, 200);
  assert.deepEqual(dashboard.data.operations, {
    branchCount: 1,
    activeBranchCount: 0,
  });

  const deleted = await request(`/${centerId}/branches/${branchId}`, {
    method: "DELETE",
  });
  assert.equal(deleted.response.status, 200);
  assert.equal(await Branch.findById(branchId), null);

  const missingBranch = await request(`/${centerId}/branches/${branchId}`);
  assert.equal(missingBranch.response.status, 404);

  const invalidId = await request("/not-an-id/profile");
  assert.equal(invalidId.response.status, 400);

  const invalidBranchId = await request(`/${centerId}/branches/%24ne`);
  assert.equal(invalidBranchId.response.status, 400);
});
