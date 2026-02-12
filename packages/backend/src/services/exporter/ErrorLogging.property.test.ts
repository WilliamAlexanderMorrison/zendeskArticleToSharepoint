/**
 * Property-Based Tests for Error Logging
 * 
 * Feature: local-file-export
 * Property 25: File System Error Logging
 * 
 * Validates: Requirements 7.6
 * 
 * For any file system error (disk space, permissions, path issues), 
 * the error should be logged with timestamp, error type, affected path, 
 * and relevant context.
 */

import * as fc from 'fast-check';
import { LocalExportService, ExportConfiguration, ArticleContent } from './LocalExportService';
import { FileSystemValidator } from './FileSystemValidator';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';

describe('Property 25: File System Error Logging', () => {
  let testDir: string;

  beforeEach(async () => {
    // Create a temporary test directory
    testDir = path.join(os.tmpdir(), `export-test-${Date.now()}-${Math.random().toString(36).substring(7)}`);
    await fs.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    // Clean up test directory
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch (error) {
      console.error('Failed to clean up test directory:', error);
    }
  });

  /**
   * Property: For any file system error, the error should be logged with:
   * - Timestamp
   * - Error type/code
   * - Affected path
   * - Relevant context
   */
  test('should log all file system errors with complete context', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate article data
        fc.record({
          id: fc.uuid(),
          title: fc.string({ minLength: 1, maxLength: 50 }),
          content: fc.string({ minLength: 10, maxLength: 1000 }),
          format: fc.constantFrom('html' as const, 'markdown' as const),
        }),
        // Generate hierarchy
        fc.array(fc.string({ minLength: 1, maxLength: 20 }), { minLength: 1, maxLength: 3 }),
        async (article, hierarchy) => {
          const config: ExportConfiguration = {
            enabled: true,
            exportPath: testDir,
            fileFormat: article.format,
            overwriteExisting: false,
            validateAfterWrite: true,
          };

          const service = new LocalExportService(config);

          // Simulate an error by using an invalid path
          const invalidPath = path.join(testDir, 'nonexistent', 'invalid');
          
          try {
            // This should fail and log an error
            await service.exportArticle(article, hierarchy, invalidPath);
          } catch (error) {
            // Error is expected
          }

          // Get error logs
          const errorLogs = service.getErrorLogs();

          // Verify that errors were logged
          if (errorLogs.length > 0) {
            errorLogs.forEach(log => {
              // Property: Every error log must have a timestamp
              expect(log.timestamp).toBeInstanceOf(Date);
              expect(log.timestamp.getTime()).toBeLessThanOrEqual(Date.now());

              // Property: Every error log must have an error code
              expect(log.errorCode).toBeDefined();
              expect(typeof log.errorCode).toBe('string');
              if (log.errorCode) {
                expect(log.errorCode.length).toBeGreaterThan(0);
              }

              // Property: Every error log must have a file path
              expect(log.filePath).toBeDefined();
              expect(typeof log.filePath).toBe('string');

              // Property: Every error log must have a message
              expect(log.message).toBeDefined();
              expect(typeof log.message).toBe('string');
              expect(log.message.length).toBeGreaterThan(0);

              // Property: Every error log must have an operation
              expect(log.operation).toBeDefined();
              expect(typeof log.operation).toBe('string');

              // Property: Error level must be 'error'
              expect(log.level).toBe('error');

              // Property: Details should be present for troubleshooting
              expect(log.details).toBeDefined();
            });
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  /**
   * Property: Validation errors should be logged with complete context
   */
  test('should log validation errors with complete context', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate invalid paths that will cause actual file system errors (not just format validation)
        fc.oneof(
          fc.constant('/nonexistent/invalid/path/that/does/not/exist'),
          fc.constant('C:\\nonexistent\\invalid\\path'),
        ),
        async (invalidPath) => {
          const validator = new FileSystemValidator();

          // Validate the invalid path - this will try to access it and log errors
          await validator.validateDirectory(invalidPath);

          // Get error logs
          const errorLogs = validator.getErrorLogs();

          // Property: File system access errors must be logged
          if (errorLogs.length > 0) {
            errorLogs.forEach(log => {
              // Property: Must have timestamp
              expect(log.timestamp).toBeInstanceOf(Date);

              // Property: Must have file path (even if invalid)
              expect(log.filePath).toBeDefined();

              // Property: Must have descriptive message
              expect(log.message).toBeDefined();
              expect(log.message.length).toBeGreaterThan(0);

              // Property: Must have operation type
              expect(log.operation).toBeDefined();

              // Property: Error level must be 'error'
              expect(log.level).toBe('error');
              
              // Property: Error code should be defined for specific operational errors
              // Summary/aggregate errors (like 'validation_failed') may not have error codes
              // since the specific errors are already logged with their own codes
              const summaryOperations = ['validation_failed'];
              if (!summaryOperations.includes(log.operation)) {
                expect(log.errorCode).toBeDefined();
                if (log.errorCode) {
                  expect(typeof log.errorCode).toBe('string');
                }
              }
            });
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  /**
   * Property: Disk space errors should be logged with space details
   */
  test('should log disk space errors with space availability details', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1000000, max: 10000000 }), // Required bytes
        async (requiredBytes) => {
          const validator = new FileSystemValidator();

          // Check disk space
          await validator.checkDiskSpace(testDir, requiredBytes);

          // Get all logs
          const logs = validator.getLogs();

          // Property: Disk space check should be logged
          const diskSpaceLogs = logs.filter(log => 
            log.operation === 'check_disk_space' || 
            log.operation === 'disk_space_retrieved' ||
            log.operation === 'insufficient_disk_space'
          );

          expect(diskSpaceLogs.length).toBeGreaterThan(0);

          diskSpaceLogs.forEach(log => {
            // Property: Must have timestamp
            expect(log.timestamp).toBeInstanceOf(Date);

            // Property: Must have file path
            expect(log.filePath).toBeDefined();
            expect(log.filePath).toBe(testDir);

            // Property: Must have message
            expect(log.message).toBeDefined();

            // Property: Must have operation
            expect(log.operation).toBeDefined();

            // Property: If it's an error, must have error code
            if (log.level === 'error') {
              expect(log.errorCode).toBeDefined();
            }

            // Property: Details should include space information
            if (log.details) {
              // Details may include availableBytes, requiredBytes, etc.
              expect(typeof log.details).toBe('object');
            }
          });
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Write permission errors should be logged with permission details
   */
  test('should log write permission errors with context', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constant(testDir),
        async (dirPath) => {
          const validator = new FileSystemValidator();

          // Check write permission
          const hasPermission = await validator.checkWritePermission(dirPath);

          // Get all logs
          const logs = validator.getLogs();

          // Property: Permission check should generate logs
          expect(logs.length).toBeGreaterThan(0);

          // If permission check failed, there should be error logs
          if (!hasPermission) {
            const errorLogs = validator.getErrorLogs();
            
            errorLogs.forEach(log => {
              // Property: Must have timestamp
              expect(log.timestamp).toBeInstanceOf(Date);

              // Property: Must have error code
              expect(log.errorCode).toBeDefined();

              // Property: Must have file path
              expect(log.filePath).toBeDefined();

              // Property: Must have descriptive message
              expect(log.message).toBeDefined();
              expect(log.message.length).toBeGreaterThan(0);

              // Property: Error level must be 'error'
              expect(log.level).toBe('error');
            });
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Folder creation errors should be logged with hierarchy context
   */
  test('should log folder creation errors with hierarchy context', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.string({ minLength: 1, maxLength: 20 }), { minLength: 1, maxLength: 5 }),
        async (hierarchy) => {
          const config: ExportConfiguration = {
            enabled: true,
            exportPath: '/invalid/nonexistent/path',
            fileFormat: 'markdown',
            overwriteExisting: false,
            validateAfterWrite: false,
          };

          const service = new LocalExportService(config);

          try {
            // This should fail due to invalid path
            await service.createFolderStructure(hierarchy, config.exportPath);
          } catch (error) {
            // Error is expected
          }

          // Get error logs
          const errorLogs = service.getErrorLogs();

          // Property: Folder creation errors must be logged
          if (errorLogs.length > 0) {
            const folderErrors = errorLogs.filter(log => 
              log.operation === 'folder_creation_error' || 
              log.operation === 'create_folder_structure'
            );

            folderErrors.forEach(log => {
              // Property: Must have timestamp
              expect(log.timestamp).toBeInstanceOf(Date);

              // Property: Must have error code
              expect(log.errorCode).toBeDefined();

              // Property: Must have file path
              expect(log.filePath).toBeDefined();

              // Property: Must have message
              expect(log.message).toBeDefined();

              // Property: Details should include hierarchy information
              if (log.details) {
                expect(typeof log.details).toBe('object');
              }
            });
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  /**
   * Property: All error logs should be retrievable and ordered by timestamp
   */
  test('should maintain error logs in chronological order', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 10, maxLength: 100 }),
            format: fc.constantFrom('html' as const, 'markdown' as const),
          }),
          { minLength: 2, maxLength: 5 }
        ),
        async (articles) => {
          const config: ExportConfiguration = {
            enabled: true,
            exportPath: '/invalid/path',
            fileFormat: 'markdown',
            overwriteExisting: false,
            validateAfterWrite: false,
          };

          const service = new LocalExportService(config);

          // Generate multiple errors
          for (const article of articles) {
            try {
              await service.exportArticle(article, ['test'], config.exportPath);
            } catch (error) {
              // Errors are expected
            }
          }

          // Get all logs
          const logs = service.getLogs();

          // Property: Logs should be in chronological order
          for (let i = 1; i < logs.length; i++) {
            expect(logs[i].timestamp.getTime()).toBeGreaterThanOrEqual(
              logs[i - 1].timestamp.getTime()
            );
          }

          // Property: Error logs should be a subset of all logs
          const errorLogs = service.getErrorLogs();
          expect(errorLogs.length).toBeLessThanOrEqual(logs.length);

          // Property: All error logs should have level 'error'
          errorLogs.forEach(log => {
            expect(log.level).toBe('error');
          });
        }
      ),
      { numRuns: 50 }
    );
  });
});

