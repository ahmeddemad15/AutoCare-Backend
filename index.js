import "dotenv/config";
import express from "express";
import { connectDB } from "./config/db.js";
import centerRoutes from "./routes/center/center.routes.js";

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use("/api/centers", centerRoutes);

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