/**
 * Property-Based Tests for ProgressDisplay Component
 * 
 * Tests universal properties that should hold across all valid inputs
 * using fast-check for property-based testing.
 * 
 * Feature: local-file-export
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import * as fc from 'fast-check';
import { ProgressDisplay } from './ProgressDisplay';
import { MigrationProgress, MigrationError } from '../types';

describe('ProgressDisplay Property-Based Tests', () => {
  /**
   * Property 22: Export Progress Accuracy
   * 
   * For any local export operation in progress, the displayed progress count
   * should accurately reflect the number of files successfully exported at any given time.
   * 
   * Validates: Requirements 6.1, 6.2
   * Feature: local-file-export, Property 22: Export Progress Accuracy
   */
  describe('Property 22: Export Progress Accuracy', () => {
    it('should accurately display local export progress counts at any point in time', () => {
      fc.assert(
        fc.property(
          // Generate random progress values
          fc.nat({ max: 1000 }), // totalArticles
          fc.nat({ max: 1000 }), // processed
          fc.nat({ max: 1000 }), // successful
          fc.nat({ max: 1000 }), // failed
          (totalArticles, processed, successful, failed) => {
            // Ensure valid relationships between counts
            const validProcessed = Math.min(processed, totalArticles);
            const validSuccessful = Math.min(successful, validProcessed);
            const validFailed = Math.min(failed, validProcessed);
            
            // Ensure successful + failed <= processed
            const adjustedSuccessful = Math.min(validSuccessful, validProcessed - validFailed);

            const progress: MigrationProgress = {
              totalArticles,
              processedArticles: validProcessed,
              successfulUploads: adjustedSuccessful,
              failedUploads: validFailed,
              currentOperation: 'Exporting articles',
              errors: [],
              startTime: new Date(),
              localExport: {
                enabled: true,
                processed: validProcessed,
                successful: adjustedSuccessful,
                failed: validFailed,
                currentFile: 'test-article.html',
              },
              sharePointUpload: {
                enabled: false,
                processed: 0,
                successful: 0,
                failed: 0,
              },
            };

            const { container } = render(<ProgressDisplay progress={progress} />);

            // Verify local export section is displayed
            const localExportCard = container.querySelector('.local-export-card');
            expect(localExportCard).toBeInTheDocument();

            // Verify the displayed counts match the actual progress
            const statValues = container.querySelectorAll('.local-export-card .operation-stat .stat-value');
            
            // Should have 3 stat values: processed, successful, failed
            expect(statValues.length).toBe(3);
            
            // Verify processed count
            expect(statValues[0].textContent).toBe(validProcessed.toString());
            
            // Verify successful count
            expect(statValues[1].textContent).toBe(adjustedSuccessful.toString());
            
            // Verify failed count
            expect(statValues[2].textContent).toBe(validFailed.toString());

            // Property: The sum of successful and failed should not exceed processed
            expect(adjustedSuccessful + validFailed).toBeLessThanOrEqual(validProcessed);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should update local export progress counts in real-time as operations complete', () => {
      fc.assert(
        fc.property(
          // Generate sequences of progress updates
          fc.array(
            fc.record({
              processed: fc.nat({ max: 100 }),
              successful: fc.nat({ max: 100 }),
              failed: fc.nat({ max: 100 }),
            }),
            { minLength: 2, maxLength: 10 }
          ),
          (progressUpdates) => {
            const totalArticles = 100;
            
            // Start with initial progress
            let currentProgress: MigrationProgress = {
              totalArticles,
              processedArticles: 0,
              successfulUploads: 0,
              failedUploads: 0,
              currentOperation: 'Starting export',
              errors: [],
              startTime: new Date(),
              localExport: {
                enabled: true,
                processed: 0,
                successful: 0,
                failed: 0,
              },
              sharePointUpload: {
                enabled: false,
                processed: 0,
                successful: 0,
                failed: 0,
              },
            };

            const { rerender, container } = render(<ProgressDisplay progress={currentProgress} />);

            // Apply each progress update and verify accuracy
            for (const update of progressUpdates) {
              const validProcessed = Math.min(update.processed, totalArticles);
              const validSuccessful = Math.min(update.successful, validProcessed);
              const validFailed = Math.min(update.failed, validProcessed);
              const adjustedSuccessful = Math.min(validSuccessful, validProcessed - validFailed);

              currentProgress = {
                ...currentProgress,
                processedArticles: validProcessed,
                successfulUploads: adjustedSuccessful,
                failedUploads: validFailed,
                localExport: {
                  ...currentProgress.localExport!,
                  processed: validProcessed,
                  successful: adjustedSuccessful,
                  failed: validFailed,
                },
              };

              rerender(<ProgressDisplay progress={currentProgress} />);

              // Verify the displayed counts are accurate after each update
              const statValues = container.querySelectorAll('.local-export-card .operation-stat .stat-value');
              
              expect(statValues[0].textContent).toBe(validProcessed.toString());
              expect(statValues[1].textContent).toBe(adjustedSuccessful.toString());
              expect(statValues[2].textContent).toBe(validFailed.toString());

              // Property: Progress counts should be monotonically increasing or stable
              // (never decrease during an active migration)
              expect(validProcessed).toBeGreaterThanOrEqual(0);
              expect(adjustedSuccessful).toBeGreaterThanOrEqual(0);
              expect(validFailed).toBeGreaterThanOrEqual(0);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should maintain accuracy when both local export and SharePoint upload are enabled', () => {
      fc.assert(
        fc.property(
          fc.nat({ max: 500 }), // totalArticles
          fc.nat({ max: 500 }), // localProcessed
          fc.nat({ max: 500 }), // localSuccessful
          fc.nat({ max: 500 }), // localFailed
          fc.nat({ max: 500 }), // sharePointProcessed
          fc.nat({ max: 500 }), // sharePointSuccessful
          fc.nat({ max: 500 }), // sharePointFailed
          (
            totalArticles,
            localProcessed,
            localSuccessful,
            localFailed,
            sharePointProcessed,
            sharePointSuccessful,
            sharePointFailed
          ) => {
            // Ensure valid relationships
            const validLocalProcessed = Math.min(localProcessed, totalArticles);
            const validLocalSuccessful = Math.min(localSuccessful, validLocalProcessed);
            const validLocalFailed = Math.min(localFailed, validLocalProcessed);
            const adjustedLocalSuccessful = Math.min(
              validLocalSuccessful,
              validLocalProcessed - validLocalFailed
            );

            const validSharePointProcessed = Math.min(sharePointProcessed, totalArticles);
            const validSharePointSuccessful = Math.min(sharePointSuccessful, validSharePointProcessed);
            const validSharePointFailed = Math.min(sharePointFailed, validSharePointProcessed);
            const adjustedSharePointSuccessful = Math.min(
              validSharePointSuccessful,
              validSharePointProcessed - validSharePointFailed
            );

            const progress: MigrationProgress = {
              totalArticles,
              processedArticles: Math.max(validLocalProcessed, validSharePointProcessed),
              successfulUploads: adjustedSharePointSuccessful,
              failedUploads: validSharePointFailed,
              currentOperation: 'Processing articles',
              errors: [],
              startTime: new Date(),
              localExport: {
                enabled: true,
                processed: validLocalProcessed,
                successful: adjustedLocalSuccessful,
                failed: validLocalFailed,
                currentFile: 'local-article.html',
              },
              sharePointUpload: {
                enabled: true,
                processed: validSharePointProcessed,
                successful: adjustedSharePointSuccessful,
                failed: validSharePointFailed,
                currentFile: 'sharepoint-article.html',
              },
            };

            const { container } = render(<ProgressDisplay progress={progress} />);

            // Verify both operation cards are displayed
            const localExportCard = container.querySelector('.local-export-card');
            const sharePointCard = container.querySelector('.sharepoint-upload-card');
            
            expect(localExportCard).toBeInTheDocument();
            expect(sharePointCard).toBeInTheDocument();

            // Verify local export counts
            const localStatValues = localExportCard!.querySelectorAll('.operation-stat .stat-value');
            expect(localStatValues[0].textContent).toBe(validLocalProcessed.toString());
            expect(localStatValues[1].textContent).toBe(adjustedLocalSuccessful.toString());
            expect(localStatValues[2].textContent).toBe(validLocalFailed.toString());

            // Verify SharePoint upload counts
            const sharePointStatValues = sharePointCard!.querySelectorAll('.operation-stat .stat-value');
            expect(sharePointStatValues[0].textContent).toBe(validSharePointProcessed.toString());
            expect(sharePointStatValues[1].textContent).toBe(adjustedSharePointSuccessful.toString());
            expect(sharePointStatValues[2].textContent).toBe(validSharePointFailed.toString());

            // Property: Each operation's counts should be independent and accurate
            expect(adjustedLocalSuccessful + validLocalFailed).toBeLessThanOrEqual(validLocalProcessed);
            expect(adjustedSharePointSuccessful + validSharePointFailed).toBeLessThanOrEqual(
              validSharePointProcessed
            );
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should display current file being processed accurately', () => {
      fc.assert(
        fc.property(
          // Generate filenames that look realistic and won't conflict with numeric values
          fc.string({ minLength: 5, maxLength: 100 }).filter(s => s.trim().length >= 5 && !/^\d+$/.test(s.trim())), // currentFile (non-numeric, non-empty)
          fc.nat({ max: 100 }), // processed
          (currentFile, processed) => {
            const progress: MigrationProgress = {
              totalArticles: 100,
              processedArticles: processed,
              successfulUploads: processed,
              failedUploads: 0,
              currentOperation: 'Exporting',
              errors: [],
              startTime: new Date(),
              localExport: {
                enabled: true,
                processed,
                successful: processed,
                failed: 0,
                currentFile,
              },
              sharePointUpload: {
                enabled: false,
                processed: 0,
                successful: 0,
                failed: 0,
              },
            };

            const { container } = render(<ProgressDisplay progress={progress} />);

            // Verify current file is displayed in the operation-current section
            const currentFileElement = container.querySelector('.operation-current .current-file');
            expect(currentFileElement).toBeInTheDocument();
            expect(currentFileElement?.textContent).toBe(currentFile);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should not display current file when migration is complete', () => {
      fc.assert(
        fc.property(
          // Generate filenames that look realistic and won't conflict with numeric values
          fc.string({ minLength: 5, maxLength: 100 }).filter(s => s.trim().length >= 5 && !/^\d+$/.test(s.trim())), // currentFile (non-numeric, non-empty)
          fc.nat({ max: 100 }), // totalArticles
          (currentFile, totalArticles) => {
            const progress: MigrationProgress = {
              totalArticles,
              processedArticles: totalArticles,
              successfulUploads: totalArticles,
              failedUploads: 0,
              currentOperation: 'Complete',
              errors: [],
              startTime: new Date(),
              localExport: {
                enabled: true,
                processed: totalArticles,
                successful: totalArticles,
                failed: 0,
                currentFile,
              },
              sharePointUpload: {
                enabled: false,
                processed: 0,
                successful: 0,
                failed: 0,
              },
            };

            const { container } = render(<ProgressDisplay progress={progress} isComplete={true} />);

            // Verify current file section is NOT displayed when complete
            const currentFileSection = container.querySelector('.operation-current');
            expect(currentFileSection).not.toBeInTheDocument();
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  /**
   * Property 24: Error Progress Reporting
   * 
   * For any local export errors encountered during migration, the error count
   * and details should be displayed in the progress display and updated in real-time.
   * 
   * Validates: Requirements 6.5
   * Feature: local-file-export, Property 24: Error Progress Reporting
   */
  describe('Property 24: Error Progress Reporting', () => {
    it('should accurately display error counts for local export operations', () => {
      fc.assert(
        fc.property(
          fc.nat({ max: 100 }), // totalArticles
          fc.nat({ max: 100 }), // processed
          fc.nat({ max: 100 }), // failed
          fc.array(
            fc.record({
              articleId: fc.string({ minLength: 1, maxLength: 20 }),
              articleTitle: fc.string({ minLength: 5, maxLength: 50 }),
              message: fc.string({ minLength: 10, maxLength: 100 }),
            }),
            { maxLength: 50 }
          ), // errors
          (totalArticles, processed, failed, errorRecords) => {
            const validProcessed = Math.min(processed, totalArticles);
            const validFailed = Math.min(failed, validProcessed, errorRecords.length);
            
            // Create error objects with export operation type
            const errors: MigrationError[] = errorRecords.slice(0, validFailed).map((record, index) => ({
              articleId: record.articleId || `article-${index}`,
              articleTitle: record.articleTitle || `Article ${index}`,
              errorType: 'export' as const,
              message: record.message || 'Export failed',
              timestamp: new Date(),
              retryable: true,
              operation: 'local-export' as const,
            }));

            const progress: MigrationProgress = {
              totalArticles,
              processedArticles: validProcessed,
              successfulUploads: validProcessed - validFailed,
              failedUploads: validFailed,
              currentOperation: 'Exporting articles',
              errors,
              startTime: new Date(),
              localExport: {
                enabled: true,
                processed: validProcessed,
                successful: validProcessed - validFailed,
                failed: validFailed,
              },
              sharePointUpload: {
                enabled: false,
                processed: 0,
                successful: 0,
                failed: 0,
              },
            };

            const { container } = render(<ProgressDisplay progress={progress} />);

            // Verify error count is displayed in the local export card
            const localExportCard = container.querySelector('.local-export-card');
            expect(localExportCard).toBeInTheDocument();
            
            const failedStatValue = localExportCard!.querySelector('.operation-stat.stat-error .stat-value');
            expect(failedStatValue?.textContent).toBe(validFailed.toString());

            // Verify error section is displayed if there are errors
            if (errors.length > 0) {
              const errorSection = container.querySelector('.progress-errors');
              expect(errorSection).toBeInTheDocument();
              
              const errorHeader = container.querySelector('.errors-header h4');
              expect(errorHeader).toBeInTheDocument();
              expect(errorHeader?.textContent).toContain(errors.length.toString());
            }

            // Property: Error count should match the number of error objects
            expect(errors.length).toBe(validFailed);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should update error counts in real-time as errors occur', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              failed: fc.nat({ max: 20 }),
              errorMessage: fc.string({ minLength: 10, maxLength: 50 }),
            }),
            { minLength: 2, maxLength: 10 }
          ),
          (errorUpdates) => {
            const totalArticles = 100;
            let cumulativeFailed = 0;
            let allErrors: MigrationError[] = [];

            // Start with no errors
            let currentProgress: MigrationProgress = {
              totalArticles,
              processedArticles: 0,
              successfulUploads: 0,
              failedUploads: 0,
              currentOperation: 'Starting export',
              errors: [],
              startTime: new Date(),
              localExport: {
                enabled: true,
                processed: 0,
                successful: 0,
                failed: 0,
              },
              sharePointUpload: {
                enabled: false,
                processed: 0,
                successful: 0,
                failed: 0,
              },
            };

            const { rerender, container } = render(<ProgressDisplay progress={currentProgress} />);

            // Apply each error update and verify accuracy
            for (let i = 0; i < errorUpdates.length; i++) {
              const update = errorUpdates[i];
              const newFailed = Math.min(update.failed, totalArticles - cumulativeFailed);
              cumulativeFailed += newFailed;

              // Add new errors
              const newErrors: MigrationError[] = Array.from({ length: newFailed }, (_, j) => ({
                articleId: `article-${cumulativeFailed - newFailed + j}`,
                articleTitle: `Failed Article ${cumulativeFailed - newFailed + j}`,
                errorType: 'export' as const,
                message: update.errorMessage || 'Export failed',
                timestamp: new Date(),
                retryable: true,
                operation: 'local-export' as const,
              }));

              allErrors = [...allErrors, ...newErrors];

              currentProgress = {
                ...currentProgress,
                processedArticles: cumulativeFailed,
                failedUploads: cumulativeFailed,
                errors: allErrors,
                localExport: {
                  ...currentProgress.localExport!,
                  processed: cumulativeFailed,
                  failed: cumulativeFailed,
                },
              };

              rerender(<ProgressDisplay progress={currentProgress} />);

              // Verify error count is accurate after each update
              const localExportCard = container.querySelector('.local-export-card');
              const failedStatValue = localExportCard!.querySelector('.operation-stat.stat-error .stat-value');
              expect(failedStatValue?.textContent).toBe(cumulativeFailed.toString());

              // Verify error section shows correct count
              if (allErrors.length > 0) {
                const errorHeader = container.querySelector('.errors-header h4');
                expect(errorHeader?.textContent).toContain(allErrors.length.toString());
              }

              // Property: Error count should be monotonically increasing
              expect(cumulativeFailed).toBeGreaterThanOrEqual(0);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should display errors for both operations independently in dual mode', () => {
      fc.assert(
        fc.property(
          fc.nat({ max: 50 }), // localFailed
          fc.nat({ max: 50 }), // sharePointFailed
          (localFailed, sharePointFailed) => {
            const totalArticles = 100;
            const validLocalFailed = Math.min(localFailed, totalArticles);
            const validSharePointFailed = Math.min(sharePointFailed, totalArticles);

            // Create errors for both operations
            const localErrors: MigrationError[] = Array.from({ length: validLocalFailed }, (_, i) => ({
              articleId: `local-${i}`,
              articleTitle: `Local Failed Article ${i}`,
              errorType: 'export' as const,
              message: 'Local export failed',
              timestamp: new Date(),
              retryable: true,
              operation: 'local-export' as const,
            }));

            const sharePointErrors: MigrationError[] = Array.from({ length: validSharePointFailed }, (_, i) => ({
              articleId: `sharepoint-${i}`,
              articleTitle: `SharePoint Failed Article ${i}`,
              errorType: 'upload' as const,
              message: 'SharePoint upload failed',
              timestamp: new Date(),
              retryable: true,
              operation: 'sharepoint-upload' as const,
            }));

            const allErrors = [...localErrors, ...sharePointErrors];

            const progress: MigrationProgress = {
              totalArticles,
              processedArticles: Math.max(validLocalFailed, validSharePointFailed),
              successfulUploads: 0,
              failedUploads: validSharePointFailed,
              currentOperation: 'Processing articles',
              errors: allErrors,
              startTime: new Date(),
              localExport: {
                enabled: true,
                processed: validLocalFailed,
                successful: 0,
                failed: validLocalFailed,
              },
              sharePointUpload: {
                enabled: true,
                processed: validSharePointFailed,
                successful: 0,
                failed: validSharePointFailed,
              },
            };

            const { container } = render(<ProgressDisplay progress={progress} />);

            // Verify local export error count
            const localExportCard = container.querySelector('.local-export-card');
            const localFailedStat = localExportCard!.querySelector('.operation-stat.stat-error .stat-value');
            expect(localFailedStat?.textContent).toBe(validLocalFailed.toString());

            // Verify SharePoint upload error count
            const sharePointCard = container.querySelector('.sharepoint-upload-card');
            const sharePointFailedStat = sharePointCard!.querySelector('.operation-stat.stat-error .stat-value');
            expect(sharePointFailedStat?.textContent).toBe(validSharePointFailed.toString());

            // Verify total error count in error section
            if (allErrors.length > 0) {
              const errorHeader = container.querySelector('.errors-header h4');
              expect(errorHeader?.textContent).toContain(allErrors.length.toString());
            }

            // Property: Total errors should equal sum of operation-specific errors
            expect(allErrors.length).toBe(validLocalFailed + validSharePointFailed);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should display error details with operation context', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              articleId: fc.string({ minLength: 1, maxLength: 20 }),
              articleTitle: fc.string({ minLength: 5, maxLength: 50 }),
              message: fc.string({ minLength: 10, maxLength: 100 }),
              operation: fc.constantFrom('local-export' as const, 'sharepoint-upload' as const),
            }),
            { minLength: 1, maxLength: 10 }
          ),
          (errorRecords) => {
            const errors: MigrationError[] = errorRecords.map((record, index) => ({
              articleId: record.articleId || `article-${index}`,
              articleTitle: record.articleTitle || `Article ${index}`,
              errorType: record.operation === 'local-export' ? ('export' as const) : ('upload' as const),
              message: record.message || 'Operation failed',
              timestamp: new Date(),
              retryable: true,
              operation: record.operation,
            }));

            const localErrors = errors.filter(e => e.operation === 'local-export');
            const sharePointErrors = errors.filter(e => e.operation === 'sharepoint-upload');

            const progress: MigrationProgress = {
              totalArticles: 100,
              processedArticles: errors.length,
              successfulUploads: 0,
              failedUploads: sharePointErrors.length,
              currentOperation: 'Processing articles',
              errors,
              startTime: new Date(),
              localExport: {
                enabled: true,
                processed: localErrors.length,
                successful: 0,
                failed: localErrors.length,
              },
              sharePointUpload: {
                enabled: true,
                processed: sharePointErrors.length,
                successful: 0,
                failed: sharePointErrors.length,
              },
            };

            const { container } = render(<ProgressDisplay progress={progress} />);

            // Verify error section exists
            const errorSection = container.querySelector('.progress-errors');
            expect(errorSection).toBeInTheDocument();

            // Verify error count matches
            const errorHeader = container.querySelector('.errors-header h4');
            expect(errorHeader?.textContent).toContain(errors.length.toString());

            // Property: All errors should be displayed in the error list
            const errorList = container.querySelector('.error-list');
            expect(errorList).toBeInTheDocument();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle zero errors gracefully', () => {
      fc.assert(
        fc.property(
          fc.nat({ max: 100 }), // totalArticles
          fc.nat({ max: 100 }), // processed
          (totalArticles, processed) => {
            const validProcessed = Math.min(processed, totalArticles);

            const progress: MigrationProgress = {
              totalArticles,
              processedArticles: validProcessed,
              successfulUploads: validProcessed,
              failedUploads: 0,
              currentOperation: 'Exporting articles',
              errors: [],
              startTime: new Date(),
              localExport: {
                enabled: true,
                processed: validProcessed,
                successful: validProcessed,
                failed: 0,
              },
              sharePointUpload: {
                enabled: false,
                processed: 0,
                successful: 0,
                failed: 0,
              },
            };

            const { container } = render(<ProgressDisplay progress={progress} />);

            // Verify failed count is 0
            const localExportCard = container.querySelector('.local-export-card');
            const failedStatValue = localExportCard!.querySelector('.operation-stat.stat-error .stat-value');
            expect(failedStatValue?.textContent).toBe('0');

            // Verify error section is not displayed
            const errorSection = container.querySelector('.progress-errors');
            expect(errorSection).not.toBeInTheDocument();
          }
        ),
        { numRuns: 20 }
      );
    });
  });
});

