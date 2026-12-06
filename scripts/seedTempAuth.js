// TODO: Temporary auth for local testing - remove before merging with Ahmed's auth
import "dotenv/config";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { isTempAuthEnabled } from "../config/tempAuth.js";
import { Branch } from "../models/center/branch.model.js";
import { ServiceCenter } from "../models/center/center.model.js";
import { TempAuthUser } from "../models/tempAuthUser.model.js";

const requiredVariables = [
  "TEMP_AUTH_NAME",
  "TEMP_AUTH_EMAIL",
  "TEMP_AUTH_PASSWORD",
  "TEMP_AUTH_JWT_SECRET",
  "TEMP_CENTER_NAME",
  "TEMP_CENTER_EMAIL",
  "TEMP_CENTER_PHONE",
  "TEMP_CENTER_ADDRESS",
];

async function seedTempAuth() {
  if (!isTempAuthEnabled()) {
    throw new Error("Temporary auth data is not enabled.");
  }

  const missing = requiredVariables.filter((name) => !process.env[name]);
  if (missing.length) {
    throw new Error(`Missing temporary auth environment variables: ${missing.join(", ")}`);
  }

  await connectDB();

  const email = process.env.TEMP_AUTH_EMAIL.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(process.env.TEMP_AUTH_PASSWORD, 12);
  const user = await TempAuthUser.findOneAndUpdate(
    { email },
    {
      $set: {
        name: process.env.TEMP_AUTH_NAME.trim(),
        email,
        passwordHash,
      },
    },
    { upsert: true, returnDocument: "after", runValidators: true },
  );

  const center = await ServiceCenter.findOneAndUpdate(
    { owner: user._id },
    {
      $set: {
        owner: user._id,
        name: process.env.TEMP_CENTER_NAME.trim(),
        email: process.env.TEMP_CENTER_EMAIL.trim().toLowerCase(),
        phone: process.env.TEMP_CENTER_PHONE.trim(),
        address: process.env.TEMP_CENTER_ADDRESS.trim(),
        status: "approved",
      },
    },
    { upsert: true, returnDocument: "after", runValidators: true },
  );

  await Branch.findOneAndUpdate(
    { center: center._id, name: "Temporary Test Branch" },
    {
      $set: {
        center: center._id,
        name: "Temporary Test Branch",
        address: center.address,
        manager: user.name,
        phone: center.phone,
        bays: 4,
        limit: 12,
        open: "09:00",
        close: "21:00",
        days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
        active: true,
      },
    },
    { upsert: true, returnDocument: "after", runValidators: true },
  );

  console.log(`Seeded temporary center account ${email} (${center._id}).`);
}

seedTempAuth()
  .catch((error) => {
    console.error(`Could not seed temporary auth data: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
