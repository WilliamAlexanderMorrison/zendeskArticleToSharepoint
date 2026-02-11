/**
 * Error handling middleware
 */

import { Request, Response, NextFunction } from 'express';
import { MigrationError } from '../../types';

/**
 * Global error handler middleware
 */
export function errorHandler(
  err: Error | MigrationError,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Log error
  console.error('Error occurred:', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  // Handle MigrationError
  if (err instanceof MigrationError) {
    res.status(err.statusCode || 500).json({
      success: false,
      error: err.code,
      message: err.message,
      details: err.details,
    });
    return;
  }

  // Handle validation errors
  if (err.name === 'ValidationError') {
    res.status(400).json({
      success: false,
      error: 'VALIDATION_ERROR',
      message: err.message,
    });
    return;
  }

  // Handle authentication errors
  if (err.name === 'AuthenticationError') {
    res.status(401).json({
      success: false,
      error: 'AUTHENTICATION_ERROR',
      message: err.message,
    });
    return;
  }

  // Handle authorization errors
  if (err.name === 'AuthorizationError') {
    res.status(403).json({
      success: false,
      error: 'AUTHORIZATION_ERROR',
      message: err.message,
    });
    return;
  }

  // Handle not found errors
  if (err.name === 'NotFoundError') {
    res.status(404).json({
      success: false,
      error: 'NOT_FOUND',
      message: err.message,
    });
    return;
  }

  // Default error response
  res.status(500).json({
    success: false,
    error: 'INTERNAL_SERVER_ERROR',
    message: process.env.NODE_ENV === 'production' 
      ? 'An unexpected error occurred' 
      : err.message,
  });
}

/**
 * 404 Not Found handler
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.path} not found`,
  });
}

/**
 * Async route handler wrapper to catch errors
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
