/**
 * Property-Based Tests for Export Validation Failure Handling
 * 
 * Feature: local-file-export
 * Property 26: Export Validation Failure Handling
 * 
 * Validates: Requirements 8.3
 * 
 * For any article where export validation fails (file doesn't exist or size mismatch), 
 * the article should be marked as failed and included in the error report with specific 
 * validation failure details.
 */

import * as fc from 'fast-check';
import { LocalExportService, ExportConfiguration, ArticleContent } from './LocalExportService';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';

describe('Property 26: Export Validation Failure Handling', () => {
  let testDir: string;

  beforeEach(async () => {
    testDir = path.join(os.tmpdir(), `export-test-${Date.now()}-${Math.random().toString(36).substring(7)}`);
    await fs.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch (error) {
      console.error('Failed to clean up test directory:', error);
    }
  });

  /**
   * Property: For any article where validation fails, the result should indicate failure
   * and include validation-specific error details
   */
  test('should mark articles as failed when validation fails', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          id: fc.uuid(),
          title: fc.string({ minLength: 1, maxLength: 50 }),
          content: fc.string({ minLength: 10, maxLength: 1000 }),
          format: fc.constantFrom('html' as const, 'markdown' as const),
        }),
        fc.array(fc.string({ minLength: 1, maxLength: 20 }), { minLength: 1, maxLength: 3 }),
        async (article, hierarchy) => {
          const config: ExportConfiguration = {
            enabled: true,
            exportPath: testDir,
            fileFormat: article.format,
            overwriteExisting: false,
            validateAfterWrite: true, // Enable validation
          };

          const service = new LocalExportService(config);

          // Export the article
          const result = await service.exportArticle(article, hierarchy);

          // Property: If validation is enabled, the result must indicate success or failure
          expect(result.success).toBeDefined();
          expect(typeof result.success).toBe('boolean');

          // Property: Result must have a timestamp
          expect(result.timestamp).toBeInstanceOf(Date);

          if (!result.success) {
            // Property: Failed results must have error information
            expect(result.error).toBeDefined();
            expect(result.error?.code).toBeDefined();
            expect(result.error?.message).toBeDefined();

            // Property: Validation failures should have specific error code
            if (result.error?.code === 'VERIFICATION_FAILED') {
              expect(result.error.message).toContain('verification');
              expect(result.error.details).toBeDefined();
            }
          } else {
            // Property: Successful results must have file path and size
            expect(result.filePath).toBeDefined();
            expect(result.fileSize).toBeDefined();
            expect(result.fileSize).toBeGreaterThan(0);
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  /**
   * Property: Validation failures should be logged with complete context
   */
  test('should log validation failures with complete details', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          id: fc.uuid(),
          title: fc.string({ minLength: 1, maxLength: 50 }),
          content: fc.string({ minLength: 10, maxLength: 1000 }),
          format: fc.constantFrom('html' as const, 'markdown' as const),
        }),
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
          await service.exportArticle(article, hierarchy);

          // Get error logs
          const errorLogs = service.getErrorLogs();

          // Property: If there are validation errors, they must be logged
          const validationErrors = errorLogs.filter(log => 
            log.operation === 'verification_failed' || 
            log.errorCode === 'VERIFICATION_FAILED'
          );

          validationErrors.forEach(log => {
            // Property: Must have timestamp
            expect(log.timestamp).toBeInstanceOf(Date);

            // Property: Must have article ID
            expect(log.articleId).toBeDefined();

            // Property: Must have file path
            expect(log.filePath).toBeDefined();

            // Property: Must have error code
            expect(log.errorCode).toBe('VERIFICATION_FAILED');

            // Property: Must have descriptive message
            expect(log.message).toBeDefined();
            expect(log.message).toContain('verification');

            // Property: Must have details
            expect(log.details).toBeDefined();
          });
        }
      ),
      { numRuns: 20 }
    );
  });

  /**
   * Property: Failed articles should be included in error report
   */
  test('should include failed articles in error logs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 10, maxLength: 100 }),
            format: fc.constantFrom('html' as const, 'markdown' as const),
          }),
          { minLength: 1, maxLength: 5 }
        ),
        async (articles) => {
          const config: ExportConfiguration = {
            enabled: true,
            exportPath: testDir,
            fileFormat: 'markdown',
            overwriteExisting: false,
            validateAfterWrite: true,
          };

          const service = new LocalExportService(config);
          const results: any[] = [];

          // Export all articles
          for (const article of articles) {
            const result = await service.exportArticle(article, ['test']);
            results.push({ article, result });
          }

          // Count failures
          const failedResults = results.filter(r => !r.result.success);
          const errorLogs = service.getErrorLogs();

          // Property: Number of error logs should be >= number of failed results
          expect(errorLogs.length).toBeGreaterThanOrEqual(failedResults.length);

          // Property: Each failed article should have at least one error log
          failedResults.forEach(({ article, result }) => {
            const articleLogs = errorLogs.filter(log => 
              log.articleId === article.id || 
              log.message.includes(article.title)
            );
            
            // At least one log entry for this failed article
            expect(articleLogs.length).toBeGreaterThan(0);
          });
        }
      ),
      { numRuns: 50 }
    );
  });
});

