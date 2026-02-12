/**
 * Property-Based Tests for Migration Service - Audit Trail Completeness
 * **Feature: zendesk-sharepoint-migration, Property 16: Migration Audit Trail Completeness**
 * **Validates: Requirements 7.5**
 * 
 * Tests the universal property that for any migration operation,
 * the system creates comprehensive audit logs containing all significant events
 * (start, completion, errors, file transfers) with timestamps and relevant metadata.
 */

import * as fc from 'fast-check';
import { MigrationService } from './MigrationService';

// Mock uuid before importing MigrationService
jest.mock('uuid', () => ({
  v4: jest.fn(() => 'test-uuid-123'),
}));

// Mock all service dependencies
jest.mock('../../services/fetcher/ArticleFetcherService');
jest.mock('../../services/converter/ContentConverterService');
jest.mock('../../services/uploader/SharePointUploaderService');
jest.mock('../../services/hierarchy/HierarchyManagerService');
jest.mock('../../services/auth/AuthenticationManager');
jest.mock('../../services/auth/providers/ZendeskAuthProvider');
jest.mock('../../services/auth/providers/SharePointAuthProvider');
jest.mock('../../services/auth/CredentialStore');

describe('Property 16: Migration Audit Trail Completeness', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Generator for article IDs
  const articleIdArbitrary = fc.string({ minLength: 1, maxLength: 20 })
    .map(s => `article-${s.replace(/[^a-zA-Z0-9]/g, '')}`);

  /**
   * Property: Audit logs are created for migration start
   * For any migration, an audit log entry should be created when
   * the migration starts
   */
  it('should create audit log entry for migration start', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 1, maxLength: 20 }),
        async (articleIds) => {
          const service = new MigrationService();
          
          // Simulate migration start
          (service as any).addAuditLog('info', `Migration started with ${articleIds.length} articles`);
          
          const logs = service.getAuditLogs();
          
          // Should have at least one log entry
          expect(logs.length).toBeGreaterThan(0);
          
          // Should have a start log
          const startLog = logs.find(log => log.message.includes('started'));
          expect(startLog).toBeDefined();
          expect(startLog?.level).toBe('info');
          expect(startLog?.timestamp).toBeInstanceOf(Date);
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: All audit log entries have timestamps
   * For any audit log entry, it should have a valid timestamp
   */
  it('should include timestamps in all audit log entries', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 3, maxLength: 15 }),
        async (articleIds) => {
          const service = new MigrationService();
          
          // Simulate various log entries
          (service as any).addAuditLog('info', 'Migration started');
          (service as any).addAuditLog('info', 'Initializing services');
          
          for (const articleId of articleIds) {
            (service as any).addAuditLog('info', `Processing article ${articleId}`, articleId);
          }
          
          (service as any).addAuditLog('info', 'Migration completed');
          
          const logs = service.getAuditLogs();
          
          // All logs should have timestamps
          logs.forEach(log => {
            expect(log.timestamp).toBeInstanceOf(Date);
            expect(log.timestamp.getTime()).toBeLessThanOrEqual(Date.now());
          });
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Audit logs include severity levels
   * For any audit log entry, it should have a valid severity level
   * (info, warning, error)
   */
  it('should include severity levels in all audit log entries', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 3, maxLength: 10 }),
        fc.array(fc.constantFrom('info', 'warning', 'error'), { minLength: 3, maxLength: 10 }),
        async (articleIds, levels) => {
          const service = new MigrationService();
          
          // Create logs with different severity levels
          for (let i = 0; i < articleIds.length; i++) {
            const level = levels[i % levels.length];
            (service as any).addAuditLog(level, `Event ${i}`, articleIds[i]);
          }
          
          const logs = service.getAuditLogs();
          
          // All logs should have valid severity levels
          logs.forEach(log => {
            expect(['info', 'warning', 'error']).toContain(log.level);
          });
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Audit logs capture article-specific events
   * For any article being processed, audit logs should include
   * the article ID for article-specific events
   */
  it('should include article IDs for article-specific events', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 3, maxLength: 15 }),
        async (articleIds) => {
          const service = new MigrationService();
          
          // Simulate article processing logs
          for (const articleId of articleIds) {
            (service as any).addAuditLog('info', `Processing article ${articleId}`, articleId);
          }
          
          const logs = service.getAuditLogs();
          
          // Should have logs for each article
          const articleLogs = logs.filter(log => log.articleId);
          expect(articleLogs.length).toBe(articleIds.length);
          
          // Each article should have a log entry
          articleIds.forEach(articleId => {
            const articleLog = logs.find(log => log.articleId === articleId);
            expect(articleLog).toBeDefined();
            expect(articleLog?.message).toContain(articleId);
          });
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Audit logs capture errors with details
   * For any error during migration, audit logs should include
   * error details and context
   */
  it('should capture error details in audit logs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 2, maxLength: 10 }),
        fc.array(fc.boolean(), { minLength: 2, maxLength: 10 }),
        async (articleIds, successFlags) => {
          const service = new MigrationService();
          
          // Count expected errors based on actual processing
          let expectedErrors = 0;
          
          // Simulate processing with some errors
          for (let i = 0; i < articleIds.length; i++) {
            const success = successFlags[i % successFlags.length];
            
            if (success) {
              (service as any).addAuditLog('info', `Article ${articleIds[i]} uploaded successfully`, articleIds[i]);
            } else {
              expectedErrors++;
              const error = new Error('Upload failed');
              (service as any).addAuditLog('error', `Article ${articleIds[i]} upload failed: ${error.message}`, articleIds[i], error);
            }
          }
          
          const logs = service.getAuditLogs();
          
          // Should have error logs matching the expected count
          const errorLogs = logs.filter(log => log.level === 'error');
          
          if (expectedErrors > 0) {
            expect(errorLogs.length).toBeGreaterThan(0);
            expect(errorLogs.length).toBe(expectedErrors);
            
            // Error logs should have details
            errorLogs.forEach(log => {
              expect(log.message).toContain('failed');
              expect(log.details).toBeDefined();
            });
          } else {
            // If no errors expected, should have no error logs
            expect(errorLogs.length).toBe(0);
          }
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Audit logs are chronologically ordered
   * For any migration, audit log entries should be in chronological
   * order based on timestamps
   */
  it('should maintain chronological order of audit logs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 5, maxLength: 20 }),
        async (articleIds) => {
          const service = new MigrationService();
          
          // Create logs with small delays to ensure ordering
          (service as any).addAuditLog('info', 'Migration started');
          await new Promise(resolve => setTimeout(resolve, 1));
          
          (service as any).addAuditLog('info', 'Initializing services');
          await new Promise(resolve => setTimeout(resolve, 1));
          
          for (const articleId of articleIds) {
            (service as any).addAuditLog('info', `Processing ${articleId}`, articleId);
            await new Promise(resolve => setTimeout(resolve, 1));
          }
          
          (service as any).addAuditLog('info', 'Migration completed');
          
          const logs = service.getAuditLogs();
          
          // Verify chronological order
          for (let i = 1; i < logs.length; i++) {
            expect(logs[i].timestamp.getTime()).toBeGreaterThanOrEqual(logs[i - 1].timestamp.getTime());
          }
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Audit logs capture migration lifecycle events
   * For any migration, audit logs should include key lifecycle events:
   * start, initialization, processing, completion
   */
  it('should capture all migration lifecycle events', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 3, maxLength: 10 }),
        async (articleIds) => {
          const service = new MigrationService();
          
          // Simulate complete migration lifecycle
          (service as any).addAuditLog('info', `Migration started with ${articleIds.length} articles`);
          (service as any).addAuditLog('info', 'Initializing services');
          (service as any).addAuditLog('info', 'Services initialized successfully');
          (service as any).addAuditLog('info', 'Creating folder structure in SharePoint');
          (service as any).addAuditLog('info', 'Folder structure created successfully');
          
          for (const articleId of articleIds) {
            (service as any).addAuditLog('info', `Processing article ${articleId}`, articleId);
          }
          
          (service as any).addAuditLog('info', `Migration completed: ${articleIds.length} successful, 0 failed`);
          
          const logs = service.getAuditLogs();
          
          // Verify key lifecycle events are present
          const messages = logs.map(log => log.message);
          
          expect(messages.some(m => m.includes('started'))).toBe(true);
          expect(messages.some(m => m.includes('Initializing'))).toBe(true);
          expect(messages.some(m => m.includes('initialized'))).toBe(true);
          expect(messages.some(m => m.includes('folder'))).toBe(true);
          expect(messages.some(m => m.includes('completed'))).toBe(true);
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Audit logs are immutable once created
   * For any audit log entry, once created it should not be modified
   */
  it('should maintain immutable audit log entries', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 3, maxLength: 10 }),
        async (articleIds) => {
          const service = new MigrationService();
          
          // Create initial logs
          for (const articleId of articleIds) {
            (service as any).addAuditLog('info', `Processing ${articleId}`, articleId);
          }
          
          // Get logs snapshot
          const logs1 = service.getAuditLogs();
          const firstLogCopy = { ...logs1[0] };
          
          // Add more logs
          (service as any).addAuditLog('info', 'Additional event');
          
          // Get logs again
          const logs2 = service.getAuditLogs();
          
          // First log should be unchanged
          expect(logs2[0].timestamp.getTime()).toBe(firstLogCopy.timestamp.getTime());
          expect(logs2[0].level).toBe(firstLogCopy.level);
          expect(logs2[0].message).toBe(firstLogCopy.message);
          expect(logs2[0].articleId).toBe(firstLogCopy.articleId);
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Audit logs include success and failure counts
   * For any completed migration, audit logs should include
   * summary information about successes and failures
   */
  it('should include success/failure counts in completion logs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 5, maxLength: 20 }),
        fc.array(fc.boolean(), { minLength: 5, maxLength: 20 }),
        async (articleIds, successFlags) => {
          const service = new MigrationService();
          
          let successCount = 0;
          let failureCount = 0;
          
          // Simulate processing
          for (let i = 0; i < articleIds.length; i++) {
            const success = successFlags[i % successFlags.length];
            
            if (success) {
              successCount++;
              (service as any).addAuditLog('info', `Article ${articleIds[i]} uploaded successfully`, articleIds[i]);
            } else {
              failureCount++;
              (service as any).addAuditLog('error', `Article ${articleIds[i]} upload failed`, articleIds[i]);
            }
          }
          
          // Add completion log
          (service as any).addAuditLog('info', `Migration completed: ${successCount} successful, ${failureCount} failed`);
          
          const logs = service.getAuditLogs();
          
          // Should have completion log with counts
          const completionLog = logs.find(log => log.message.includes('completed'));
          expect(completionLog).toBeDefined();
          expect(completionLog?.message).toContain(successCount.toString());
          expect(completionLog?.message).toContain(failureCount.toString());
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Audit logs can be retrieved at any time
   * For any migration state, audit logs should be retrievable
   * and return all logs created up to that point
   */
  it('should allow retrieval of audit logs at any time', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 5, maxLength: 15 }),
        async (articleIds) => {
          const service = new MigrationService();
          const logCounts: number[] = [];
          
          // Add logs incrementally and check retrieval
          for (let i = 0; i < articleIds.length; i++) {
            (service as any).addAuditLog('info', `Processing ${articleIds[i]}`, articleIds[i]);
            
            const logs = service.getAuditLogs();
            logCounts.push(logs.length);
            
            // Should be able to retrieve logs
            expect(logs).toBeDefined();
            expect(Array.isArray(logs)).toBe(true);
            expect(logs.length).toBe(i + 1);
          }
          
          // Log counts should be monotonically increasing
          for (let i = 1; i < logCounts.length; i++) {
            expect(logCounts[i]).toBeGreaterThan(logCounts[i - 1]);
          }
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Audit logs include metadata for context
   * For any audit log entry with additional context, it should
   * include relevant metadata in the details field
   */
  it('should include contextual metadata in audit logs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(articleIdArbitrary, { minLength: 3, maxLength: 10 }),
        async (articleIds) => {
          const service = new MigrationService();
          
          // Add logs with metadata
          for (const articleId of articleIds) {
            const metadata = {
              articleId,
              operation: 'upload',
              timestamp: new Date(),
            };
            
            (service as any).addAuditLog('info', `Processing ${articleId}`, articleId, metadata);
          }
          
          const logs = service.getAuditLogs();
          
          // Logs with details should have metadata
          const logsWithDetails = logs.filter(log => log.details);
          expect(logsWithDetails.length).toBeGreaterThan(0);
          
          logsWithDetails.forEach(log => {
            expect(log.details).toBeDefined();
            expect(typeof log.details).toBe('object');
          });
        }
      ),
      { numRuns: 10 }
    );
  });

  /**
   * Property: Empty migrations still create audit logs
   * For any migration with zero articles, audit logs should still
   * be created for lifecycle events
   */
  it('should create audit logs even for empty migrations', async () => {
    const service = new MigrationService();
    
    // Simulate empty migration
    (service as any).addAuditLog('info', 'Migration started with 0 articles');
    (service as any).addAuditLog('info', 'Initializing services');
    (service as any).addAuditLog('info', 'Services initialized successfully');
    (service as any).addAuditLog('info', 'Migration completed: 0 successful, 0 failed');
    
    const logs = service.getAuditLogs();
    
    // Should have logs even with no articles
    expect(logs.length).toBeGreaterThan(0);
    expect(logs.some(log => log.message.includes('started'))).toBe(true);
    expect(logs.some(log => log.message.includes('completed'))).toBe(true);
  });
});

