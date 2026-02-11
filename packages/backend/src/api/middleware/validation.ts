/**
 * Request validation middleware
 */

import { Request, Response, NextFunction } from 'express';

/**
 * Validate migration start request
 */
export function validateMigrationStart(req: Request, res: Response, next: NextFunction): void {
  const { articleIds, options } = req.body;

  // Validate articleIds
  if (!articleIds) {
    res.status(400).json({
      success: false,
      error: 'articleIds is required',
    });
    return;
  }

  if (!Array.isArray(articleIds)) {
    res.status(400).json({
      success: false,
      error: 'articleIds must be an array',
    });
    return;
  }

  if (articleIds.length === 0) {
    res.status(400).json({
      success: false,
      error: 'articleIds array cannot be empty',
    });
    return;
  }

  // Validate article IDs are strings
  if (!articleIds.every(id => typeof id === 'string')) {
    res.status(400).json({
      success: false,
      error: 'All article IDs must be strings',
    });
    return;
  }

  // Validate options if provided
  if (options) {
    if (typeof options !== 'object') {
      res.status(400).json({
        success: false,
        error: 'options must be an object',
      });
      return;
    }

    // Validate specific option fields
    if (options.verifyIntegrity !== undefined && typeof options.verifyIntegrity !== 'boolean') {
      res.status(400).json({
        success: false,
        error: 'options.verifyIntegrity must be a boolean',
      });
      return;
    }

    if (options.maxRetries !== undefined) {
      if (typeof options.maxRetries !== 'number' || options.maxRetries < 0) {
        res.status(400).json({
          success: false,
          error: 'options.maxRetries must be a non-negative number',
        });
        return;
      }
    }

    if (options.batchSize !== undefined) {
      if (typeof options.batchSize !== 'number' || options.batchSize < 1) {
        res.status(400).json({
          success: false,
          error: 'options.batchSize must be a positive number',
        });
        return;
      }
    }
  }

  next();
}

/**
 * Validate migration ID parameter
 */
export function validateMigrationId(req: Request, res: Response, next: NextFunction): void {
  const { id } = req.params;

  if (!id) {
    res.status(400).json({
      success: false,
      error: 'Migration ID is required',
    });
    return;
  }

  // Basic UUID validation
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    res.status(400).json({
      success: false,
      error: 'Invalid migration ID format',
    });
    return;
  }

  next();
}

/**
 * Validate article ID parameter
 */
export function validateArticleId(req: Request, res: Response, next: NextFunction): void {
  const { id } = req.params;

  if (!id) {
    res.status(400).json({
      success: false,
      error: 'Article ID is required',
    });
    return;
  }

  // Article ID should be a non-empty string
  if (typeof id !== 'string' || id.trim().length === 0) {
    res.status(400).json({
      success: false,
      error: 'Invalid article ID',
    });
    return;
  }

  next();
}
