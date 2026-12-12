import "dotenv/config";
import express from "express";
import { connectDB } from "./config/db.js";
import { authMiddleware } from "./middlewares/authentication.middleware.js";
import centerRoutes from "./routes/center/center.routes.js";
import authRoutes from "./routes/auth/auth.routes.js";
import userRoutes from "./routes/user/user.routes.js";
import adminRoutes from "./routes/admin/admin.routes.js";
import vehicleRoutes from "./routes/vehicle/vehicle.routes.js";
import serviceRoutes from "./routes/service/service.routes.js";
import reportRoutes from "./routes/report/report.routes.js";
import reminderRoutes from "./routes/reminder/reminder.routes.js";
import bookingRoutes from "./routes/booking/booking.routes.js";
import invoiceRoutes from "./routes/invoice/invoice.routes.js";
import reviewRoutes from "./routes/review/review.routes.js";
import expenseRoutes from "./routes/expense/expense.routes.js";
import errorhandle from "./middlewares/errorhandler.middleware.js";

const app = express();
const port = process.env.PORT || 3000;
const LOCALHOST_ORIGIN_PATTERN = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;

const allowedOrigins = new Set(
  (
    process.env.FRONTEND_ORIGINS ||
    "https://autocare-sandy-seven.vercel.app,http://localhost:5173,http://127.0.0.1:5173"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

function isOriginAllowed(origin) {
  return allowedOrigins.has(origin) || LOCALHOST_ORIGIN_PATTERN.test(origin);
}

app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && !isOriginAllowed(origin)) {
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
app.get("/", (req, res) => {
  return res.status(200).json({
    status: 200,
    message: "welcome to home !!",
    data: null,
  });
});

app.use("/api/centers", authMiddleware, centerRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/reminders", reminderRoutes);
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/bookings", authMiddleware, bookingRoutes);
app.use("/api/invoices", authMiddleware, invoiceRoutes);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use((req, res) => {
  return res.status(404).json({
    status: 404,
    message: "route doesnt exist",
    data: null,
  });
});

app.use((error, _req, _res, next) => {
  console.error("API Error:", error);
  next(error);
});
app.use(errorhandle);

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

export default app;
