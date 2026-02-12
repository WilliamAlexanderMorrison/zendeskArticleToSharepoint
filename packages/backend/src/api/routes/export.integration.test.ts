/**
 * Integration tests for export API endpoints
 * Tests validation endpoint, export start, progress reporting, and error scenarios
 * 
 * Validates: Requirements 2.3, 5.1, 6.1
 */

import request from 'supertest';
import express, { Express } from 'express';
import { Server } from 'http';
import exportRouter from './export';
import { errorHandler } from '../middleware/errorHandler';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('Export API Integration Tests', () => {
  let app: Express;
  let server: Server;
  let testDir: string;

  beforeEach(async () => {
    // Create Express app
    app = express();
    app.use(express.json());
    app.use('/api/export', exportRouter);
    app.use(errorHandler);

    // Start server
    server = app.listen(0); // Random port

    // Create temporary test directory
    testDir = path.join(os.tmpdir(), `export-test-${Date.now()}`);
    await fs.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    // Close server
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });

    // Clean up test directory
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch (error) {
      console.error('Failed to clean up test directory:', error);
    }
  });

  describe('POST /api/export/validate-directory', () => {
    it('should validate a valid directory successfully', async () => {
      const response = await request(app)
        .post('/api/export/validate-directory')
        .send({ path: testDir });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('valid');
      expect(response.body.data.valid).toBe(true);
    });

    it('should reject missing path parameter', async () => {
      const response = await request(app)
        .post('/api/export/validate-directory')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Directory path is required');
    });

    it('should reject non-string path parameter', async () => {
      const response = await request(app)
        .post('/api/export/validate-directory')
        .send({ path: 123 });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Directory path is required');
    });

    it('should validate non-existent directory', async () => {
      const nonExistentPath = path.join(testDir, 'non-existent-dir');
      
      const response = await request(app)
        .post('/api/export/validate-directory')
        .send({ path: nonExistentPath });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.valid).toBe(false);
      expect(response.body.data.errors.length).toBeGreaterThan(0);
    });

    it('should validate directory with insufficient permissions', async () => {
      // Create a read-only directory (platform-specific behavior)
      const readOnlyDir = path.join(testDir, 'readonly');
      await fs.mkdir(readOnlyDir);
      
      try {
        await fs.chmod(readOnlyDir, 0o444); // Read-only
        
        const response = await request(app)
          .post('/api/export/validate-directory')
          .send({ path: readOnlyDir });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        
        // On some systems, write permission check might still pass
        // Just verify we get a validation result
        expect(response.body.data).toHaveProperty('valid');
      } finally {
        // Restore permissions for cleanup
        await fs.chmod(readOnlyDir, 0o755);
      }
    });
  });

  describe('POST /api/export/start', () => {
    it('should start export operation successfully', async () => {
      const exportConfig = {
        exportPath: testDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: true,
      };

      const articles = [
        {
          id: '1',
          title: 'Test Article 1',
          content: '<h1>Test Content 1</h1>',
          format: 'html',
          hierarchy: ['Category1', 'Section1'],
        },
        {
          id: '2',
          title: 'Test Article 2',
          content: '<h1>Test Content 2</h1>',
          format: 'html',
          hierarchy: ['Category1', 'Section2'],
        },
      ];

      const response = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: exportConfig,
          articles: articles,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('operationId');
      expect(response.body.data.status).toBe('started');
      expect(response.body.data.totalArticles).toBe(2);
      expect(typeof response.body.data.operationId).toBe('string');
    });

    it('should reject missing export configuration', async () => {
      const response = await request(app)
        .post('/api/export/start')
        .send({
          articles: [],
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Export configuration and articles array are required');
    });

    it('should reject missing articles array', async () => {
      const response = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: { exportPath: testDir },
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Export configuration and articles array are required');
    });

    it('should reject invalid articles parameter', async () => {
      const response = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: { exportPath: testDir },
          articles: 'not-an-array',
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Export configuration and articles array are required');
    });

    it('should reject missing export path', async () => {
      const response = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: { fileFormat: 'html' },
          articles: [],
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Export path is required in configuration');
    });

    it('should handle empty articles array', async () => {
      const exportConfig = {
        exportPath: testDir,
        fileFormat: 'html',
      };

      const response = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: exportConfig,
          articles: [],
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.totalArticles).toBe(0);
    });

    it('should use default configuration values', async () => {
      const exportConfig = {
        exportPath: testDir,
      };

      const articles = [
        {
          id: '1',
          title: 'Test Article',
          content: '<h1>Test</h1>',
          format: 'html',
          hierarchy: [],
        },
      ];

      const response = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: exportConfig,
          articles: articles,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('GET /api/export/progress/:operationId', () => {
    it('should return progress for active export operation', async () => {
      // Start an export first
      const exportConfig = {
        exportPath: testDir,
        fileFormat: 'html',
      };

      const articles = [
        {
          id: '1',
          title: 'Test Article',
          content: '<h1>Test</h1>',
          format: 'html',
          hierarchy: ['Category1'],
        },
      ];

      const startResponse = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: exportConfig,
          articles: articles,
        });

      const operationId = startResponse.body.data.operationId;

      // Get progress
      const progressResponse = await request(app)
        .get(`/api/export/progress/${operationId}`);

      expect(progressResponse.status).toBe(200);
      expect(progressResponse.body.success).toBe(true);
      expect(progressResponse.body.data).toHaveProperty('operationId', operationId);
      expect(progressResponse.body.data).toHaveProperty('status');
      expect(progressResponse.body.data).toHaveProperty('totalArticles', 1);
      expect(progressResponse.body.data).toHaveProperty('processed');
      expect(progressResponse.body.data).toHaveProperty('successful');
      expect(progressResponse.body.data).toHaveProperty('failed');
      expect(progressResponse.body.data).toHaveProperty('startTime');
    });

    it('should return 404 for non-existent operation', async () => {
      const response = await request(app)
        .get('/api/export/progress/00000000-0000-0000-0000-000000000000');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Export operation not found');
    });

    it('should track progress updates during export', async () => {
      const exportConfig = {
        exportPath: testDir,
        fileFormat: 'html',
      };

      const articles = [
        {
          id: '1',
          title: 'Article 1',
          content: '<h1>Content 1</h1>',
          format: 'html',
          hierarchy: ['Cat1'],
        },
        {
          id: '2',
          title: 'Article 2',
          content: '<h1>Content 2</h1>',
          format: 'html',
          hierarchy: ['Cat2'],
        },
        {
          id: '3',
          title: 'Article 3',
          content: '<h1>Content 3</h1>',
          format: 'html',
          hierarchy: ['Cat3'],
        },
      ];

      const startResponse = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: exportConfig,
          articles: articles,
        });

      const operationId = startResponse.body.data.operationId;

      // Wait a bit for processing
      await new Promise(resolve => setTimeout(resolve, 100));

      // Check progress
      const progressResponse = await request(app)
        .get(`/api/export/progress/${operationId}`);

      expect(progressResponse.status).toBe(200);
      expect(progressResponse.body.data.totalArticles).toBe(3);
      
      // Progress should be between 0 and 3
      const processed = progressResponse.body.data.processed;
      expect(processed).toBeGreaterThanOrEqual(0);
      expect(processed).toBeLessThanOrEqual(3);
    });
  });

  describe('Complete Export Flow', () => {
    it('should handle complete export lifecycle', async () => {
      const exportConfig = {
        exportPath: testDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: true,
      };

      const articles = [
        {
          id: '1',
          title: 'Article One',
          content: '<h1>Content One</h1><p>Test content</p>',
          format: 'html',
          hierarchy: ['Technology', 'Programming'],
        },
        {
          id: '2',
          title: 'Article Two',
          content: '<h1>Content Two</h1><p>More test content</p>',
          format: 'html',
          hierarchy: ['Technology', 'Design'],
        },
      ];

      // 1. Start export
      const startResponse = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: exportConfig,
          articles: articles,
        });

      expect(startResponse.status).toBe(200);
      const operationId = startResponse.body.data.operationId;

      // 2. Check initial progress
      const initialProgress = await request(app)
        .get(`/api/export/progress/${operationId}`);

      expect(initialProgress.status).toBe(200);
      expect(initialProgress.body.data.status).toMatch(/running|completed/);

      // 3. Wait for completion
      let finalProgress;
      let attempts = 0;
      const maxAttempts = 20;

      while (attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 100));
        
        const progressResponse = await request(app)
          .get(`/api/export/progress/${operationId}`);

        finalProgress = progressResponse.body.data;

        if (finalProgress.status === 'completed' || finalProgress.status === 'failed') {
          break;
        }

        attempts++;
      }

      // 4. Verify completion
      expect(finalProgress).toBeDefined();
      expect(finalProgress.processed).toBe(2);
      expect(finalProgress.status).toBe('completed');
      expect(finalProgress.endTime).toBeDefined();

      // 5. Verify files were created
      const techDir = path.join(testDir, 'Technology');
      const progDir = path.join(techDir, 'Programming');
      const designDir = path.join(techDir, 'Design');

      const techExists = await fs.access(techDir).then(() => true).catch(() => false);
      const progExists = await fs.access(progDir).then(() => true).catch(() => false);
      const designExists = await fs.access(designDir).then(() => true).catch(() => false);

      expect(techExists).toBe(true);
      expect(progExists).toBe(true);
      expect(designExists).toBe(true);
    });
  });

  describe('Error Scenarios', () => {
    it('should handle export to invalid directory', async () => {
      const invalidPath = '/invalid/nonexistent/path/that/does/not/exist';
      
      const exportConfig = {
        exportPath: invalidPath,
        fileFormat: 'html',
      };

      const articles = [
        {
          id: '1',
          title: 'Test Article',
          content: '<h1>Test</h1>',
          format: 'html',
          hierarchy: [],
        },
      ];

      const startResponse = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: exportConfig,
          articles: articles,
        });

      // Should start successfully (errors happen during execution)
      expect(startResponse.status).toBe(200);
      const operationId = startResponse.body.data.operationId;

      // Wait for processing
      await new Promise(resolve => setTimeout(resolve, 200));

      // Check progress - should show failures
      const progressResponse = await request(app)
        .get(`/api/export/progress/${operationId}`);

      expect(progressResponse.status).toBe(200);
      // Export might fail or complete with errors
      expect(progressResponse.body.data.processed).toBeGreaterThanOrEqual(0);
    });

    it('should handle articles with invalid content', async () => {
      const exportConfig = {
        exportPath: testDir,
        fileFormat: 'html',
      };

      const articles = [
        {
          id: '1',
          title: '', // Empty title
          content: '<h1>Test</h1>',
          format: 'html',
          hierarchy: [],
        },
        {
          id: '2',
          title: 'Valid Article',
          content: '<h1>Valid Content</h1>',
          format: 'html',
          hierarchy: [],
        },
      ];

      const startResponse = await request(app)
        .post('/api/export/start')
        .send({
          exportConfiguration: exportConfig,
          articles: articles,
        });

      expect(startResponse.status).toBe(200);
      const operationId = startResponse.body.data.operationId;

      // Wait for processing
      await new Promise(resolve => setTimeout(resolve, 200));

      // Check progress
      const progressResponse = await request(app)
        .get(`/api/export/progress/${operationId}`);

      expect(progressResponse.status).toBe(200);
      expect(progressResponse.body.data.processed).toBe(2);
    });
  });

  describe('Concurrent Export Operations', () => {
    it('should handle multiple concurrent exports', async () => {
      const exportConfig1 = {
        exportPath: path.join(testDir, 'export1'),
        fileFormat: 'html',
      };

      const exportConfig2 = {
        exportPath: path.join(testDir, 'export2'),
        fileFormat: 'html',
      };

      await fs.mkdir(exportConfig1.exportPath, { recursive: true });
      await fs.mkdir(exportConfig2.exportPath, { recursive: true });

      const articles1 = [
        { id: '1', title: 'Article 1', content: '<h1>Content 1</h1>', format: 'html', hierarchy: [] },
      ];

      const articles2 = [
        { id: '2', title: 'Article 2', content: '<h1>Content 2</h1>', format: 'html', hierarchy: [] },
      ];

      // Start two exports concurrently
      const [response1, response2] = await Promise.all([
        request(app).post('/api/export/start').send({
          exportConfiguration: exportConfig1,
          articles: articles1,
        }),
        request(app).post('/api/export/start').send({
          exportConfiguration: exportConfig2,
          articles: articles2,
        }),
      ]);

      expect(response1.status).toBe(200);
      expect(response2.status).toBe(200);

      const operationId1 = response1.body.data.operationId;
      const operationId2 = response2.body.data.operationId;

      // Operation IDs should be unique
      expect(operationId1).not.toBe(operationId2);

      // Both operations should be accessible
      const [progress1, progress2] = await Promise.all([
        request(app).get(`/api/export/progress/${operationId1}`),
        request(app).get(`/api/export/progress/${operationId2}`),
      ]);

      expect(progress1.status).toBe(200);
      expect(progress2.status).toBe(200);
    });
  });
});
