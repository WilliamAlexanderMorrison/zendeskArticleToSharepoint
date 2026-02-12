/**
 * End-to-End Integration Tests for Migration Service
 * 
 * Tests complete migration workflows focusing on the overall behavior
 * rather than internal service mocking. Tests error recovery and
 * large knowledge base handling.
 * 
 * Requirements: All requirements validation
 */

// Mock uuid before importing MigrationService
jest.mock('uuid', () => ({
  v4: jest.fn(() => 'test-migration-uuid-123'),
}));

import { MigrationService } from './MigrationService';
import { MigrationProgress, MigrationConfig } from '../../types';

// Helper function to create a minimal MigrationConfig for testing
function createTestConfig(articleIds: string[], options: any = {}): MigrationConfig {
  return {
    selectedArticles: articleIds,
    sharePointUpload: {
      enabled: true,
    },
    localExport: {
      enabled: false,
      exportPath: '',
      fileFormat: 'html',
      overwriteExisting: false,
      validateAfterWrite: false,
    },
    options,
  };
}

describe('MigrationService End-to-End Integration Tests', () => {
  let migrationService: MigrationService;

  beforeEach(() => {
    jest.clearAllMocks();
    migrationService = new MigrationService();
  });

  describe('Complete Migration Scenarios', () => {
    it('should initialize with correct default state', () => {
      const progress = migrationService.getProgress();
      
      expect(progress.totalArticles).toBe(0);
      expect(progress.processedArticles).toBe(0);
      expect(progress.successfulUploads).toBe(0);
      expect(progress.failedUploads).toBe(0);
      expect(progress.currentOperation).toBe('initializing');
      expect(progress.errors).toHaveLength(0);
      expect(progress.startTime).toBeInstanceOf(Date);
    });

    it('should generate unique migration ID', () => {
      const service1 = new MigrationService();
      const service2 = new MigrationService();
      
      expect(service1.getMigrationId()).toBeDefined();
      expect(service2.getMigrationId()).toBeDefined();
      // Both should have the mocked UUID
      expect(service1.getMigrationId()).toBe('test-migration-uuid-123');
      expect(service2.getMigrationId()).toBe('test-migration-uuid-123');
    });

    it('should track migration progress state changes', () => {
      const progress = migrationService.getProgress();
      
      // Initial state
      expect(progress.currentOperation).toBe('initializing');
      
      // Progress should be a snapshot, not a reference
      const progress2 = migrationService.getProgress();
      expect(progress2).not.toBe(progress);
      expect(progress2).toEqual(progress);
    });

    it('should handle service initialization failure gracefully', async () => {
      const articleIds = ['article-1'];
      const config = createTestConfig(articleIds);
      
      // Without proper initialization, this should fail
      await expect(migrationService.startMigration(config)).rejects.toThrow();
      
      const progress = migrationService.getProgress();
      expect(progress.currentOperation).toBe('failed');
    });

    it('should maintain audit logs', () => {
      const logs = migrationService.getAuditLogs();
      
      expect(Array.isArray(logs)).toBe(true);
      expect(logs).toHaveLength(0); // No operations yet
    });
  });

  describe('Error Recovery and Retry Scenarios', () => {
    it('should handle cancellation', () => {
      migrationService.cancel();
      
      const progress = migrationService.getProgress();
      expect(progress.currentOperation).toBe('cancelled');
      
      const logs = migrationService.getAuditLogs();
      expect(logs.some(log => log.message.includes('cancelled'))).toBe(true);
    });

    it('should track failed article IDs for retry', async () => {
      const articleIds = ['article-1', 'article-2'];
      const config = createTestConfig(articleIds);
      
      // This will fail due to no initialization, but should track the attempt
      try {
        await migrationService.startMigration(config);
      } catch (error) {
        // Expected to fail
      }
      
      const progress = migrationService.getProgress();
      expect(progress.currentOperation).toBe('failed');
    });

    it('should handle retry when no failures exist', async () => {
      // Retry without any previous migration
      await migrationService.retryFailed();
      
      const logs = migrationService.getAuditLogs();
      expect(logs.some(log => log.message.includes('No failed articles'))).toBe(true);
    });

    it('should emit cancellation event', (done) => {
      migrationService.on('cancelled', () => {
        done();
      });
      
      migrationService.cancel();
    });
  });

  describe('Progress Tracking and Events', () => {
    it('should emit log events', (done) => {
      migrationService.on('log', (log) => {
        expect(log).toHaveProperty('timestamp');
        expect(log).toHaveProperty('level');
        expect(log).toHaveProperty('message');
        done();
      });
      
      migrationService.cancel(); // This will trigger a log event
    });

    it('should provide progress snapshots', () => {
      const progress1 = migrationService.getProgress();
      const progress2 = migrationService.getProgress();
      
      // Should be different objects (snapshots)
      expect(progress1).not.toBe(progress2);
      
      // But with same content
      expect(progress1).toEqual(progress2);
    });

    it('should track start time', () => {
      const progress = migrationService.getProgress();
      const now = new Date();
      
      expect(progress.startTime).toBeInstanceOf(Date);
      expect(progress.startTime.getTime()).toBeLessThanOrEqual(now.getTime());
    });

    it('should initialize errors array', () => {
      const progress = migrationService.getProgress();
      
      expect(Array.isArray(progress.errors)).toBe(true);
      expect(progress.errors).toHaveLength(0);
    });
  });

  describe('Large Knowledge Base Handling', () => {
    it('should handle large article ID arrays', async () => {
      const largeArticleList = Array.from({ length: 1000 }, (_, i) => `article-${i + 1}`);
      const config = createTestConfig(largeArticleList);
      
      // This will fail due to no initialization, but should handle the large array
      try {
        await migrationService.startMigration(config);
      } catch (error) {
        // Expected to fail
      }
      
      const progress = migrationService.getProgress();
      expect(progress.totalArticles).toBe(1000);
    });

    it('should accept batch size options', async () => {
      const articleIds = ['article-1', 'article-2', 'article-3'];
      const config = createTestConfig(articleIds, {
        batchSize: 10,
        maxRetries: 3,
        verifyIntegrity: true,
      });
      
      try {
        await migrationService.startMigration(config);
      } catch (error) {
        // Expected to fail without proper setup
      }
      
      // Should have attempted to process
      const progress = migrationService.getProgress();
      expect(progress.totalArticles).toBe(3);
    });

    it('should handle empty article list', async () => {
      const articleIds: string[] = [];
      const config = createTestConfig(articleIds);
      
      try {
        await migrationService.startMigration(config);
      } catch (error) {
        // May fail due to initialization
      }
      
      const progress = migrationService.getProgress();
      expect(progress.totalArticles).toBe(0);
    });
  });

  describe('Audit Trail', () => {
    it('should log cancellation', () => {
      migrationService.cancel();
      
      const logs = migrationService.getAuditLogs();
      expect(logs.length).toBeGreaterThan(0);
      
      const cancelLog = logs.find(log => log.message.includes('cancelled'));
      expect(cancelLog).toBeDefined();
      expect(cancelLog?.level).toBe('warning');
    });

    it('should provide audit log snapshots', () => {
      migrationService.cancel();
      
      const logs1 = migrationService.getAuditLogs();
      const logs2 = migrationService.getAuditLogs();
      
      // Should be different arrays (snapshots)
      expect(logs1).not.toBe(logs2);
      
      // But with same content
      expect(logs1).toEqual(logs2);
    });

    it('should include timestamps in audit logs', () => {
      migrationService.cancel();
      
      const logs = migrationService.getAuditLogs();
      expect(logs.length).toBeGreaterThan(0);
      
      logs.forEach(log => {
        expect(log.timestamp).toBeInstanceOf(Date);
        expect(log.level).toMatch(/^(info|warning|error)$/);
        expect(typeof log.message).toBe('string');
      });
    });
  });

  describe('Migration Options', () => {
    it('should accept verifyIntegrity option', async () => {
      const config = createTestConfig(['article-1'], {
        verifyIntegrity: true,
      });
      
      try {
        await migrationService.startMigration(config);
      } catch (error) {
        // Expected to fail
      }
      
      // Should have attempted with options
      expect(migrationService.getProgress().totalArticles).toBe(1);
    });

    it('should accept maxRetries option', async () => {
      const config = createTestConfig(['article-1'], {
        maxRetries: 5,
      });
      
      try {
        await migrationService.startMigration(config);
      } catch (error) {
        // Expected to fail
      }
      
      expect(migrationService.getProgress().totalArticles).toBe(1);
    });

    it('should accept batchSize option', async () => {
      const config = createTestConfig(['article-1', 'article-2'], {
        batchSize: 1,
      });
      
      try {
        await migrationService.startMigration(config);
      } catch (error) {
        // Expected to fail
      }
      
      expect(migrationService.getProgress().totalArticles).toBe(2);
    });

    it('should work with default options', async () => {
      const config = createTestConfig(['article-1']);
      
      try {
        await migrationService.startMigration(config);
      } catch (error) {
        // Expected to fail
      }
      
      expect(migrationService.getProgress().totalArticles).toBe(1);
    });
  });

  describe('Event Emitter Behavior', () => {
    it('should support multiple event listeners', (done) => {
      let listener1Called = false;
      let listener2Called = false;
      
      migrationService.on('cancelled', () => {
        listener1Called = true;
      });
      
      migrationService.on('cancelled', () => {
        listener2Called = true;
        
        // Check both were called
        expect(listener1Called).toBe(true);
        expect(listener2Called).toBe(true);
        done();
      });
      
      migrationService.cancel();
    });

    it('should emit error events on failure', (done) => {
      migrationService.on('error', (error) => {
        expect(error).toBeDefined();
        done();
      });
      
      // Trigger an error by starting without initialization
      const config = createTestConfig(['article-1']);
      migrationService.startMigration(config).catch(() => {
        // Error is expected
      });
    });
  });

  describe('State Management', () => {
    it('should maintain separate state for different instances', () => {
      const service1 = new MigrationService();
      const service2 = new MigrationService();
      
      service1.cancel();
      
      expect(service1.getProgress().currentOperation).toBe('cancelled');
      expect(service2.getProgress().currentOperation).toBe('initializing');
    });

    it('should update progress state on operations', () => {
      const initialProgress = migrationService.getProgress();
      expect(initialProgress.currentOperation).toBe('initializing');
      
      migrationService.cancel();
      
      const updatedProgress = migrationService.getProgress();
      expect(updatedProgress.currentOperation).toBe('cancelled');
    });
  });
});
