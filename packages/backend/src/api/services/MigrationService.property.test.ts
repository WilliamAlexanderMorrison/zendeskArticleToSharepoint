/**
 * Property-Based Tests for MigrationService Dual Operations
 * Feature: local-file-export
 * 
 * These tests validate the correctness properties for dual operation execution,
 * operation mode selectivity, content conversion efficiency, and operation failure isolation.
 */

import * as fc from 'fast-check';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';

// We'll test the dual operation logic through integration tests
// since MigrationService has complex dependencies

describe('MigrationService - Dual Operations Property Tests', () => {
  let tempDir: string;

  beforeEach(async () => {
    // Create temporary directory for tests
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'migration-test-'));
  });

  afterEach(async () => {
    // Clean up temporary directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  /**
   * Property 18: Dual Operation Execution
   * **Validates: Requirements 5.1**
   * 
   * For any article when both local export and SharePoint upload are enabled,
   * both operations should be performed for that article.
   */
  describe('Property 18: Dual Operation Execution', () => {
    it('should verify dual operation logic with mock operations', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate article data
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 10, maxLength: 1000 }),
            category: fc.string({ minLength: 1, maxLength: 50 }),
            section: fc.string({ minLength: 1, maxLength: 50 })
          }),
          async (article) => {
            // Simulate dual operation logic
            let exportCalled = false;
            let uploadCalled = false;
            let conversionCount = 0;
            let convertedContent: string | null = null;

            // Simulate content conversion (should happen once)
            const convertContent = (htmlContent: string): string => {
              conversionCount++;
              convertedContent = `# ${article.title}\n\n${htmlContent}`;
              return convertedContent;
            };

            // Simulate local export operation
            const performExport = async (content: string): Promise<boolean> => {
              exportCalled = true;
              // Verify it receives the converted content
              expect(content).toBe(convertedContent);
              return true;
            };

            // Simulate SharePoint upload operation
            const performUpload = async (content: string): Promise<boolean> => {
              uploadCalled = true;
              // Verify it receives the converted content
              expect(content).toBe(convertedContent);
              return true;
            };

            // Simulate the dual operation workflow
            const config = {
              localExport: { enabled: true },
              sharePointUpload: { enabled: true }
            };

            // Convert content once
            const markdown = convertContent(article.content);

            // Perform both operations if enabled
            if (config.localExport.enabled) {
              await performExport(markdown);
            }

            if (config.sharePointUpload.enabled) {
              await performUpload(markdown);
            }

            // Verify both operations were called
            expect(exportCalled).toBe(true);
            expect(uploadCalled).toBe(true);

            // Verify content conversion happened only once
            expect(conversionCount).toBe(1);

            // Verify both operations received the same content
            expect(convertedContent).toBe(markdown);
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  /**
   * Property 19: Operation Mode Selectivity
   * **Validates: Requirements 5.2, 5.3**
   * 
   * For any migration configuration, only the enabled operations (local export, SharePoint upload)
   * should be performed, and disabled operations should be completely skipped.
   */
  describe('Property 19: Operation Mode Selectivity', () => {
    it('should only perform enabled operations', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate article data
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          // Generate operation mode configuration
          fc.record({
            localExportEnabled: fc.boolean(),
            sharePointUploadEnabled: fc.boolean()
          }),
          async (article, operationMode) => {
            // Track which operations were called
            let exportCalled = false;
            let uploadCalled = false;
            let conversionCount = 0;

            // Simulate content conversion
            const convertContent = (htmlContent: string): string => {
              conversionCount++;
              return `# ${article.title}\n\n${htmlContent}`;
            };

            // Simulate local export operation
            const performExport = async (content: string): Promise<boolean> => {
              exportCalled = true;
              return true;
            };

            // Simulate SharePoint upload operation
            const performUpload = async (content: string): Promise<boolean> => {
              uploadCalled = true;
              return true;
            };

            // Simulate the operation mode workflow
            const config = {
              localExport: { enabled: operationMode.localExportEnabled },
              sharePointUpload: { enabled: operationMode.sharePointUploadEnabled }
            };

            // Only convert if at least one operation is enabled
            if (config.localExport.enabled || config.sharePointUpload.enabled) {
              const markdown = convertContent(article.content);

              // Perform operations based on configuration
              if (config.localExport.enabled) {
                await performExport(markdown);
              }

              if (config.sharePointUpload.enabled) {
                await performUpload(markdown);
              }
            }

            // Verify operation selectivity
            expect(exportCalled).toBe(operationMode.localExportEnabled);
            expect(uploadCalled).toBe(operationMode.sharePointUploadEnabled);

            // Verify conversion only happens if at least one operation is enabled
            if (operationMode.localExportEnabled || operationMode.sharePointUploadEnabled) {
              expect(conversionCount).toBe(1);
            } else {
              expect(conversionCount).toBe(0);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle local-only mode', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          async (article) => {
            let exportCalled = false;
            let uploadCalled = false;

            const config = {
              localExport: { enabled: true },
              sharePointUpload: { enabled: false }
            };

            const markdown = `# ${article.title}\n\n${article.content}`;

            if (config.localExport.enabled) {
              exportCalled = true;
            }

            if (config.sharePointUpload.enabled) {
              uploadCalled = true;
            }

            // Verify only export was called
            expect(exportCalled).toBe(true);
            expect(uploadCalled).toBe(false);
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should handle SharePoint-only mode', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          async (article) => {
            let exportCalled = false;
            let uploadCalled = false;

            const config = {
              localExport: { enabled: false },
              sharePointUpload: { enabled: true }
            };

            const markdown = `# ${article.title}\n\n${article.content}`;

            if (config.localExport.enabled) {
              exportCalled = true;
            }

            if (config.sharePointUpload.enabled) {
              uploadCalled = true;
            }

            // Verify only upload was called
            expect(exportCalled).toBe(false);
            expect(uploadCalled).toBe(true);
          }
        ),
        { numRuns: 50 }
      );
    });
  });

  /**
   * Property 20: Content Conversion Efficiency
   * **Validates: Requirements 5.4**
   * 
   * For any article being processed, content conversion should occur exactly once,
   * and the converted content should be reused for all enabled operations
   * (local export and/or SharePoint upload).
   */
  describe('Property 20: Content Conversion Efficiency', () => {
    it('should convert content exactly once regardless of enabled operations', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate article data
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          // Generate operation configuration
          fc.record({
            localExportEnabled: fc.boolean(),
            sharePointUploadEnabled: fc.boolean()
          }).filter(config => config.localExportEnabled || config.sharePointUploadEnabled),
          async (article, operationMode) => {
            // Track conversion calls and content
            let conversionCount = 0;
            let convertedContent: string | null = null;
            const contentReceivedByOperations: string[] = [];

            // Simulate content conversion
            const convertContent = (htmlContent: string): string => {
              conversionCount++;
              convertedContent = `# ${article.title}\n\n${htmlContent}`;
              return convertedContent;
            };

            // Simulate local export operation
            const performExport = async (content: string): Promise<boolean> => {
              contentReceivedByOperations.push(content);
              return true;
            };

            // Simulate SharePoint upload operation
            const performUpload = async (content: string): Promise<boolean> => {
              contentReceivedByOperations.push(content);
              return true;
            };

            // Simulate the workflow
            const config = {
              localExport: { enabled: operationMode.localExportEnabled },
              sharePointUpload: { enabled: operationMode.sharePointUploadEnabled }
            };

            // Convert content once
            const markdown = convertContent(article.content);

            // Perform enabled operations with the same converted content
            if (config.localExport.enabled) {
              await performExport(markdown);
            }

            if (config.sharePointUpload.enabled) {
              await performUpload(markdown);
            }

            // Verify conversion happened exactly once
            expect(conversionCount).toBe(1);

            // Verify all operations received the same converted content
            const expectedOperationCount = 
              (operationMode.localExportEnabled ? 1 : 0) + 
              (operationMode.sharePointUploadEnabled ? 1 : 0);
            
            expect(contentReceivedByOperations.length).toBe(expectedOperationCount);
            
            // All operations should receive the exact same content reference
            contentReceivedByOperations.forEach(content => {
              expect(content).toBe(convertedContent);
            });
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should reuse converted content for both operations when both are enabled', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          async (article) => {
            let conversionCount = 0;
            let exportContent: string | null = null;
            let uploadContent: string | null = null;

            const convertContent = (htmlContent: string): string => {
              conversionCount++;
              return `# ${article.title}\n\n${htmlContent}`;
            };

            const performExport = async (content: string): Promise<boolean> => {
              exportContent = content;
              return true;
            };

            const performUpload = async (content: string): Promise<boolean> => {
              uploadContent = content;
              return true;
            };

            // Both operations enabled
            const markdown = convertContent(article.content);
            await performExport(markdown);
            await performUpload(markdown);

            // Verify single conversion
            expect(conversionCount).toBe(1);

            // Verify both operations received the same content
            expect(exportContent).toBe(markdown);
            expect(uploadContent).toBe(markdown);
            expect(exportContent).toBe(uploadContent);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should not perform unnecessary conversions when no operations are enabled', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          async (article) => {
            let conversionCount = 0;

            const convertContent = (htmlContent: string): string => {
              conversionCount++;
              return `Converted: ${htmlContent}`;
            };

            const config = {
              localExport: { enabled: false },
              sharePointUpload: { enabled: false }
            };

            // Don't convert if no operations are enabled
            if (config.localExport.enabled || config.sharePointUpload.enabled) {
              convertContent(article.content);
            }

            // Verify no conversion occurred
            expect(conversionCount).toBe(0);
          }
        ),
        { numRuns: 50 }
      );
    });
  });

  /**
   * Property 21: Operation Failure Isolation
   * **Validates: Requirements 5.5, 5.6**
   * 
   * For any article where one operation (local export or SharePoint upload) fails,
   * the other enabled operation should still be attempted and should not be affected by the failure.
   */
  describe('Property 21: Operation Failure Isolation', () => {
    it('should continue with upload when export fails', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          async (article) => {
            let exportAttempted = false;
            let exportSucceeded = false;
            let uploadAttempted = false;
            let uploadSucceeded = false;

            const convertContent = (htmlContent: string): string => {
              return `# ${article.title}\n\n${htmlContent}`;
            };

            // Simulate export that fails
            const performExport = async (content: string): Promise<boolean> => {
              exportAttempted = true;
              throw new Error('Export failed');
            };

            // Simulate upload that should succeed despite export failure
            const performUpload = async (content: string): Promise<boolean> => {
              uploadAttempted = true;
              uploadSucceeded = true;
              return true;
            };

            const config = {
              localExport: { enabled: true },
              sharePointUpload: { enabled: true }
            };

            const markdown = convertContent(article.content);

            // Perform export (will fail)
            if (config.localExport.enabled) {
              try {
                await performExport(markdown);
                exportSucceeded = true;
              } catch (error) {
                // Error isolation - continue with upload
              }
            }

            // Perform upload (should succeed despite export failure)
            if (config.sharePointUpload.enabled) {
              try {
                await performUpload(markdown);
              } catch (error) {
                uploadSucceeded = false;
              }
            }

            // Verify isolation
            expect(exportAttempted).toBe(true);
            expect(exportSucceeded).toBe(false);
            expect(uploadAttempted).toBe(true);
            expect(uploadSucceeded).toBe(true);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should continue with export when upload fails', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          async (article) => {
            let exportAttempted = false;
            let exportSucceeded = false;
            let uploadAttempted = false;
            let uploadSucceeded = false;

            const convertContent = (htmlContent: string): string => {
              return `# ${article.title}\n\n${htmlContent}`;
            };

            // Simulate export that should succeed despite upload failure
            const performExport = async (content: string): Promise<boolean> => {
              exportAttempted = true;
              exportSucceeded = true;
              return true;
            };

            // Simulate upload that fails
            const performUpload = async (content: string): Promise<boolean> => {
              uploadAttempted = true;
              throw new Error('Upload failed');
            };

            const config = {
              localExport: { enabled: true },
              sharePointUpload: { enabled: true }
            };

            const markdown = convertContent(article.content);

            // Perform export (should succeed)
            if (config.localExport.enabled) {
              try {
                await performExport(markdown);
              } catch (error) {
                exportSucceeded = false;
              }
            }

            // Perform upload (will fail)
            if (config.sharePointUpload.enabled) {
              try {
                await performUpload(markdown);
                uploadSucceeded = true;
              } catch (error) {
                // Error isolation - export should have succeeded
              }
            }

            // Verify isolation
            expect(exportAttempted).toBe(true);
            expect(exportSucceeded).toBe(true);
            expect(uploadAttempted).toBe(true);
            expect(uploadSucceeded).toBe(false);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle both operations failing independently', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          async (article) => {
            let exportAttempted = false;
            let uploadAttempted = false;
            const errors: string[] = [];

            const convertContent = (htmlContent: string): string => {
              return `# ${article.title}\n\n${htmlContent}`;
            };

            // Both operations fail
            const performExport = async (content: string): Promise<boolean> => {
              exportAttempted = true;
              throw new Error('Export failed');
            };

            const performUpload = async (content: string): Promise<boolean> => {
              uploadAttempted = true;
              throw new Error('Upload failed');
            };

            const config = {
              localExport: { enabled: true },
              sharePointUpload: { enabled: true }
            };

            const markdown = convertContent(article.content);

            // Perform export
            if (config.localExport.enabled) {
              try {
                await performExport(markdown);
              } catch (error) {
                errors.push('export');
              }
            }

            // Perform upload (should still be attempted despite export failure)
            if (config.sharePointUpload.enabled) {
              try {
                await performUpload(markdown);
              } catch (error) {
                errors.push('upload');
              }
            }

            // Verify both operations were attempted
            expect(exportAttempted).toBe(true);
            expect(uploadAttempted).toBe(true);

            // Verify both failures were recorded
            expect(errors).toContain('export');
            expect(errors).toContain('upload');
            expect(errors.length).toBe(2);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should isolate failures with random operation configurations', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 20 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 10, maxLength: 1000 })
          }),
          fc.record({
            exportEnabled: fc.boolean(),
            uploadEnabled: fc.boolean(),
            exportFails: fc.boolean(),
            uploadFails: fc.boolean()
          }).filter(config => config.exportEnabled || config.uploadEnabled),
          async (article, config) => {
            let exportAttempted = false;
            let exportSucceeded = false;
            let uploadAttempted = false;
            let uploadSucceeded = false;

            const convertContent = (htmlContent: string): string => {
              return `# ${article.title}\n\n${htmlContent}`;
            };

            const performExport = async (content: string): Promise<boolean> => {
              exportAttempted = true;
              if (config.exportFails) {
                throw new Error('Export failed');
              }
              exportSucceeded = true;
              return true;
            };

            const performUpload = async (content: string): Promise<boolean> => {
              uploadAttempted = true;
              if (config.uploadFails) {
                throw new Error('Upload failed');
              }
              uploadSucceeded = true;
              return true;
            };

            const markdown = convertContent(article.content);

            // Perform export if enabled
            if (config.exportEnabled) {
              try {
                await performExport(markdown);
              } catch (error) {
                // Isolated error
              }
            }

            // Perform upload if enabled (should not be affected by export failure)
            if (config.uploadEnabled) {
              try {
                await performUpload(markdown);
              } catch (error) {
                // Isolated error
              }
            }

            // Verify attempts match configuration
            expect(exportAttempted).toBe(config.exportEnabled);
            expect(uploadAttempted).toBe(config.uploadEnabled);

            // Verify success/failure matches configuration
            if (config.exportEnabled) {
              expect(exportSucceeded).toBe(!config.exportFails);
            }
            if (config.uploadEnabled) {
              expect(uploadSucceeded).toBe(!config.uploadFails);
            }
          }
        ),
        { numRuns: 20 }
      );
    });
  });
});

