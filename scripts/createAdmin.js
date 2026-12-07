import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { User } from "../models/user/user.model.js";

const [name, email, password] = process.argv.slice(2);

if (!name || !email || !password) {
  console.error('Usage: node scripts/createAdmin.js "Admin Name" admin@example.com password123');
  process.exit(1);
}

try {
  await connectDB();
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    existing.role = "admin";
    existing.status = "active";
    await existing.save();
    console.log(`${existing.email} is now an admin.`);
  } else {
    const admin = await User.create({ name, email, password, role: "admin" });
    console.log(`Admin account created for ${admin.email}.`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
