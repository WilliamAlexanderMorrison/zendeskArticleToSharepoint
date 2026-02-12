/**
 * Integration tests for migration API endpoints
 * Tests complete migration flow, error handling, progress reporting, and concurrent scenarios
 * 
 * Validates: Requirements 5.1, 5.2, 5.3, 5.4
 */

import request from 'supertest';
import express, { Express } from 'express';
import { Server } from 'http';
import migrationRouter, { setWebSocketServer } from './migration';
import { errorHandler } from '../middleware/errorHandler';
import { MigrationService } from '../services/MigrationService';

// Mock uuid to avoid ES module issues
jest.mock('uuid', () => ({
  v4: jest.fn(() => '12345678-1234-1234-1234-123456789abc'),
}));

// Mock the services
jest.mock('../services/MigrationService');
jest.mock('../websocket/MigrationWebSocket');

// Get mocked constructor
const MockedMigrationService = MigrationService as jest.MockedClass<typeof MigrationService>;

// Helper function to create test migration config
function createTestMigrationConfig(articleIds: string[], options: any = {}) {
  return {
    selectedArticles: articleIds,
    sharePointUpload: { enabled: true },
    localExport: {
      enabled: false,
      exportPath: '',
      fileFormat: 'html' as const,
      overwriteExisting: false,
      validateAfterWrite: false,
    },
    options,
  };
}

