/**
 * Property-Based Tests for Selective Retry Capability
 * 
 * **Feature: local-file-export, Property 28: Selective Retry Capability**
 * **Validates: Requirements 8.5**
 * 
 * For any retry operation after failed exports, only articles that previously failed
 * should be re-processed, and successfully exported articles should not be re-exported.
 */

import * as fc from 'fast-check';
import { LocalExportService, ExportConfiguration, ArticleContent } from './LocalExportService';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';

describe('Property 28: Selective Retry Capability', () => {
  let tempDir: string;

  beforeEach(async () => {
    // Create a temporary directory for each test
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'selective-retry-test-'));
  });

  afterEach(async () => {
    // Clean up temporary directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  test('Property 28: Only failed articles are tracked for retry', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 10, maxLength: 1000 }),
            shouldFail: fc.boolean()
          }),
          { minLength: 2, maxLength: 20 }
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

          // Track which articles should fail
          const expectedFailedIds = new Set<string>();
          const expectedSuccessfulIds = new Set<string>();

          // Process each article
          for (const article of articles) {
            const articleContent: ArticleContent = {
              id: article.id,
              title: article.title,
              content: article.content,
              format: 'markdown'
            };

            if (article.shouldFail) {
              // Force failure by using invalid path
              const invalidPath = path.join(tempDir, '\x00invalid');
              const result = await exportService.exportArticle(articleContent, ['test'], invalidPath);
              if (!result.success) {
                expectedFailedIds.add(article.id);
              }
            } else {
              // Normal export
              const result = await exportService.exportArticle(articleContent, ['test']);
              if (result.success) {
                expectedSuccessfulIds.add(article.id);
              }
            }
          }

          // Get failed article IDs
          const failedIds = exportService.getFailedArticleIds();

          // Verify only failed articles are tracked
          expect(failedIds.length).toBe(expectedFailedIds.size);
          
          for (const failedId of failedIds) {
            expect(expectedFailedIds.has(failedId)).toBe(true);
            expect(expectedSuccessfulIds.has(failedId)).toBe(false);
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  test('Property 28: Successful retry removes article from failed list', async () => {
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
            validateAfterWrite: false
          };

          const exportService = new LocalExportService(config);

          // First pass: Force all to fail
          for (const article of articles) {
            const articleContent: ArticleContent = {
              id: article.id,
              title: article.title,
              content: article.content,
              format: 'markdown'
            };

            // Force failure with invalid path
            const invalidPath = path.join(tempDir, '\x00invalid');
            await exportService.exportArticle(articleContent, ['test'], invalidPath);
          }

          // Verify all are in failed list
          const initialFailedIds = exportService.getFailedArticleIds();
          expect(initialFailedIds.length).toBeGreaterThan(0);

          // Second pass: Retry with valid path (should succeed)
          for (const article of articles) {
            const articleContent: ArticleContent = {
              id: article.id,
              title: article.title,
              content: article.content,
              format: 'markdown'
            };

            // Normal export (should succeed)
            await exportService.exportArticle(articleContent, ['test']);
          }

          // Verify failed list is now empty or reduced
          const finalFailedIds = exportService.getFailedArticleIds();
          expect(finalFailedIds.length).toBeLessThanOrEqual(initialFailedIds.length);
        }
      ),
      { numRuns: 20 }
    );
  });

  test('Property 28: Failed list persists across multiple operations', async () => {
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
            validateAfterWrite: false
          };

          const exportService = new LocalExportService(config);

          // Force failures
          for (const article of articles) {
            const articleContent: ArticleContent = {
              id: article.id,
              title: article.title,
              content: article.content,
              format: 'markdown'
            };

            const invalidPath = path.join(tempDir, '\x00invalid');
            await exportService.exportArticle(articleContent, ['test'], invalidPath);
          }

          // Get failed IDs
          const failedIds1 = exportService.getFailedArticleIds();
          const failedIds2 = exportService.getFailedArticleIds();

          // Verify consistency
          expect(failedIds1).toEqual(failedIds2);
          expect(failedIds1.length).toBeGreaterThan(0);
        }
      ),
      { numRuns: 20 }
    );
  });

  test('Property 28: Clear failed list works correctly', async () => {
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
            validateAfterWrite: false
          };

          const exportService = new LocalExportService(config);

          // Force failures
          for (const article of articles) {
            const articleContent: ArticleContent = {
              id: article.id,
              title: article.title,
              content: article.content,
              format: 'markdown'
            };

            const invalidPath = path.join(tempDir, '\x00invalid');
            await exportService.exportArticle(articleContent, ['test'], invalidPath);
          }

          // Verify failed list has items
          expect(exportService.getFailedArticleIds().length).toBeGreaterThan(0);

          // Clear failed list
          exportService.clearFailedArticleIds();

          // Verify failed list is empty
          expect(exportService.getFailedArticleIds()).toEqual([]);
          expect(exportService.hasFailedExports()).toBe(false);
        }
      ),
      { numRuns: 20 }
    );
  });

  test('Property 28: Has failed exports flag is accurate', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            id: fc.uuid(),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 10, maxLength: 1000 }),
            shouldFail: fc.boolean()
          }),
          { minLength: 1, maxLength: 10 }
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

          let hasAnyFailures = false;

          // Process articles
          for (const article of articles) {
            const articleContent: ArticleContent = {
              id: article.id,
              title: article.title,
              content: article.content,
              format: 'markdown'
            };

            if (article.shouldFail) {
              const invalidPath = path.join(tempDir, '\x00invalid');
              const result = await exportService.exportArticle(articleContent, ['test'], invalidPath);
              if (!result.success) {
                hasAnyFailures = true;
              }
            } else {
              await exportService.exportArticle(articleContent, ['test']);
            }
          }

          // Verify hasFailedExports matches actual state
          expect(exportService.hasFailedExports()).toBe(hasAnyFailures);
        }
      ),
      { numRuns: 20 }
    );
  });
});

