import "dotenv/config";
import express from "express";
import { connectDB } from "./config/db.js";
import { authenticateTempAuth } from "./middlewares/tempAuth.middleware.js";
import centerRoutes from "./routes/center/center.routes.js";
import tempAuthRoutes from "./routes/tempAuth.routes.js";
import authRoutes from "./routes/auth/auth.routes.js";
import userRoutes from "./routes/user/user.routes.js";
import adminRoutes from "./routes/admin/admin.routes.js";
import vehicleRoutes from "./routes/vehicle/vehicle.routes.js";
import expenseRoutes from "./routes/expense/expense.routes.js";

const app = express();
const port = process.env.PORT || 3000;
const allowedOrigins = new Set(
  (
    process.env.FRONTEND_ORIGINS ||
    "http://localhost:5173,http://127.0.0.1:5173"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ message: "Origin is not allowed." });
  }
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  );
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  return next();
});
app.use(express.json());
if (process.env.NODE_ENV === "development") {
  app.use("/api/temp-auth", tempAuthRoutes);
  app.use("/api/centers", authenticateTempAuth, centerRoutes);
} else {
  app.use("/api/centers", centerRoutes);
}
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/uploads", express.static("uploads"));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use((error, _req, res, _next) => {
  if (error instanceof SyntaxError && "body" in error) {
    return res.status(400).json({ message: "Invalid JSON body." });
  }
  return res.status(500).json({ message: "Internal server error." });
});

async function startServer() {
  await connectDB();
  app.listen(port, () => {
    console.log(`AutoCare backend listening on port ${port}.`);
  });
}

startServer().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
