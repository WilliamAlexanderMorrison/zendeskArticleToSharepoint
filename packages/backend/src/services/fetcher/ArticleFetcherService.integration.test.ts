/**
 * Integration tests for Article Fetcher Service
 * Tests integration with AuthenticationManager and real-world scenarios
 */

import { ArticleFetcherService } from './ArticleFetcherService';
import { AuthenticationManager } from '../auth/AuthenticationManager';
import { ZendeskArticleResponse } from '../../types';

describe('ArticleFetcherService Integration', () => {
  let service: ArticleFetcherService;
  let authManager: AuthenticationManager;

  beforeEach(() => {
    authManager = new AuthenticationManager();
    service = new ArticleFetcherService(authManager);
  });

  describe('buildHierarchy integration', () => {
    it('should build a realistic knowledge base hierarchy', () => {
      // Simulate a realistic Zendesk knowledge base structure
      const response: ZendeskArticleResponse = {
        categories: [
          { id: 1, name: 'Getting Started', position: 1 },
          { id: 2, name: 'Advanced Topics', position: 2 },
          { id: 3, name: 'Troubleshooting', position: 3 }
        ],
        sections: [
          { id: 10, name: 'Installation', category_id: 1, position: 1 },
          { id: 11, name: 'Quick Start Guide', category_id: 1, position: 2 },
          { id: 20, name: 'API Reference', category_id: 2, position: 1 },
          { id: 21, name: 'Best Practices', category_id: 2, position: 2 },
          { id: 30, name: 'Common Issues', category_id: 3, position: 1 },
          { id: 31, name: 'Error Messages', category_id: 3, position: 2 }
        ],
        articles: [
          // Getting Started > Installation
          {
            id: 100,
            title: 'System Requirements',
            body: '<h1>System Requirements</h1><p>Before installing...</p>',
            section_id: 10,
            created_at: '2024-01-01T00:00:00Z',
            updated_at: '2024-01-15T00:00:00Z',
            author_id: 1,
            html_url: 'https://test.zendesk.com/hc/en-us/articles/100',
            locale: 'en-us'
          },
          {
            id: 101,
            title: 'Installation Steps',
            body: '<h1>Installation</h1><ol><li>Download</li><li>Install</li></ol>',
            section_id: 10,
            created_at: '2024-01-02T00:00:00Z',
            updated_at: '2024-01-16T00:00:00Z',
            author_id: 1,
            html_url: 'https://test.zendesk.com/hc/en-us/articles/101',
            locale: 'en-us'
          },
          // Getting Started > Quick Start Guide
          {
            id: 102,
            title: 'Your First Project',
            body: '<h1>First Project</h1><p>Let\'s create your first project...</p>',
            section_id: 11,
            created_at: '2024-01-03T00:00:00Z',
            updated_at: '2024-01-17T00:00:00Z',
            author_id: 2,
            html_url: 'https://test.zendesk.com/hc/en-us/articles/102',
            locale: 'en-us'
          },
          // Advanced Topics > API Reference
          {
            id: 200,
            title: 'Authentication API',
            body: '<h1>Authentication</h1><p>API authentication methods...</p>',
            section_id: 20,
            created_at: '2024-01-04T00:00:00Z',
            updated_at: '2024-01-18T00:00:00Z',
            author_id: 3,
            html_url: 'https://test.zendesk.com/hc/en-us/articles/200',
            locale: 'en-us'
          },
          {
            id: 201,
            title: 'Data API',
            body: '<h1>Data API</h1><p>Working with data endpoints...</p>',
            section_id: 20,
            created_at: '2024-01-05T00:00:00Z',
            updated_at: '2024-01-19T00:00:00Z',
            author_id: 3,
            html_url: 'https://test.zendesk.com/hc/en-us/articles/201',
            locale: 'en-us'
          },
          // Advanced Topics > Best Practices
          {
            id: 202,
            title: 'Performance Optimization',
            body: '<h1>Performance</h1><p>Tips for optimizing performance...</p>',
            section_id: 21,
            created_at: '2024-01-06T00:00:00Z',
            updated_at: '2024-01-20T00:00:00Z',
            author_id: 2,
            html_url: 'https://test.zendesk.com/hc/en-us/articles/202',
            locale: 'en-us'
          },
          // Troubleshooting > Common Issues
          {
            id: 300,
            title: 'Connection Problems',
            body: '<h1>Connection Issues</h1><p>If you can\'t connect...</p>',
            section_id: 30,
            created_at: '2024-01-07T00:00:00Z',
            updated_at: '2024-01-21T00:00:00Z',
            author_id: 4,
            html_url: 'https://test.zendesk.com/hc/en-us/articles/300',
            locale: 'en-us'
          },
          {
            id: 301,
            title: 'Installation Failures',
            body: '<h1>Installation Issues</h1><p>Common installation problems...</p>',
            section_id: 30,
            created_at: '2024-01-08T00:00:00Z',
            updated_at: '2024-01-22T00:00:00Z',
            author_id: 4,
            html_url: 'https://test.zendesk.com/hc/en-us/articles/301',
            locale: 'en-us'
          },
          // Troubleshooting > Error Messages
          {
            id: 302,
            title: 'Error Code Reference',
            body: '<h1>Error Codes</h1><table><tr><td>E001</td><td>Description</td></tr></table>',
            section_id: 31,
            created_at: '2024-01-09T00:00:00Z',
            updated_at: '2024-01-23T00:00:00Z',
            author_id: 4,
            html_url: 'https://test.zendesk.com/hc/en-us/articles/302',
            locale: 'en-us'
          }
        ]
      };

      const hierarchy = service.buildHierarchy(response);

      // Verify overall structure
      expect(hierarchy.totalArticles).toBe(9);
      expect(hierarchy.categories).toHaveLength(3);
      expect(hierarchy.knowledgeBaseName).toBe('Quinn');

      // Verify Getting Started category
      const gettingStarted = hierarchy.categories[0];
      expect(gettingStarted.title).toBe('Getting Started');
      expect(gettingStarted.children).toHaveLength(2);
      
      const installation = gettingStarted.children[0];
      expect(installation.title).toBe('Installation');
      expect(installation.children).toHaveLength(2);
      expect(installation.children[0].title).toBe('System Requirements');
      expect(installation.children[1].title).toBe('Installation Steps');

      // Verify Advanced Topics category
      const advancedTopics = hierarchy.categories[1];
      expect(advancedTopics.title).toBe('Advanced Topics');
      expect(advancedTopics.children).toHaveLength(2);
      
      const apiReference = advancedTopics.children[0];
      expect(apiReference.title).toBe('API Reference');
      expect(apiReference.children).toHaveLength(2);

      // Verify Troubleshooting category
      const troubleshooting = hierarchy.categories[2];
      expect(troubleshooting.title).toBe('Troubleshooting');
      expect(troubleshooting.children).toHaveLength(2);

      // Verify flatMap contains all nodes
      expect(hierarchy.flatMap.size).toBe(18); // 3 categories + 6 sections + 9 articles

      // Verify we can look up any node by ID
      const article100 = hierarchy.flatMap.get('article-100');
      expect(article100).toBeDefined();
      expect(article100?.title).toBe('System Requirements');
      expect(article100?.parentId).toBe('section-10');

      // Verify metadata is preserved
      expect(article100?.metadata.locale).toBe('en-us');
      expect(article100?.metadata.url).toBe('https://test.zendesk.com/hc/en-us/articles/100');
      expect(article100?.content).toContain('System Requirements');
    });

    it('should handle large knowledge bases efficiently', () => {
      // Generate a large knowledge base structure
      const categories = Array.from({ length: 10 }, (_, i) => ({
        id: i + 1,
        name: `Category ${i + 1}`,
        position: i + 1
      }));

      const sections = categories.flatMap(cat =>
        Array.from({ length: 5 }, (_, i) => ({
          id: cat.id * 100 + i,
          name: `Section ${cat.id}-${i + 1}`,
          category_id: cat.id,
          position: i + 1
        }))
      );

      const articles = sections.flatMap(sec =>
        Array.from({ length: 10 }, (_, i) => ({
          id: sec.id * 100 + i,
          title: `Article ${sec.id}-${i + 1}`,
          body: `<p>Content for article ${sec.id}-${i + 1}</p>`,
          section_id: sec.id,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-02T00:00:00Z',
          author_id: 1,
          html_url: `https://test.zendesk.com/article/${sec.id * 100 + i}`,
          locale: 'en-us'
        }))
      );

      const response: ZendeskArticleResponse = {
        categories,
        sections,
        articles
      };

      const startTime = Date.now();
      const hierarchy = service.buildHierarchy(response);
      const endTime = Date.now();

      // Verify structure
      expect(hierarchy.totalArticles).toBe(500); // 10 categories * 5 sections * 10 articles
      expect(hierarchy.categories).toHaveLength(10);
      expect(hierarchy.flatMap.size).toBe(560); // 10 + 50 + 500

      // Verify performance (should complete in reasonable time)
      const executionTime = endTime - startTime;
      expect(executionTime).toBeLessThan(1000); // Should complete in less than 1 second

      // Verify random access is efficient
      const lookupStartTime = Date.now();
      for (let i = 0; i < 100; i++) {
        const randomArticleId = `article-${Math.floor(Math.random() * 50000)}`;
        hierarchy.flatMap.get(randomArticleId);
      }
      const lookupEndTime = Date.now();
      const lookupTime = lookupEndTime - lookupStartTime;
      expect(lookupTime).toBeLessThan(100); // 100 lookups should be very fast
    });

    it('should preserve article content and metadata correctly', () => {
      const response: ZendeskArticleResponse = {
        categories: [{ id: 1, name: 'Test Category', position: 1 }],
        sections: [{ id: 10, name: 'Test Section', category_id: 1, position: 1 }],
        articles: [
          {
            id: 100,
            title: 'Test Article with Special Characters: <>&"\'',
            body: '<h1>Header</h1><p>Paragraph with <strong>bold</strong> and <em>italic</em></p><ul><li>Item 1</li><li>Item 2</li></ul>',
            section_id: 10,
            created_at: '2024-01-01T12:30:45Z',
            updated_at: '2024-02-15T18:45:30Z',
            author_id: 12345,
            html_url: 'https://test.zendesk.com/hc/en-us/articles/100-test-article',
            locale: 'en-us'
          }
        ]
      };

      const hierarchy = service.buildHierarchy(response);
      const article = hierarchy.flatMap.get('article-100');

      expect(article).toBeDefined();
      expect(article?.title).toBe('Test Article with Special Characters: <>&"\'');
      expect(article?.content).toContain('<h1>Header</h1>');
      expect(article?.content).toContain('<strong>bold</strong>');
      expect(article?.content).toContain('<em>italic</em>');
      expect(article?.content).toContain('<ul><li>Item 1</li><li>Item 2</li></ul>');
      
      expect(article?.metadata.createdAt).toEqual(new Date('2024-01-01T12:30:45Z'));
      expect(article?.metadata.updatedAt).toEqual(new Date('2024-02-15T18:45:30Z'));
      expect(article?.metadata.author).toBe('12345');
      expect(article?.metadata.locale).toBe('en-us');
      expect(article?.metadata.url).toBe('https://test.zendesk.com/hc/en-us/articles/100-test-article');
    });
  });

  describe('cache management', () => {
    it('should provide useful cache statistics', () => {
      const stats = service.getCacheStats();
      expect(stats).toHaveProperty('size');
      expect(stats).toHaveProperty('keys');
      expect(Array.isArray(stats.keys)).toBe(true);
    });

    it('should clear cache completely', () => {
      service.clearCache();
      const stats = service.getCacheStats();
      expect(stats.size).toBe(0);
      expect(stats.keys).toHaveLength(0);
    });
  });
});
