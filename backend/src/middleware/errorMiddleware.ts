import type { Request, Response, NextFunction } from "express";

import mongoose from "mongoose";

import AppError from "../utils/AppError";
import logger from "../config/logger";

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(error);
    return;
  }

  let statusCode = 500;
  let message = "Internal server error";

  if (error instanceof AppError) {
    statusCode = error.statusCode;

    if (statusCode < 500) {
      message = error.message;
    }
  } else if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = "Database validation failed";
  } else if (error instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = "Invalid resource identifier";
  } else if (typeof error === "object" && error !== null) {
    if ("code" in error && error.code === 11000) {
      statusCode = 409;
      message = "Resource already exists";
    } else if ("type" in error && error.type === "entity.parse.failed") {
      statusCode = 400;
      message = "Invalid JSON request body";
    } else if ("type" in error && error.type === "entity.too.large") {
      statusCode = 413;
      message = "Request body is too large";
    }
  }

  const logData = {
    requestId: req.id,
    method: req.method,
    path: req.path,
    statusCode,
    errorName: error instanceof Error ? error.name : "UnknownError",
  };

  if (statusCode >= 500) {
    logger.error(logData, "Request failed");
  } else {
    logger.warn(logData, "Request rejected");
  }

  res.status(statusCode).json({
    success: false,
    message,
  });

  res.status(statusCode).json({
    success: false,
    message,
    requestId: req.id,
  });
}
