/**
 * Request validation middleware
 */

import { Request, Response, NextFunction } from 'express';

/**
 * Validate migration start request
 */
export function validateMigrationStart(req: Request, res: Response, next: NextFunction): void {
  const { config } = req.body;

  // Validate config exists
  if (!config) {
    res.status(400).json({
      success: false,
      error: 'config is required',
    });
    return;
  }

  if (typeof config !== 'object') {
    res.status(400).json({
      success: false,
      error: 'config must be an object',
    });
    return;
  }

  // Validate selectedArticles
  if (!config.selectedArticles) {
    res.status(400).json({
      success: false,
      error: 'config.selectedArticles is required',
    });
    return;
  }

  if (!Array.isArray(config.selectedArticles)) {
    res.status(400).json({
      success: false,
      error: 'config.selectedArticles must be an array',
    });
    return;
  }

  if (config.selectedArticles.length === 0) {
    res.status(400).json({
      success: false,
      error: 'config.selectedArticles array cannot be empty',
    });
    return;
  }

  // Validate article IDs are strings
  if (!config.selectedArticles.every((id: any) => typeof id === 'string')) {
    res.status(400).json({
      success: false,
      error: 'All article IDs must be strings',
    });
    return;
  }

  // Validate sharePointUpload
  if (!config.sharePointUpload || typeof config.sharePointUpload !== 'object') {
    res.status(400).json({
      success: false,
      error: 'config.sharePointUpload is required and must be an object',
    });
    return;
  }

  if (typeof config.sharePointUpload.enabled !== 'boolean') {
    res.status(400).json({
      success: false,
      error: 'config.sharePointUpload.enabled must be a boolean',
    });
    return;
  }

  // Validate localExport
  if (!config.localExport || typeof config.localExport !== 'object') {
    res.status(400).json({
      success: false,
      error: 'config.localExport is required and must be an object',
    });
    return;
  }

  if (typeof config.localExport.enabled !== 'boolean') {
    res.status(400).json({
      success: false,
      error: 'config.localExport.enabled must be a boolean',
    });
    return;
  }

  // If local export is enabled, validate required fields
  if (config.localExport.enabled) {
    if (!config.localExport.exportPath || typeof config.localExport.exportPath !== 'string') {
      res.status(400).json({
        success: false,
        error: 'config.localExport.exportPath is required when local export is enabled',
      });
      return;
    }

    if (config.localExport.exportPath.trim().length === 0) {
      res.status(400).json({
        success: false,
        error: 'config.localExport.exportPath cannot be empty',
      });
      return;
    }
  }

  // Validate options if provided
  if (config.options) {
    if (typeof config.options !== 'object') {
      res.status(400).json({
        success: false,
        error: 'config.options must be an object',
      });
      return;
    }

    // Validate specific option fields
    if (config.options.verifyIntegrity !== undefined && typeof config.options.verifyIntegrity !== 'boolean') {
      res.status(400).json({
        success: false,
        error: 'config.options.verifyIntegrity must be a boolean',
      });
      return;
    }

    if (config.options.maxRetries !== undefined) {
      if (typeof config.options.maxRetries !== 'number' || config.options.maxRetries < 0) {
        res.status(400).json({
          success: false,
          error: 'config.options.maxRetries must be a non-negative number',
        });
        return;
      }
    }

    if (config.options.batchSize !== undefined) {
      if (typeof config.options.batchSize !== 'number' || config.options.batchSize < 1) {
        res.status(400).json({
          success: false,
          error: 'config.options.batchSize must be a positive number',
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
