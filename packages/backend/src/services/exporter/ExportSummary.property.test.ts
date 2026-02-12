/**
 * Property-Based Tests for Export Summary Completeness
 * 
 * **Feature: local-file-export, Property 27: Export Summary Completeness**
 * **Validates: Requirements 8.4**
 * 
 * For any completed migration with local export enabled, the summary report should contain
 * accurate counts of total articles processed, successful exports, and failed exports.
 */

import * as fc from 'fast-check';
import { LocalExportService, ExportConfiguration, ArticleContent } from './LocalExportService';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';

describe('Property 27: Export Summary Completeness', () => {
  let tempDir: string;

  beforeEach(async () => {
    // Create a temporary directory for each test
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'export-summary-test-'));
  });

  afterEach(async () => {
    // Clean up temporary directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  test('Property 27: Export summary contains accurate counts for all processed articles', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate a list of articles with varying success/failure scenarios
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 10, maxLength: 1000 }),
            shouldFail: fc.boolean()
          }),
          { minLength: 1, maxLength: 20 }
        ),
        async (articles) => {
          // Create export configuration
          const config: ExportConfiguration = {
            enabled: true,
            exportPath: tempDir,
            fileFormat: 'markdown',
            overwriteExisting: false,
            validateAfterWrite: true
          };

          const exportService = new LocalExportService(config);

          // Track expected counts
          let expectedSuccessful = 0;
          let expectedFailed = 0;

          // Process each article
          for (const article of articles) {
            const articleContent: ArticleContent = {
              id: article.id,
              title: article.title,
              content: article.content,
              format: 'markdown'
            };

            if (article.shouldFail) {
              // Simulate failure by using an invalid export path for this article
              const invalidPath = path.join(tempDir, 'nonexistent', 'invalid');
              try {
                await exportService.exportArticle(articleContent, ['test'], invalidPath);
                // If it somehow succeeds, count it
                expectedSuccessful++;
              } catch {
                expectedFailed++;
              }
            } else {
              // Normal export
              const result = await exportService.exportArticle(articleContent, ['test']);
              if (result.success) {
                expectedSuccessful++;
              } else {
                expectedFailed++;
              }
            }
          }

          // Get export summary
          const summary = exportService.getExportSummary();

          // Verify summary completeness
          expect(summary).toBeDefined();
          expect(summary.totalProcessed).toBe(expectedSuccessful + expectedFailed);
          expect(summary.successful).toBe(expectedSuccessful);
          expect(summary.failed).toBe(expectedFailed);
          expect(summary.exportPath).toBe(tempDir);
          expect(summary.failedExports).toHaveLength(expectedFailed);
          expect(summary.timestamp).toBeInstanceOf(Date);

          // Verify failed export details
          for (const failedExport of summary.failedExports) {
            expect(failedExport.articleId).toBeDefined();
            expect(failedExport.errorCode).toBeDefined();
            expect(failedExport.errorMessage).toBeDefined();
            expect(failedExport.timestamp).toBeInstanceOf(Date);
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  test('Property 27: Export summary accurately reflects zero failures', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          { minLength: 1, maxLength: 10 }
        ),
        async (articles) => {
          const config: ExportConfiguration = {
            enabled: true,
            exportPath: tempDir,
            fileFormat: 'markdown',
            overwriteExisting: false,
            validateAfterWrite: true
          };

          const exportService = new LocalExportService(config);

          // Export all articles successfully
          for (const article of articles) {
            const articleContent: ArticleContent = {
              id: article.id,
              title: article.title,
              content: article.content,
              format: 'markdown'
            };

            await exportService.exportArticle(articleContent, ['test']);
          }

          // Get export summary
          const summary = exportService.getExportSummary();

          // Verify no failures
          expect(summary.totalProcessed).toBe(articles.length);
          expect(summary.successful).toBe(articles.length);
          expect(summary.failed).toBe(0);
          expect(summary.failedExports).toHaveLength(0);
        }
      ),
      { numRuns: 20 }
    );
  });

  test('Property 27: Export summary includes export path in all cases', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          { minLength: 0, maxLength: 5 }
        ),
        async (articles) => {
          const config: ExportConfiguration = {
            enabled: true,
            exportPath: tempDir,
            fileFormat: 'markdown',
            overwriteExisting: false,
            validateAfterWrite: false
          };

          const exportService = new LocalExportService(config);

          // Process articles (if any)
          for (const article of articles) {
            const articleContent: ArticleContent = {
              id: article.id,
              title: article.title,
              content: article.content,
              format: 'markdown'
            };

            await exportService.exportArticle(articleContent, ['test']);
          }

          // Get export summary
          const summary = exportService.getExportSummary();

          // Verify export path is always present
          expect(summary.exportPath).toBe(tempDir);
          expect(summary.exportPath).toBeTruthy();
        }
      ),
      { numRuns: 20 }
    );
  });
});

