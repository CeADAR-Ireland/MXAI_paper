import { AppError } from "../utils/appError";

const FIELD_LABELS: Record<string, string> = {
  explanation_id: "Explanation ID",
  intent_id: "Intent ID",
};

export const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error for debugging
  console.error("Error:", err);

  // Mongoose bad ObjectId
  if (err.name === "CastError") {
    const message = "Resource not found";
    error = new AppError(message, 404);
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const rawField = Object.keys(err.keyPattern)[0];
    const field = FIELD_LABELS[rawField] ?? "value";
    const message = `Duplicate ${field} — a record with this value already exists`;
    error = new AppError(message, 400);
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    const details = Object.values(err.errors).map((val: any) => {
      const field = String(val.path).split(".").pop(); // last segment only — no nested path
      switch (val.kind) {
        case "required":
          return `${field} is required`;
        case "enum":
          return `${field} has an invalid value`;
        case "min":
        case "max":
          return `${field} is out of the allowed range`;
        default:
          return `${field} is invalid`;
      }
    });
    error = new AppError(details.join(", "), 400);
  }

  // JWT errors
  if (err.name === "JsonWebTokenError") {
    const message = "Invalid token";
    error = new AppError(message, 401);
  }

  if (err.name === "TokenExpiredError") {
    const message = "Token expired";
    error = new AppError(message, 401);
  }

  res.status(error.statusCode || 500).json({
    success: false,
    error: error.message || "Server Error",
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
};