describe('Migration API Integration Tests', () => {
  let app: Express;
  let server: Server;
  let mockWsServer: any;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    // Create Express app
    app = express();
    app.use(express.json());
    app.use('/api/migration', migrationRouter);
    app.use(errorHandler);

    // Create mock WebSocket server
    mockWsServer = {
      registerMigration: jest.fn(),
      close: jest.fn(),
    };
    setWebSocketServer(mockWsServer);

    // Start server
    server = app.listen(0); // Random port
  });

  afterEach((done) => {
    server.close(done);
  });

  describe('POST /api/migration/start', () => {
    it('should start a new migration successfully', async () => {
      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockResolvedValue(undefined),
        getProgress: jest.fn(),
        cancel: jest.fn(),
        retryFailed: jest.fn(),
        getAuditLogs: jest.fn(),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      const config = {
        selectedArticles: ['123', '456', '789'],
        sharePointUpload: { enabled: true },
        localExport: {
          enabled: false,
          exportPath: '',
          fileFormat: 'html' as const,
          overwriteExisting: false,
          validateAfterWrite: false,
        },
        options: {
          verifyIntegrity: true,
          batchSize: 10,
        },
      };

      const response = await request(app)
        .post('/api/migration/start')
        .send({ config });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        data: {
          migrationId: '12345678-1234-1234-1234-123456789abc',
          status: 'started',
          totalArticles: 3,
        },
      });

      expect(mockMigration.startMigration).toHaveBeenCalledWith(config);
      expect(mockWsServer.registerMigration).toHaveBeenCalledWith(mockMigration);
    });

    it('should handle missing config', async () => {
      const response = await request(app)
        .post('/api/migration/start')
        .send({});

      expect(response.status).toBe(400);
    });

    it('should reject empty selectedArticles array', async () => {
      const config = {
        selectedArticles: [],
        sharePointUpload: { enabled: true },
        localExport: {
          enabled: false,
          exportPath: '',
          fileFormat: 'html' as const,
          overwriteExisting: false,
          validateAfterWrite: false,
        },
      };

      const response = await request(app)
        .post('/api/migration/start')
        .send({ config });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/migration/:id/status', () => {
    it('should return migration status and progress', async () => {
      const mockProgress = {
        totalArticles: 10,
        processedArticles: 5,
        successfulUploads: 4,
        failedUploads: 1,
        currentOperation: 'uploading',
        errors: [],
        startTime: new Date(),
      };

      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockResolvedValue(undefined),
        getProgress: jest.fn().mockReturnValue(mockProgress),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      // Start migration first
      await request(app)
        .post('/api/migration/start')
        .send({ config: createTestMigrationConfig(['1', '2', '3']) });

      // Get status
      const response = await request(app)
        .get('/api/migration/12345678-1234-1234-1234-123456789abc/status');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        totalArticles: 10,
        processedArticles: 5,
        successfulUploads: 4,
        failedUploads: 1,
        currentOperation: 'uploading',
      });
    });

    it('should return 404 for non-existent migration', async () => {
      const response = await request(app)
        .get('/api/migration/00000000-0000-0000-0000-000000000000/status');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Migration not found');
    });
  });

  describe('POST /api/migration/:id/cancel', () => {
    it('should cancel an ongoing migration', async () => {
      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockResolvedValue(undefined),
        cancel: jest.fn(),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      // Start migration first
      await request(app)
        .post('/api/migration/start')
        .send({ config: createTestMigrationConfig(['1', '2', '3']) });

      // Cancel migration
      const response = await request(app)
        .post('/api/migration/12345678-1234-1234-1234-123456789abc/cancel');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Migration cancelled');
      expect(mockMigration.cancel).toHaveBeenCalled();
    });

    it('should return 404 when cancelling non-existent migration', async () => {
      const response = await request(app)
        .post('/api/migration/00000000-0000-0000-0000-000000000000/cancel');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/migration/:id/retry', () => {
    it('should retry failed articles', async () => {
      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockResolvedValue(undefined),
        retryFailed: jest.fn().mockResolvedValue(undefined),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      // Start migration first
      await request(app)
        .post('/api/migration/start')
        .send({ config: createTestMigrationConfig(['1', '2', '3']) });

      // Retry failed articles
      const response = await request(app)
        .post('/api/migration/12345678-1234-1234-1234-123456789abc/retry');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Retrying failed articles');
      expect(mockMigration.retryFailed).toHaveBeenCalled();
    });

    it('should return 404 when retrying non-existent migration', async () => {
      const response = await request(app)
        .post('/api/migration/00000000-0000-0000-0000-000000000000/retry');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/migration/:id/logs', () => {
    it('should return audit logs for migration', async () => {
      const mockLogs = [
        {
          timestamp: new Date(),
          level: 'info',
          message: 'Migration started',
          metadata: { totalArticles: 3 },
        },
        {
          timestamp: new Date(),
          level: 'info',
          message: 'Article processed',
          metadata: { articleId: '123' },
        },
      ];

      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockResolvedValue(undefined),
        getAuditLogs: jest.fn().mockReturnValue(mockLogs),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      // Start migration first
      await request(app)
        .post('/api/migration/start')
        .send({ config: createTestMigrationConfig(['1', '2', '3']) });

      // Get logs
      const response = await request(app)
        .get('/api/migration/12345678-1234-1234-1234-123456789abc/logs');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.data[0].message).toBe('Migration started');
    });

    it('should return 404 for non-existent migration', async () => {
      const response = await request(app)
        .get('/api/migration/00000000-0000-0000-0000-000000000000/logs');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('DELETE /api/migration/:id', () => {
    it('should delete completed migration', async () => {
      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockResolvedValue(undefined),
        getProgress: jest.fn().mockReturnValue({
          currentOperation: 'completed',
        }),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      // Start migration first
      await request(app)
        .post('/api/migration/start')
        .send({ config: createTestMigrationConfig(['1', '2', '3']) });

      // Delete migration
      const response = await request(app)
        .delete('/api/migration/12345678-1234-1234-1234-123456789abc');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Migration deleted');
    });

    it('should not delete active migration', async () => {
      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockResolvedValue(undefined),
        getProgress: jest.fn().mockReturnValue({
          currentOperation: 'uploading',
        }),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      // Start migration first
      await request(app)
        .post('/api/migration/start')
        .send({ config: createTestMigrationConfig(['1', '2', '3']) });

      // Try to delete active migration
      const response = await request(app)
        .delete('/api/migration/12345678-1234-1234-1234-123456789abc');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Cannot delete active migration');
    });

    it('should return 404 for non-existent migration', async () => {
      const response = await request(app)
        .delete('/api/migration/00000000-0000-0000-0000-000000000000');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('Complete Migration Flow', () => {
    it('should handle complete migration lifecycle', async () => {
      let progressCallCount = 0;
      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockResolvedValue(undefined),
        getProgress: jest.fn().mockImplementation(() => {
          progressCallCount++;
          if (progressCallCount === 1) {
            return {
              totalArticles: 3,
              processedArticles: 0,
              successfulUploads: 0,
              failedUploads: 0,
              currentOperation: 'starting',
              errors: [],
              startTime: new Date(),
            };
          } else if (progressCallCount === 2) {
            return {
              totalArticles: 3,
              processedArticles: 2,
              successfulUploads: 2,
              failedUploads: 0,
              currentOperation: 'uploading',
              errors: [],
              startTime: new Date(),
            };
          } else {
            return {
              totalArticles: 3,
              processedArticles: 3,
              successfulUploads: 3,
              failedUploads: 0,
              currentOperation: 'completed',
              errors: [],
              startTime: new Date(),
            };
          }
        }),
        getAuditLogs: jest.fn().mockReturnValue([
          { timestamp: new Date(), level: 'info', message: 'Migration started' },
          { timestamp: new Date(), level: 'info', message: 'Migration completed' },
        ]),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      // 1. Start migration
      const startResponse = await request(app)
        .post('/api/migration/start')
        .send({ config: createTestMigrationConfig(['1', '2', '3']) });

      expect(startResponse.status).toBe(200);
      expect(startResponse.body.data.migrationId).toBe('12345678-1234-1234-1234-123456789abc');

      // 2. Check initial status
      const status1 = await request(app)
        .get('/api/migration/12345678-1234-1234-1234-123456789abc/status');

      expect(status1.body.data.currentOperation).toBe('starting');
      expect(status1.body.data.processedArticles).toBe(0);

      // 3. Check progress
      const status2 = await request(app)
        .get('/api/migration/12345678-1234-1234-1234-123456789abc/status');

      expect(status2.body.data.currentOperation).toBe('uploading');
      expect(status2.body.data.processedArticles).toBe(2);

      // 4. Check completion
      const status3 = await request(app)
        .get('/api/migration/12345678-1234-1234-1234-123456789abc/status');

      expect(status3.body.data.currentOperation).toBe('completed');
      expect(status3.body.data.processedArticles).toBe(3);

      // 5. Get audit logs
      const logsResponse = await request(app)
        .get('/api/migration/12345678-1234-1234-1234-123456789abc/logs');

      expect(logsResponse.body.data).toHaveLength(2);

      // 6. Delete migration
      const deleteResponse = await request(app)
        .delete('/api/migration/12345678-1234-1234-1234-123456789abc');

      expect(deleteResponse.status).toBe(200);
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle migration with partial failures', async () => {
      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockResolvedValue(undefined),
        getProgress: jest.fn().mockReturnValue({
          totalArticles: 5,
          processedArticles: 5,
          successfulUploads: 3,
          failedUploads: 2,
          currentOperation: 'completed',
          errors: [
            { articleId: '2', message: 'Upload failed', code: 'UPLOAD_ERROR' },
            { articleId: '4', message: 'Conversion failed', code: 'CONVERSION_ERROR' },
          ],
          startTime: new Date(),
        }),
        retryFailed: jest.fn().mockResolvedValue(undefined),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      // Start migration
      await request(app)
        .post('/api/migration/start')
        .send({ config: createTestMigrationConfig(['1', '2', '3', '4', '5']) });

      // Check status with errors
      const statusResponse = await request(app)
        .get('/api/migration/12345678-1234-1234-1234-123456789abc/status');

      expect(statusResponse.body.data.successfulUploads).toBe(3);
      expect(statusResponse.body.data.failedUploads).toBe(2);
      expect(statusResponse.body.data.errors).toHaveLength(2);

      // Retry failed articles
      const retryResponse = await request(app)
        .post('/api/migration/12345678-1234-1234-1234-123456789abc/retry');

      expect(retryResponse.status).toBe(200);
      expect(mockMigration.retryFailed).toHaveBeenCalled();
    });

    it('should handle migration service errors gracefully', async () => {
      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockRejectedValue(new Error('Service initialization failed')),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      // Start migration (should not throw, error handled internally)
      const response = await request(app)
        .post('/api/migration/start')
        .send({ config: createTestMigrationConfig(['1', '2', '3']) });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('Concurrent Migration Scenarios', () => {
    it('should handle multiple concurrent migrations', async () => {
      let migrationCounter = 0;
      MockedMigrationService.mockImplementation(() => {
        migrationCounter++;
        const uuid = `1234567${migrationCounter}-1234-1234-1234-123456789abc`;
        return {
          getMigrationId: jest.fn().mockReturnValue(uuid),
          startMigration: jest.fn().mockResolvedValue(undefined),
          getProgress: jest.fn().mockReturnValue({
            totalArticles: 2,
            processedArticles: 0,
            successfulUploads: 0,
            failedUploads: 0,
            currentOperation: 'starting',
            errors: [],
            startTime: new Date(),
          }),
        } as any;
      });

      // Start multiple migrations concurrently
      const [response1, response2, response3] = await Promise.all([
        request(app).post('/api/migration/start').send({ config: createTestMigrationConfig(['1', '2']) }),
        request(app).post('/api/migration/start').send({ config: createTestMigrationConfig(['3', '4']) }),
        request(app).post('/api/migration/start').send({ config: createTestMigrationConfig(['5', '6']) }),
      ]);

      expect(response1.status).toBe(200);
      expect(response2.status).toBe(200);
      expect(response3.status).toBe(200);

      // Each should have unique migration ID
      const id1 = response1.body.data.migrationId;
      const id2 = response2.body.data.migrationId;
      const id3 = response3.body.data.migrationId;

      expect(id1).not.toBe(id2);
      expect(id2).not.toBe(id3);
      expect(id1).not.toBe(id3);

      // All migrations should be accessible
      const [status1, status2, status3] = await Promise.all([
        request(app).get(`/api/migration/${id1}/status`),
        request(app).get(`/api/migration/${id2}/status`),
        request(app).get(`/api/migration/${id3}/status`),
      ]);

      expect(status1.status).toBe(200);
      expect(status2.status).toBe(200);
      expect(status3.status).toBe(200);
    });

    it('should isolate errors between concurrent migrations', async () => {
      let migrationCounter = 0;
      MockedMigrationService.mockImplementation(() => {
        migrationCounter++;
        const shouldFail = migrationCounter === 2;
        const uuid = `1234567${migrationCounter}-1234-1234-1234-123456789abc`;
        
        return {
          getMigrationId: jest.fn().mockReturnValue(uuid),
          startMigration: jest.fn().mockImplementation(() => {
            if (shouldFail) {
              return Promise.reject(new Error('Migration 2 failed'));
            }
            return Promise.resolve();
          }),
          getProgress: jest.fn().mockReturnValue({
            totalArticles: 2,
            processedArticles: shouldFail ? 0 : 2,
            successfulUploads: shouldFail ? 0 : 2,
            failedUploads: shouldFail ? 2 : 0,
            currentOperation: shouldFail ? 'failed' : 'completed',
            errors: shouldFail ? [{ message: 'Migration failed' }] : [],
            startTime: new Date(),
          }),
        } as any;
      });

      // Start three migrations, second one will fail
      const [response1, response2, response3] = await Promise.all([
        request(app).post('/api/migration/start').send({ config: createTestMigrationConfig(['1', '2']) }),
        request(app).post('/api/migration/start').send({ config: createTestMigrationConfig(['3', '4']) }),
        request(app).post('/api/migration/start').send({ config: createTestMigrationConfig(['5', '6']) }),
      ]);

      // All should start successfully (errors happen during execution)
      expect(response1.status).toBe(200);
      expect(response2.status).toBe(200);
      expect(response3.status).toBe(200);

      const id1 = response1.body.data.migrationId;
      const id2 = response2.body.data.migrationId;
      const id3 = response3.body.data.migrationId;

      // Check status - migration 1 and 3 should succeed, 2 should fail
      const [status1, status2, status3] = await Promise.all([
        request(app).get(`/api/migration/${id1}/status`),
        request(app).get(`/api/migration/${id2}/status`),
        request(app).get(`/api/migration/${id3}/status`),
      ]);

      expect(status1.body.data.currentOperation).toBe('completed');
      expect(status2.body.data.currentOperation).toBe('failed');
      expect(status3.body.data.currentOperation).toBe('completed');
    });
  });

  describe('Progress Reporting', () => {
    it('should report accurate progress throughout migration', async () => {
      const progressStates = [
        { processed: 0, successful: 0, failed: 0, operation: 'starting' },
        { processed: 1, successful: 1, failed: 0, operation: 'converting' },
        { processed: 2, successful: 2, failed: 0, operation: 'uploading' },
        { processed: 3, successful: 2, failed: 1, operation: 'uploading' },
        { processed: 3, successful: 2, failed: 1, operation: 'completed' },
      ];

      let progressIndex = 0;
      const mockMigration = {
        getMigrationId: jest.fn().mockReturnValue('12345678-1234-1234-1234-123456789abc'),
        startMigration: jest.fn().mockResolvedValue(undefined),
        getProgress: jest.fn().mockImplementation(() => {
          const state = progressStates[progressIndex];
          progressIndex = Math.min(progressIndex + 1, progressStates.length - 1);
          
          return {
            totalArticles: 3,
            processedArticles: state.processed,
            successfulUploads: state.successful,
            failedUploads: state.failed,
            currentOperation: state.operation,
            errors: state.failed > 0 ? [{ articleId: '3', message: 'Upload failed' }] : [],
            startTime: new Date(),
          };
        }),
      };

      MockedMigrationService.mockImplementation(() => mockMigration as any);

      // Start migration
      await request(app)
        .post('/api/migration/start')
        .send({ config: createTestMigrationConfig(['1', '2', '3']) });

      // Poll progress multiple times
      const statuses = [];
      for (let i = 0; i < 5; i++) {
        const response = await request(app)
          .get('/api/migration/12345678-1234-1234-1234-123456789abc/status');
        statuses.push(response.body.data);
      }

      // Verify progress is monotonically increasing
      for (let i = 1; i < statuses.length; i++) {
        expect(statuses[i].processedArticles).toBeGreaterThanOrEqual(
          statuses[i - 1].processedArticles
        );
      }

      // Verify final state
      const finalStatus = statuses[statuses.length - 1];
      expect(finalStatus.currentOperation).toBe('completed');
      expect(finalStatus.processedArticles).toBe(3);
      expect(finalStatus.successfulUploads).toBe(2);
      expect(finalStatus.failedUploads).toBe(1);
    });
  });
});






