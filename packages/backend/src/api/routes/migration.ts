/**
 * Migration routes for initiating and tracking migrations
 */

import { Router, Request, Response, NextFunction } from 'express';
import { MigrationService } from '../services/MigrationService';
import { validateMigrationStart, validateMigrationId } from '../middleware/validation';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

// Store active migrations (in production, use Redis or database)
const activeMigrations = new Map<string, MigrationService>();

// WebSocket server reference (will be set by index.ts)
let wsServer: any = null;

export function setWebSocketServer(server: any): void {
  wsServer = server;
}

/**
 * POST /api/migration/start
 * Initiate a new migration
 */
router.post('/start', validateMigrationStart, asyncHandler(async (req: Request, res: Response) => {
  const { articleIds, options } = req.body;

  // Create migration service
  const migrationService = new MigrationService();
  const migrationId = migrationService.getMigrationId();

  // Store migration
  activeMigrations.set(migrationId, migrationService);

  // Register with WebSocket server for real-time updates
  if (wsServer) {
    wsServer.registerMigration(migrationService);
  }

  // Start migration (non-blocking)
  migrationService.startMigration(articleIds, options).catch((error) => {
    console.error(`Migration ${migrationId} failed:`, error);
  });

  res.json({
    success: true,
    data: {
      migrationId,
      status: 'started',
      totalArticles: articleIds.length,
    },
  });
}));

/**
 * GET /api/migration/:id/status
 * Get migration status and progress
 */
router.get('/:id/status', validateMigrationId, (req: Request, res: Response) => {
  const { id } = req.params;
  const migration = activeMigrations.get(id);

  if (!migration) {
    return res.status(404).json({
      success: false,
      error: 'Migration not found',
    });
  }

  const progress = migration.getProgress();

  res.json({
    success: true,
    data: progress,
  });
});

/**
 * POST /api/migration/:id/cancel
 * Cancel an ongoing migration
 */
router.post('/:id/cancel', validateMigrationId, (req: Request, res: Response) => {
  const { id } = req.params;
  const migration = activeMigrations.get(id);

  if (!migration) {
    return res.status(404).json({
      success: false,
      error: 'Migration not found',
    });
  }

  migration.cancel();

  res.json({
    success: true,
    message: 'Migration cancelled',
  });
});

/**
 * POST /api/migration/:id/retry
 * Retry failed articles in a migration
 */
router.post('/:id/retry', validateMigrationId, asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const migration = activeMigrations.get(id);

  if (!migration) {
    return res.status(404).json({
      success: false,
      error: 'Migration not found',
    });
  }

  await migration.retryFailed();

  res.json({
    success: true,
    message: 'Retrying failed articles',
  });
}));

/**
 * GET /api/migration/:id/logs
 * Get migration audit logs
 */
router.get('/:id/logs', validateMigrationId, (req: Request, res: Response) => {
  const { id } = req.params;
  const migration = activeMigrations.get(id);

  if (!migration) {
    return res.status(404).json({
      success: false,
      error: 'Migration not found',
    });
  }

  const logs = migration.getAuditLogs();

  res.json({
    success: true,
    data: logs,
  });
});

/**
 * DELETE /api/migration/:id
 * Clean up completed migration
 */
router.delete('/:id', validateMigrationId, (req: Request, res: Response) => {
  const { id } = req.params;
  const migration = activeMigrations.get(id);

  if (!migration) {
    return res.status(404).json({
      success: false,
      error: 'Migration not found',
    });
  }

  // Only allow deletion of completed or cancelled migrations
  const progress = migration.getProgress();
  if (progress.currentOperation !== 'completed' && progress.currentOperation !== 'cancelled') {
    return res.status(400).json({
      success: false,
      error: 'Cannot delete active migration',
    });
  }

  activeMigrations.delete(id);

  res.json({
    success: true,
    message: 'Migration deleted',
  });
});

export default router;
