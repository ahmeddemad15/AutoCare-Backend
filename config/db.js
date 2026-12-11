import mongoose from "mongoose";

export async function connectDB() {
  const mongoUri = process.env.DB;

  if (!mongoUri) {
    throw new Error("DB environment variable is required.");
  }

  await mongoose.connect(mongoUri);
  console.log("MongoDB connected.");
}
