import "./env";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { connectDB } from "./config/database";
import { errorHandler } from "./middleware/errorHandler";
import { requestLogger } from "./middleware/requestLogger";

// Route imports
import explanationRoutes from "./routes/explanation.routes";
import uploadRoutes from "./routes/upload.routes";
import healthRoutes from "./routes/health.routes";
import fileRoutes from "./routes/files.routes";
import userRoutes from "./routes/user.routes";

import { initStorage } from "./utils/initStorage";

const app = express();
const PORT = process.env.PORT || 3001;
// const dns = require('node:dns');
// dns.setServers(['8.8.8.8', '1.1.1.1']);

// Middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }, // ← add this
  }),
);

const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((url) => url.trim())
  .filter(Boolean)
  .map((url) => new URL(url).origin);

if (process.env.NODE_ENV !== "production") {
  +allowedOrigins.push("http://localhost:3000", "http://localhost:5173");
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  }),
); // Enable CORS

// Connect to MongoDB
connectDB();
initStorage();

app.use(express.json({ limit: "10mb" })); // Parse JSON bodies
app.use(express.urlencoded({ extended: true, limit: "10mb" })); // Parse URL-encoded bodies
app.use(morgan("dev")); // HTTP request logger
app.use(requestLogger); // Custom request logger

// Health check (public)
app.use("/health", healthRoutes);

// API Routes - Version 0 (protected by middleware in routes)
app.use("/v0/explanation", explanationRoutes);
app.use("/v0/upload", uploadRoutes);
app.use("/v0/files", fileRoutes);
app.use("/v0/user", userRoutes);
// Root route
app.get("/", (req, res) => {
  res.json({
    message: "XAI Management API",
    version: "1.0.0",
    endpoints: {
      upload: "/v0/upload",
      files: "/v0/files",
      auth: "/v0/auth",
      user: "/v0/user",
      explanations: "/v0/explanation",
      health: "/health",
    },
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    path: req.path,
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Start server
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📍 Environment: ${process.env.NODE_ENV || "development"}`);
    console.log(`🔗 API Base URL: http://localhost:${PORT}`);
    console.log(`🔐 Keycloak JWT validation enabled`);
  });
}

export default app;
