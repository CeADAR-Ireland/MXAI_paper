/**
 * Unit Tests — Utility Functions
 * ================================
 * Tests AppError and asyncHandler utilities.
 * No database, MinIO or Keycloak needed — runs in isolation.
 */

import { AppError } from "../../utils/appError";
import { asyncHandler } from "../../utils/asyncHandler";
import { Request, Response, NextFunction } from "express";

// ─── AppError Tests ───────────────────────────────────────────────────────────

describe("AppError", () => {
  it("creates error with correct message", () => {
    const error = new AppError("Something went wrong", 400);
    expect(error.message).toBe("Something went wrong");
  });

  it("creates error with correct status code", () => {
    const error = new AppError("Not found", 404);
    expect(error.statusCode).toBe(404);
  });

  it("sets isOperational to true", () => {
    const error = new AppError("Unauthorized", 401);
    expect(error.isOperational).toBe(true);
  });

  it("is an instance of Error", () => {
    const error = new AppError("Server error", 500);
    expect(error).toBeInstanceOf(Error);
  });

  it("is an instance of AppError", () => {
    const error = new AppError("Bad request", 400);
    expect(error).toBeInstanceOf(AppError);
  });

  it("has a stack trace", () => {
    const error = new AppError("Stack trace test", 500);
    expect(error.stack).toBeDefined();
  });

  it("handles different status codes correctly", () => {
    const codes = [400, 401, 403, 404, 409, 422, 500];
    codes.forEach((code) => {
      const error = new AppError("test", code);
      expect(error.statusCode).toBe(code);
    });
  });
});

// ─── asyncHandler Tests ───────────────────────────────────────────────────────

describe("asyncHandler", () => {
  it("calls the wrapped function with req, res, next", async () => {
    const mockFn = jest.fn().mockResolvedValue(undefined);
    const handler = asyncHandler(mockFn);

    const req = {} as Request;
    const res = {} as Response;
    const next = jest.fn() as NextFunction;

    handler(req, res, next);
    await Promise.resolve();

    expect(mockFn).toHaveBeenCalledWith(req, res, next);
  });

  it("calls next with error when async function throws", async () => {
    const error = new AppError("Async error", 500);
    const mockFn = jest.fn().mockRejectedValue(error);
    const handler = asyncHandler(mockFn);

    const req = {} as Request;
    const res = {} as Response;
    const next = jest.fn() as NextFunction;

    handler(req, res, next);
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(next).toHaveBeenCalledWith(error);
  });

  it("does not call next when async function succeeds", async () => {
    const mockFn = jest.fn().mockResolvedValue("success");
    const handler = asyncHandler(mockFn);

    const req = {} as Request;
    const res = {} as Response;
    const next = jest.fn() as NextFunction;

    handler(req, res, next);
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(next).not.toHaveBeenCalled();
  });

  it("returns a function", () => {
    const mockFn = jest.fn().mockResolvedValue(undefined);
    const handler = asyncHandler(mockFn);
    expect(typeof handler).toBe("function");
  });
});
