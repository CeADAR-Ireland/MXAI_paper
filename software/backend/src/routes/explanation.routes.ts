import express from "express";
import explanationController from "../controllers/explanation.controller";
import {
  validateExplanation,
  validateStatusUpdateExplanation,
} from "../middleware/validation";
import { protect, protectWithRole } from "../middleware/keycloak.middleware";

const router = express.Router();

/**
 * @route   GET /v0/explanation/stats
 * @desc    Get explanation statistics
 */
router.get("/stats", protect(), explanationController.getExplanationStats);

/**
 * @route   POST /v0/get-job-status
 * @desc    get-job-status of new explanation
 */
router.post(
  "/get-job-status",
  validateStatusUpdateExplanation,
  explanationController.getExplanationJobStatus,
);

/**
 * @route   GET /v0/explanation
 * @desc    Get all explanations
 * @query   page, limit, search, user_id, dataset_id, model_id, status, modality, latest_only, sort_by, sort_order
 */
router.get("/", protect(), explanationController.getAllExplanations);

/**
 * @route   GET /v0/explanation/:id
 * @desc    Get single explanation by ID
 * @query   version (optional)
 */
router.get("/:id", protect(), explanationController.getExplanationById);

/**
 * @route   POST /v0/explanation
 * @desc    Create new explanation
 */
router.post(
  "/",
  protect(),
  validateExplanation,
  explanationController.createExplanation,
);

/**
 * @route   PUT /v0/explanation/:id
 * @desc    Update explanation
 */
router.put("/:id", protect(), explanationController.updateExplanation);

/**
 * @route   PATCH /v0/explanation/:id/status
 * @desc    Update explanation status
 */
router.patch("/:id/status", protect(), explanationController.updateStatus);

/**
 * @route   PATCH /v0/explanation/:id/cancel
 * @desc    Cancel explanation processing
 */
router.patch("/:id/cancel", protect(), explanationController.cancelExplanation);

/**
 * @route   DELETE /v0/explanation/:id
 * @desc    Delete explanation (soft delete)
 */
router.delete("/:id", protect(), explanationController.deleteExplanation);

export default router;
