/**
 * Export routes for local file export operations
 */

import { Router, Request, Response } from 'express';
import { FileSystemValidator } from '../../services/exporter/FileSystemValidator';
import { LocalExportService, ExportConfiguration, ArticleContent } from '../../services/exporter/LocalExportService';
import { asyncHandler } from '../middleware/errorHandler';
import { randomUUID } from 'crypto';

const router = Router();

// Store active export operations (in production, use Redis or database)
const activeExports = new Map<string, LocalExportService>();
const exportProgressMap = new Map<string, ExportProgress>();

interface ExportProgress {
  operationId: string;
  status: 'running' | 'completed' | 'failed';
  totalArticles: number;
  processed: number;
  successful: number;
  failed: number;
  currentOperation?: string;
  startTime: Date;
  endTime?: Date;
}

/**
 * POST /api/export/validate-directory
 * Validate a directory path for export
 */
router.post('/validate-directory', asyncHandler(async (req: Request, res: Response) => {
  const { path } = req.body;

  if (!path || typeof path !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'Directory path is required',
    });
  }

  const validator = new FileSystemValidator();
  const validationResult = await validator.validateDirectory(path);

  res.json({
    success: true,
    data: validationResult,
  });
}));

/**
 * POST /api/export/start
 * Start a local export operation
 */
router.post('/start', asyncHandler(async (req: Request, res: Response) => {
  const { exportConfiguration, articles } = req.body;

  // Validate request body
  if (!exportConfiguration || !articles || !Array.isArray(articles)) {
    return res.status(400).json({
      success: false,
      error: 'Export configuration and articles array are required',
    });
  }

  if (!exportConfiguration.exportPath || typeof exportConfiguration.exportPath !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'Export path is required in configuration',
    });
  }

  // Generate operation ID
  const operationId = randomUUID();

  // Create export configuration
  const config: ExportConfiguration = {
    enabled: true,
    exportPath: exportConfiguration.exportPath,
    fileFormat: exportConfiguration.fileFormat || 'html',
    overwriteExisting: exportConfiguration.overwriteExisting ?? false,
    validateAfterWrite: exportConfiguration.validateAfterWrite ?? true,
  };

  // Initialize LocalExportService
  const exportService = new LocalExportService(config);

  // Store the export service
  activeExports.set(operationId, exportService);

  // Start export process asynchronously
  const exportProgress: ExportProgress = {
    operationId,
    status: 'running',
    totalArticles: articles.length,
    processed: 0,
    successful: 0,
    failed: 0,
    startTime: new Date(),
  };

  // Store progress
  exportProgressMap.set(operationId, exportProgress);

  // Process articles in background
  (async () => {
    for (const article of articles) {
      try {
        exportProgress.currentOperation = `Exporting: ${article.title}`;
        
        const result = await exportService.exportArticle(
          article as ArticleContent,
          article.hierarchy || [],
          config.exportPath
        );

        exportProgress.processed++;
        if (result.success) {
          exportProgress.successful++;
        } else {
          exportProgress.failed++;
        }
      } catch (error) {
        exportProgress.processed++;
        exportProgress.failed++;
        console.error(`Failed to export article ${article.id}:`, error);
      }
    }

    exportProgress.status = 'completed';
    exportProgress.endTime = new Date();
    exportProgress.currentOperation = undefined;
  })().catch((error) => {
    console.error(`Export operation ${operationId} failed:`, error);
    exportProgress.status = 'failed';
    exportProgress.endTime = new Date();
  });

  // Return initial response with operation ID
  res.json({
    success: true,
    data: {
      operationId,
      status: 'started',
      totalArticles: articles.length,
    },
  });
}));

/**
 * GET /api/export/progress/:operationId
 * Get progress of an export operation
 */
router.get('/progress/:operationId', (req: Request, res: Response) => {
  const { operationId } = req.params;

  const progress = exportProgressMap.get(operationId);

  if (!progress) {
    return res.status(404).json({
      success: false,
      error: 'Export operation not found',
    });
  }

  res.json({
    success: true,
    data: {
      operationId: progress.operationId,
      status: progress.status,
      totalArticles: progress.totalArticles,
      processed: progress.processed,
      successful: progress.successful,
      failed: progress.failed,
      currentOperation: progress.currentOperation,
      startTime: progress.startTime,
      endTime: progress.endTime,
    },
  });
});

export default router;
