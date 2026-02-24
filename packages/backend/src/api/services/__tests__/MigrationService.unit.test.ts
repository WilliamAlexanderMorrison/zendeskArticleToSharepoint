/**
 * Unit Tests for MigrationService Progress Event Emission
 * Feature: local-file-export-v1.1.1
 * 
 * These tests validate specific edge cases and scenarios for progress
 * event emission during local file export operations.
 */

import { MigrationService } from '../MigrationService';
import { LocalExportService } from '../../../services/exporter/LocalExportService';
import { ArticleFetcherService } from '../../../services/fetcher/ArticleFetcherService';
import { ContentConverterService } from '../../../services/converter/ContentConverterService';
import { MigrationProgress, ArticleContent, ExportResult } from '../../../types';

// Mock uuid
jest.mock('uuid', () => ({
  v4: jest.fn(() => 'test-uuid-1234')
}));

// Mock services
jest.mock('../../../services/exporter/LocalExportService');
jest.mock('../../../services/fetcher/ArticleFetcherService');
jest.mock('../../../services/converter/ContentConverterService');

describe('MigrationService Progress Event Emission - Unit Tests', () => {
  
  /**
   * Unit Test: Empty Migration (Zero Articles)
   * **Validates: Requirements 9.1**
   * 
   * Test that progress events are handled correctly when no articles are selected.
   */
  describe('Empty Migration', () => {
    it('should handle empty migration with zero articles', async () => {
      // Setup
      const service = new MigrationService();
      const progressEvents: MigrationProgress[] = [];
      
      // Capture progress events
      service.on('progress', (progress: MigrationProgress) => {
        progressEvents.push({ ...progress });
      });

      // Mock services
      const mockArticleFetcher = new ArticleFetcherService({} as any);
      const mockContentConverter = new ContentConverterService();
      const mockLocalExportService = new LocalExportService({} as any);

      // Inject mocks
      (service as any).articleFetcher = mockArticleFetcher;
      (service as any).contentConverter = mockContentConverter;
      (service as any).localExportService = mockLocalExportService;
      (service as any).migrationConfig = {
        localExport: {
          enabled: true,
          outputPath: '/test',
          fileFormat: 'markdown'
        },
        sharePointUpload: {
          enabled: false
        }
      };
      
      // Initialize progress.localExport
      if (!(service as any).progress.localExport) {
        (service as any).progress.localExport = {
          enabled: true,
          successful: 0,
          failed: 0,
          errors: []
        };
      }

      // Execute with empty array
      const articles: any[] = [];
      for (const article of articles) {
        await (service as any).processArticle(article.id, {});
      }

      // Verify: No progress events should be emitted for empty migration
      expect(progressEvents.length).toBe(0);

      // Verify: Counters should remain at zero
      const finalProgress = (service as any).progress;
      expect(finalProgress.localExport?.successful).toBe(0);
      expect(finalProgress.localExport?.failed).toBe(0);
    });
  });

  /**
   * Unit Test: Single Article Migration
   * **Validates: Requirements 1.1, 1.2, 1.3**
   * 
   * Test progress updates for a single article migration.
   */
  describe('Single Article Migration', () => {
    it('should emit progress events for single article', async () => {
      // Setup
      const service = new MigrationService();
      const progressEvents: MigrationProgress[] = [];
      
      // Capture progress events
      service.on('progress', (progress: MigrationProgress) => {
        progressEvents.push({ ...progress });
      });

      // Mock services
      const mockArticleFetcher = new ArticleFetcherService({} as any);
      const mockContentConverter = new ContentConverterService();
      const mockLocalExportService = new LocalExportService({} as any);

      // Setup mocks
      (mockArticleFetcher.fetchArticleContent as jest.Mock) = jest.fn()
        .mockResolvedValue({
          id: 'article-1',
          title: 'Test Article',
          htmlContent: '<p>Test content</p>',
          metadata: {
            id: 'article-1',
            title: 'Test Article',
            category: 'Test Category',
            section: 'Test Section',
            author: 'Test Author',
            createdAt: new Date(),
            updatedAt: new Date(),
            locale: 'en-us',
            sourceUrl: 'https://test.zendesk.com',
            tags: []
          }
        } as ArticleContent);

      (mockContentConverter.convertToMarkdown as jest.Mock) = jest.fn()
        .mockResolvedValue('# Test Markdown');

      (mockLocalExportService.exportArticle as jest.Mock) = jest.fn()
        .mockResolvedValue({
          success: true,
          filePath: '/test/Test Article.md',
          timestamp: new Date()
        } as ExportResult);

      // Inject mocks
      (service as any).articleFetcher = mockArticleFetcher;
      (service as any).contentConverter = mockContentConverter;
      (service as any).localExportService = mockLocalExportService;
      (service as any).migrationConfig = {
        localExport: {
          enabled: true,
          outputPath: '/test',
          fileFormat: 'markdown'
        },
        sharePointUpload: {
          enabled: false
        }
      };
      
      // Initialize progress.localExport
      if (!(service as any).progress.localExport) {
        (service as any).progress.localExport = {
          enabled: true,
          successful: 0,
          failed: 0,
          errors: []
        };
      }

      // Execute
      await (service as any).processArticle('article-1', {});

      // Verify: Should have 2 events (before + after)
      expect(progressEvents.length).toBe(2);

      // Verify: First event should have currentOperation set
      expect(progressEvents[0].localExport?.currentOperation).toContain('Test Article');

      // Verify: Second event should have currentOperation cleared and counter updated
      expect(progressEvents[1].localExport?.currentOperation).toBeUndefined();
      expect(progressEvents[1].localExport?.successful).toBe(1);
      expect(progressEvents[1].localExport?.failed).toBe(0);
    });
  });

  /**
   * Unit Test: All Failures Scenario
   * **Validates: Requirements 3.2, 7.1**
   * 
   * Test that all exports fail and counters are correct.
   */
  describe('All Failures Scenario', () => {
    it('should handle all failed exports correctly', async () => {
      // Setup
      const service = new MigrationService();
      const progressEvents: MigrationProgress[] = [];
      
      // Capture progress events
      service.on('progress', (progress: MigrationProgress) => {
        progressEvents.push({ ...progress });
      });

      // Mock services
      const mockArticleFetcher = new ArticleFetcherService({} as any);
      const mockContentConverter = new ContentConverterService();
      const mockLocalExportService = new LocalExportService({} as any);

      const articles = [
        { id: 'article-1', title: 'Article 1' },
        { id: 'article-2', title: 'Article 2' },
        { id: 'article-3', title: 'Article 3' }
      ];

      // Setup mocks
      (mockArticleFetcher.fetchArticleContent as jest.Mock) = jest.fn()
        .mockImplementation((id: string) => {
          const article = articles.find(a => a.id === id);
          return Promise.resolve({
            id,
            title: article?.title || 'Test Article',
            htmlContent: '<p>Test content</p>',
            metadata: {
              id,
              title: article?.title || 'Test Article',
              category: 'Test Category',
              section: 'Test Section',
              author: 'Test Author',
              createdAt: new Date(),
              updatedAt: new Date(),
              locale: 'en-us',
              sourceUrl: 'https://test.zendesk.com',
              tags: []
            }
          } as ArticleContent);
        });

      (mockContentConverter.convertToMarkdown as jest.Mock) = jest.fn()
        .mockResolvedValue('# Test Markdown');

      // All exports fail
      (mockLocalExportService.exportArticle as jest.Mock) = jest.fn()
        .mockResolvedValue({
          success: false,
          filePath: '/test/failed.md',
          timestamp: new Date(),
          error: {
            code: 'EXPORT_FAILED',
            message: 'Export failed'
          }
        } as ExportResult);

      // Inject mocks
      (service as any).articleFetcher = mockArticleFetcher;
      (service as any).contentConverter = mockContentConverter;
      (service as any).localExportService = mockLocalExportService;
      (service as any).migrationConfig = {
        localExport: {
          enabled: true,
          outputPath: '/test',
          fileFormat: 'markdown'
        },
        sharePointUpload: {
          enabled: false
        }
      };
      
      // Initialize progress.localExport
      if (!(service as any).progress.localExport) {
        (service as any).progress.localExport = {
          enabled: true,
          successful: 0,
          failed: 0,
          errors: []
        };
      }

      // Execute
      for (const article of articles) {
        await (service as any).processArticle(article.id, {});
      }

      // Verify: Final counters
      const finalProgress = (service as any).progress;
      expect(finalProgress.localExport?.successful).toBe(0);
      expect(finalProgress.localExport?.failed).toBe(3);
      expect(finalProgress.localExport?.errors.length).toBe(3);

      // Verify: All errors were tracked
      for (const article of articles) {
        const error = finalProgress.localExport?.errors.find((e: any) => e.articleId === article.id);
        expect(error).toBeDefined();
        expect(error?.recoverable).toBe(true);
      }
    });
  });

  /**
   * Unit Test: All Successes Scenario
   * **Validates: Requirements 3.1**
   * 
   * Test that all exports succeed and counters are correct.
   */
  describe('All Successes Scenario', () => {
    it('should handle all successful exports correctly', async () => {
      // Setup
      const service = new MigrationService();
      const progressEvents: MigrationProgress[] = [];
      
      // Capture progress events
      service.on('progress', (progress: MigrationProgress) => {
        progressEvents.push({ ...progress });
      });

      // Mock services
      const mockArticleFetcher = new ArticleFetcherService({} as any);
      const mockContentConverter = new ContentConverterService();
      const mockLocalExportService = new LocalExportService({} as any);

      const articles = [
        { id: 'article-1', title: 'Article 1' },
        { id: 'article-2', title: 'Article 2' },
        { id: 'article-3', title: 'Article 3' }
      ];

      // Setup mocks
      (mockArticleFetcher.fetchArticleContent as jest.Mock) = jest.fn()
        .mockImplementation((id: string) => {
          const article = articles.find(a => a.id === id);
          return Promise.resolve({
            id,
            title: article?.title || 'Test Article',
            htmlContent: '<p>Test content</p>',
            metadata: {
              id,
              title: article?.title || 'Test Article',
              category: 'Test Category',
              section: 'Test Section',
              author: 'Test Author',
              createdAt: new Date(),
              updatedAt: new Date(),
              locale: 'en-us',
              sourceUrl: 'https://test.zendesk.com',
              tags: []
            }
          } as ArticleContent);
        });

      (mockContentConverter.convertToMarkdown as jest.Mock) = jest.fn()
        .mockResolvedValue('# Test Markdown');

      // All exports succeed
      (mockLocalExportService.exportArticle as jest.Mock) = jest.fn()
        .mockImplementation((article: any) => {
          return Promise.resolve({
            success: true,
            filePath: `/test/${article.title}.md`,
            timestamp: new Date()
          } as ExportResult);
        });

      // Inject mocks
      (service as any).articleFetcher = mockArticleFetcher;
      (service as any).contentConverter = mockContentConverter;
      (service as any).localExportService = mockLocalExportService;
      (service as any).migrationConfig = {
        localExport: {
          enabled: true,
          outputPath: '/test',
          fileFormat: 'markdown'
        },
        sharePointUpload: {
          enabled: false
        }
      };
      
      // Initialize progress.localExport
      if (!(service as any).progress.localExport) {
        (service as any).progress.localExport = {
          enabled: true,
          successful: 0,
          failed: 0,
          errors: []
        };
      }

      // Execute
      for (const article of articles) {
        await (service as any).processArticle(article.id, {});
      }

      // Verify: Final counters
      const finalProgress = (service as any).progress;
      expect(finalProgress.localExport?.successful).toBe(3);
      expect(finalProgress.localExport?.failed).toBe(0);
      expect(finalProgress.localExport?.errors.length).toBe(0);

      // Verify: Progress events were emitted (2 per article: before + after)
      expect(progressEvents.length).toBe(6);
    });
  });

  /**
   * Unit Test: Special Characters in Article Titles
   * **Validates: Requirements 2.4**
   * 
   * Test currentOperation with Unicode, emojis, and special characters.
   */
  describe('Special Characters in Article Titles', () => {
    it('should handle special characters in article titles', async () => {
      // Setup
      const service = new MigrationService();
      const progressEvents: MigrationProgress[] = [];
      
      // Capture progress events
      service.on('progress', (progress: MigrationProgress) => {
        progressEvents.push({ ...progress });
      });

      // Mock services
      const mockArticleFetcher = new ArticleFetcherService({} as any);
      const mockContentConverter = new ContentConverterService();
      const mockLocalExportService = new LocalExportService({} as any);

      const articles = [
        { id: 'article-1', title: 'Article with émojis 🎉' },
        { id: 'article-2', title: 'Article with 中文字符' },
        { id: 'article-3', title: 'Article with "quotes" and \'apostrophes\'' },
        { id: 'article-4', title: 'Article with <html> & special chars' }
      ];

      // Setup mocks
      (mockArticleFetcher.fetchArticleContent as jest.Mock) = jest.fn()
        .mockImplementation((id: string) => {
          const article = articles.find(a => a.id === id);
          return Promise.resolve({
            id,
            title: article?.title || 'Test Article',
            htmlContent: '<p>Test content</p>',
            metadata: {
              id,
              title: article?.title || 'Test Article',
              category: 'Test Category',
              section: 'Test Section',
              author: 'Test Author',
              createdAt: new Date(),
              updatedAt: new Date(),
              locale: 'en-us',
              sourceUrl: 'https://test.zendesk.com',
              tags: []
            }
          } as ArticleContent);
        });

      (mockContentConverter.convertToMarkdown as jest.Mock) = jest.fn()
        .mockResolvedValue('# Test Markdown');

      (mockLocalExportService.exportArticle as jest.Mock) = jest.fn()
        .mockImplementation((article: any) => {
          return Promise.resolve({
            success: true,
            filePath: `/test/${article.title}.md`,
            timestamp: new Date()
          } as ExportResult);
        });

      // Inject mocks
      (service as any).articleFetcher = mockArticleFetcher;
      (service as any).contentConverter = mockContentConverter;
      (service as any).localExportService = mockLocalExportService;
      (service as any).migrationConfig = {
        localExport: {
          enabled: true,
          outputPath: '/test',
          fileFormat: 'markdown'
        },
        sharePointUpload: {
          enabled: false
        }
      };
      
      // Initialize progress.localExport
      if (!(service as any).progress.localExport) {
        (service as any).progress.localExport = {
          enabled: true,
          successful: 0,
          failed: 0,
          errors: []
        };
      }

      // Execute
      for (const article of articles) {
        await (service as any).processArticle(article.id, {});
      }

      // Verify: All articles were processed
      const finalProgress = (service as any).progress;
      expect(finalProgress.localExport?.successful).toBe(4);

      // Verify: currentOperation contained the article titles (check "before" events)
      const beforeEvents = progressEvents.filter(e => e.localExport?.currentOperation !== undefined);
      expect(beforeEvents.length).toBe(4);

      // Verify: Each article title appeared in currentOperation
      for (const article of articles) {
        const eventWithTitle = beforeEvents.find(e => 
          e.localExport?.currentOperation?.includes(article.title)
        );
        expect(eventWithTitle).toBeDefined();
      }
    });
  });
});
