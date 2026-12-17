import explanationService from "../services/explanation.service";
import { asyncHandler } from "../utils/asyncHandler";
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../types/keyCloak.types";

class ExplanationController {
  /**
   * @route   GET /v0/explanation
   * @desc    Get all explanations with filters and pagination
   * @access  Public
   */
  getAllExplanations = asyncHandler(async (req, res) => {
    const authReq = req as AuthenticatedRequest;

    const filters: any = {
      page: req.query.page,
      limit: req.query.limit,
      search: req.query.search,
      user_id: authReq?.user?.id,
      // dataset_id: req.query.dataset_id,
      // model_id: req.query.model_id,
      status: req.query.status,
      modality: req.query.modality,
      latest_only: req.query.latest_only !== "false",
      sort_by: req.query.sort_by,
      sort_order: req.query.sort_order,
    };

    const result = await explanationService.getAllExplanations(filters);
    res.status(200).json(result);
  });

  /**
   * @route   GET /v0/explanation/:id
   * @desc    Get single explanation by ID
   * @access  Public
   */
  getExplanationById = asyncHandler(async (req, res) => {
    const result = await explanationService.getExplanationById(
      req.params.id,
      req.query.version as any,
    );
    res.status(200).json(result);
  });

  /**
   * @route   POST /v0/explanation
   * @desc    Create new explanation
   * @access  Public
   */
  createExplanation = asyncHandler(async (req: any, res) => {
    let token: any = req.headers.authorization;

    let userId = req.user ? req.user.id : "";

    const result = await explanationService.createExplanation(
      req.body,
      token,
      userId,
    );
    res.status(201).json({
      success: true,
      message: "Explanation created successfully",
      data: result, // ← Now properly wrapped
    });
  });

  /**
   * @route   PUT /v0/explanation/:id
   * @desc    Update explanation
   * @access  Public
   */
  updateExplanation = asyncHandler(async (req, res) => {
    const result = await explanationService.updateExplanation(
      req.params.id,
      req.body,
    );
    res.status(200).json(result);
  });

  /**
   * @route   PATCH /v0/explanation/:id/status
   * @desc    Update explanation status
   * @access  Public
   */
  updateStatus = asyncHandler(async (req, res) => {
    const { status, error_message } = req.body;
    const result = await explanationService.updateStatus(
      req.params.id,
      status,
      error_message,
    );
    res.status(200).json(result);
  });

  /**
   * @route   PATCH /v0/explanation/:id/cancel
   * @desc    Cancel explanation processing
   * @access  Public
   */
  cancelExplanation = asyncHandler(async (req, res) => {
    const result = await explanationService.cancelExplanation(req.params.id);
    res.status(200).json(result);
  });

  /**
   * @route   DELETE /v0/explanation/:id
   * @desc    Delete explanation (soft delete)
   * @access  Public
   */
  deleteExplanation = asyncHandler(async (req, res) => {
    const result = await explanationService.deleteExplanation(req.params.id);
    res.status(200).json(result);
  });

  /**
   * @route   GET /v0/explanation/stats
   * @desc    Get explanation statistics
   * @access  Public
   */
  getExplanationStats = asyncHandler(async (req, res) => {
    const result = await explanationService.getExplanationStats(
      req.query.user_id as any,
    );
    res.status(200).json(result);
  });

  getExplanationJobStatus = asyncHandler(async (req, res) => {
    const result = await explanationService.getExplanationJobStatus(req.body);
    if (result?.success === false) {
      return res.status(400).json(result);
    }
    return res.status(200).json(result);
  });
}

export default new ExplanationController();
