import express from "express";
import mongoose from "mongoose";

const router = express.Router();

/**
 * @route   GET /health
 * @desc    Health check endpoint
 * @access  Public
 */
router.get("/", async (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  const healthCheck = {
    uptime: process.uptime(),
    message: "OK",
    timestamp: Date.now(),
    service: "XAI Management API",
    version: "1.0.0",
    database: {
      status: dbConnected ? "connected" : "disconnected",
      name: mongoose.connection.name,
    },
    memory: {
      used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + " MB",
      total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024) + " MB",
    },
  };

  res.status(dbConnected ? 200 : 503).json(healthCheck);
});

export default router;
