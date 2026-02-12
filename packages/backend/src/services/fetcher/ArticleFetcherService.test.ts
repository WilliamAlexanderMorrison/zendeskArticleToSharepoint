/**
 * Unit tests for Article Fetcher Service
 * Tests Zendesk API integration, hierarchy building, and error handling
 */

import { ArticleFetcherService } from './ArticleFetcherService';
import { AuthenticationManager } from '../auth/AuthenticationManager';
import { ZendeskArticleResponse, MigrationError } from '../../types';
import axios from 'axios';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock AuthenticationManager
jest.mock('../auth/AuthenticationManager');

// Mock config to speed up tests
jest.mock('../../config', () => ({
  appConfig: {
    zendesk: {
      subdomain: 'test',
      email: 'test@test.com',
      apiToken: 'test-token',
      knowledgeBaseName: 'Quinn',
      rateLimitDelay: 0, // Set to 0 for faster tests
      maxRetries: 3,
    }
  }
}));

describe('ArticleFetcherService', () => {
  let service: ArticleFetcherService;
  let mockAuthManager: jest.Mocked<AuthenticationManager>;
  let mockAxiosInstance: any;

  beforeEach(() => {
    // Clear all mocks
    jest.clearAllMocks();

    // Create mock axios instance
    mockAxiosInstance = {
      get: jest.fn(),
      defaults: {
        headers: {}
      }
    };

    mockedAxios.create.mockReturnValue(mockAxiosInstance);

    // Create mock auth manager
    mockAuthManager = new AuthenticationManager() as jest.Mocked<AuthenticationManager>;
    mockAuthManager.isAuthenticated = jest.fn().mockReturnValue(true);
    mockAuthManager.authenticateZendesk = jest.fn().mockResolvedValue({ success: true });
    mockAuthManager.getAuthHeaders = jest.fn().mockResolvedValue({
      'Authorization': 'Basic dGVzdEB0ZXN0LmNvbS90b2tlbjp0ZXN0dG9rZW4=',
      'Content-Type': 'application/json'
    });

    // Create service instance
    service = new ArticleFetcherService(mockAuthManager);
  });

  describe('buildHierarchy', () => {
    it('should build correct hierarchy from API response', () => {
      const response: ZendeskArticleResponse = {
        categories: [
          { id: 1, name: 'Category 1', position: 1 },
          { id: 2, name: 'Category 2', position: 2 }
        ],
        sections: [
          { id: 10, name: 'Section 1', category_id: 1, position: 1 },
          { id: 11, name: 'Section 2', category_id: 1, position: 2 },
          { id: 12, name: 'Section 3', category_id: 2, position: 1 }
        ],
        articles: [
          {
            id: 100,
            title: 'Article 1',
            body: '<p>Content 1</p>',
            section_id: 10,
            created_at: '2024-01-01T00:00:00Z',
            updated_at: '2024-01-02T00:00:00Z',
            author_id: 1,
            html_url: 'https://test.zendesk.com/article/100',
            locale: 'en-us'
          },
          {
            id: 101,
            title: 'Article 2',
            body: '<p>Content 2</p>',
            section_id: 10,
            created_at: '2024-01-01T00:00:00Z',
            updated_at: '2024-01-02T00:00:00Z',
            author_id: 1,
            html_url: 'https://test.zendesk.com/article/101',
            locale: 'en-us'
          },
          {
            id: 102,
            title: 'Article 3',
            body: '<p>Content 3</p>',
            section_id: 12,
            created_at: '2024-01-01T00:00:00Z',
            updated_at: '2024-01-02T00:00:00Z',
            author_id: 1,
            html_url: 'https://test.zendesk.com/article/102',
            locale: 'en-us'
          }
        ]
      };

      const hierarchy = service.buildHierarchy(response);

      // Verify hierarchy structure
      expect(hierarchy.totalArticles).toBe(3);
      expect(hierarchy.categories).toHaveLength(2);
      expect(hierarchy.flatMap.size).toBe(8); // 2 categories + 3 sections + 3 articles

      // Verify category structure
      const category1 = hierarchy.categories[0];
      expect(category1.id).toBe('category-1');
      expect(category1.title).toBe('Category 1');
      expect(category1.type).toBe('category');
      expect(category1.children).toHaveLength(2);

      // Verify section structure
      const section1 = category1.children[0];
      expect(section1.id).toBe('section-10');
      expect(section1.title).toBe('Section 1');
      expect(section1.type).toBe('section');
      expect(section1.parentId).toBe('category-1');
      expect(section1.children).toHaveLength(2);

      // Verify article structure
      const article1 = section1.children[0];
      expect(article1.id).toBe('article-100');
      expect(article1.title).toBe('Article 1');
      expect(article1.type).toBe('article');
      expect(article1.parentId).toBe('section-10');
      expect(article1.content).toBe('<p>Content 1</p>');
    });

    it('should handle empty response', () => {
      const response: ZendeskArticleResponse = {
        categories: [],
        sections: [],
        articles: []
      };

      const hierarchy = service.buildHierarchy(response);

      expect(hierarchy.totalArticles).toBe(0);
      expect(hierarchy.categories).toHaveLength(0);
      expect(hierarchy.flatMap.size).toBe(0);
    });

    it('should sort categories and sections by position', () => {
      const response: ZendeskArticleResponse = {
        categories: [
          { id: 2, name: 'Category 2', position: 2 },
          { id: 1, name: 'Category 1', position: 1 },
          { id: 3, name: 'Category 3', position: 3 }
        ],
        sections: [
          { id: 12, name: 'Section 2', category_id: 1, position: 2 },
          { id: 11, name: 'Section 1', category_id: 1, position: 1 }
        ],
        articles: []
      };

      const hierarchy = service.buildHierarchy(response);

      // Verify categories are sorted
      expect(hierarchy.categories[0].title).toBe('Category 1');
      expect(hierarchy.categories[1].title).toBe('Category 2');
      expect(hierarchy.categories[2].title).toBe('Category 3');

      // Verify sections are sorted
      const category1 = hierarchy.categories[0];
      expect(category1.children[0].title).toBe('Section 1');
      expect(category1.children[1].title).toBe('Section 2');
    });

    it('should handle orphaned sections and articles gracefully', () => {
      const response: ZendeskArticleResponse = {
        categories: [
          { id: 1, name: 'Category 1', position: 1 }
        ],
        sections: [
          { id: 10, name: 'Section 1', category_id: 1, position: 1 },
          { id: 11, name: 'Orphaned Section', category_id: 999, position: 2 }
        ],
        articles: [
          {
            id: 100,
            title: 'Article 1',
            body: '<p>Content</p>',
            section_id: 10,
            created_at: '2024-01-01T00:00:00Z',
            updated_at: '2024-01-02T00:00:00Z',
            author_id: 1,
            html_url: 'https://test.zendesk.com/article/100',
            locale: 'en-us'
          },
          {
            id: 101,
            title: 'Orphaned Article',
            body: '<p>Content</p>',
            section_id: 999,
            created_at: '2024-01-01T00:00:00Z',
            updated_at: '2024-01-02T00:00:00Z',
            author_id: 1,
            html_url: 'https://test.zendesk.com/article/101',
            locale: 'en-us'
          }
        ]
      };

      const hierarchy = service.buildHierarchy(response);

      // Orphaned section should not be in hierarchy
      expect(hierarchy.flatMap.has('section-11')).toBe(false);
      
      // Orphaned article should not be counted
      expect(hierarchy.totalArticles).toBe(1);
      
      // Only valid article should be in flatMap
      expect(hierarchy.flatMap.has('article-100')).toBe(true);
      expect(hierarchy.flatMap.has('article-101')).toBe(false);
    });
  });

  describe('fetchAllArticles', () => {
    it('should fetch and build complete article hierarchy', async () => {
      // Mock API responses
      mockAxiosInstance.get.mockImplementation((url: string) => {
        if (url.includes('/categories.json')) {
          return Promise.resolve({
            status: 200,
            data: {
              categories: [
                { id: 1, name: 'Category 1', position: 1, locale: 'en-us', created_at: '2024-01-01', updated_at: '2024-01-01' }
              ],
              next_page: null
            }
          });
        } else if (url.includes('/sections.json')) {
          return Promise.resolve({
            status: 200,
            data: {
              sections: [
                { id: 10, name: 'Section 1', category_id: 1, position: 1, locale: 'en-us', created_at: '2024-01-01', updated_at: '2024-01-01' }
              ],
              next_page: null
            }
          });
        } else if (url.includes('/articles.json')) {
          return Promise.resolve({
            status: 200,
            data: {
              articles: [
                {
                  id: 100,
                  title: 'Article 1',
                  body: '<p>Content</p>',
                  section_id: 10,
                  created_at: '2024-01-01T00:00:00Z',
                  updated_at: '2024-01-02T00:00:00Z',
                  author_id: 1,
                  html_url: 'https://test.zendesk.com/article/100',
                  locale: 'en-us',
                  draft: false,
                  promoted: false
                }
              ],
              next_page: null
            }
          });
        }
        return Promise.reject(new Error('Unknown endpoint'));
      });

      const hierarchy = await service.fetchAllArticles('Quinn');

      expect(hierarchy.totalArticles).toBe(1);
      expect(hierarchy.categories).toHaveLength(1);
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(3);
    });

    it('should handle pagination for articles', async () => {
      let callCount = 0;
      
      mockAxiosInstance.get.mockImplementation((url: string) => {
        if (url.includes('/categories.json')) {
          return Promise.resolve({
            status: 200,
            data: { categories: [], next_page: null }
          });
        } else if (url.includes('/sections.json')) {
          return Promise.resolve({
            status: 200,
            data: { sections: [], next_page: null }
          });
        } else if (url.includes('/articles.json')) {
          callCount++;
          if (callCount === 1) {
            return Promise.resolve({
              status: 200,
              data: {
                articles: [{ id: 1, title: 'Article 1', body: '', section_id: 1, created_at: '2024-01-01', updated_at: '2024-01-01', author_id: 1, html_url: '', locale: 'en-us', draft: false, promoted: false }],
                next_page: 'https://test.zendesk.com/api/v2/help_center/articles.json?page=2'
              }
            });
          } else {
            return Promise.resolve({
              status: 200,
              data: {
                articles: [{ id: 2, title: 'Article 2', body: '', section_id: 1, created_at: '2024-01-01', updated_at: '2024-01-01', author_id: 1, html_url: '', locale: 'en-us', draft: false, promoted: false }],
                next_page: null
              }
            });
          }
        }
        return Promise.reject(new Error('Unknown endpoint'));
      });

      await service.fetchAllArticles('Quinn');

      // Should have called articles endpoint twice (pagination)
      const articleCalls = mockAxiosInstance.get.mock.calls.filter(
        (call: any) => call[0].includes('/articles.json')
      );
      expect(articleCalls).toHaveLength(2);
    });

    it('should authenticate if not already authenticated', async () => {
      mockAuthManager.isAuthenticated.mockReturnValue(false);
      
      mockAxiosInstance.get.mockResolvedValue({
        status: 200,
        data: { categories: [], sections: [], articles: [], next_page: null }
      });

      await service.fetchAllArticles('Quinn');

      expect(mockAuthManager.authenticateZendesk).toHaveBeenCalled();
    });

    it('should throw MigrationError on API failure', async () => {
      mockAxiosInstance.get.mockRejectedValue(new Error('Network error'));

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow(MigrationError);
      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow('Failed to fetch articles from Zendesk');
    });
  });

  describe('fetchArticleContent', () => {
    it('should fetch complete article content with metadata', async () => {
      mockAxiosInstance.get.mockImplementation((url: string) => {
        if (url.includes('/articles/100.json')) {
          return Promise.resolve({
            status: 200,
            data: {
              article: {
                id: 100,
                title: 'Test Article',
                body: '<p>Article content</p>',
                section_id: 10,
                created_at: '2024-01-01T00:00:00Z',
                updated_at: '2024-01-02T00:00:00Z',
                author_id: 1,
                html_url: 'https://test.zendesk.com/article/100',
                locale: 'en-us',
                draft: false,
                promoted: false
              }
            }
          });
        } else if (url.includes('/sections/10.json')) {
          return Promise.resolve({
            status: 200,
            data: {
              section: {
                id: 10,
                name: 'Test Section',
                category_id: 1,
                position: 1,
                locale: 'en-us',
                created_at: '2024-01-01',
                updated_at: '2024-01-01'
              }
            }
          });
        } else if (url.includes('/categories/1.json')) {
          return Promise.resolve({
            status: 200,
            data: {
              category: {
                id: 1,
                name: 'Test Category',
                position: 1,
                locale: 'en-us',
                created_at: '2024-01-01',
                updated_at: '2024-01-01'
              }
            }
          });
        }
        return Promise.reject(new Error('Unknown endpoint'));
      });

      const content = await service.fetchArticleContent('100');

      expect(content.id).toBe('100');
      expect(content.title).toBe('Test Article');
      expect(content.htmlContent).toBe('<p>Article content</p>');
      expect(content.metadata.category).toBe('Test Category');
      expect(content.metadata.section).toBe('Test Section');
      expect(content.metadata.sourceUrl).toBe('https://test.zendesk.com/article/100');
    });

    it('should throw MigrationError when article not found', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        status: 404,
        statusText: 'Not Found'
      });

      await expect(service.fetchArticleContent('999')).rejects.toThrow(MigrationError);
    });
  });

  describe('retry logic', () => {
    it('should retry on rate limiting (429)', async () => {
      let attemptCount = 0;
      
      mockAxiosInstance.get.mockImplementation(() => {
        attemptCount++;
        if (attemptCount < 3) {
          const error: any = new Error('Rate limited');
          error.isAxiosError = true;
          error.response = { status: 429 };
          return Promise.reject(error);
        }
        return Promise.resolve({
          status: 200,
          data: { categories: [], sections: [], articles: [], next_page: null }
        });
      });

      // Mock axios.isAxiosError
      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await service.fetchAllArticles('Quinn');

      // Should have retried and eventually succeeded
      // Note: fetchAllArticles calls 3 endpoints (categories, sections, articles)
      // so attemptCount will be 3 * number of attempts per endpoint
      expect(attemptCount).toBeGreaterThanOrEqual(3);
    });

    it('should retry on server errors (5xx)', async () => {
      let attemptCount = 0;
      
      mockAxiosInstance.get.mockImplementation(() => {
        attemptCount++;
        if (attemptCount < 2) {
          const error: any = new Error('Server error');
          error.isAxiosError = true;
          error.response = { status: 503 };
          return Promise.reject(error);
        }
        return Promise.resolve({
          status: 200,
          data: { categories: [], sections: [], articles: [], next_page: null }
        });
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await service.fetchAllArticles('Quinn');

      // Note: fetchAllArticles calls 3 endpoints, so attempts are multiplied
      expect(attemptCount).toBeGreaterThanOrEqual(2);
    });

    it('should not retry on client errors (4xx except 429)', async () => {
      mockAxiosInstance.get.mockImplementation(() => {
        const error: any = new Error('Bad request');
        error.isAxiosError = true;
        error.response = { status: 400 };
        return Promise.reject(error);
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow();
    });

    it('should stop retrying after max retries', async () => {
      let attemptCount = 0;
      
      mockAxiosInstance.get.mockImplementation(() => {
        attemptCount++;
        const error: any = new Error('Server error');
        error.isAxiosError = true;
        error.response = { status: 503 };
        return Promise.reject(error);
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow();

      // Should have tried initial + max retries per endpoint
      // fetchAllArticles calls 3 endpoints, so total attempts = 3 * maxRetries
      expect(attemptCount).toBeGreaterThan(3);
    });
  });

  describe('caching', () => {
    it('should cache API responses', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        status: 200,
        data: { categories: [], sections: [], articles: [], next_page: null }
      });

      // First call
      await service.fetchAllArticles('Quinn');
      const firstCallCount = mockAxiosInstance.get.mock.calls.length;

      // Second call should use cache
      await service.fetchAllArticles('Quinn');
      const secondCallCount = mockAxiosInstance.get.mock.calls.length;

      // Should not have made additional API calls
      expect(secondCallCount).toBe(firstCallCount);
    });

    it('should clear cache when requested', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        status: 200,
        data: { categories: [], sections: [], articles: [], next_page: null }
      });

      await service.fetchAllArticles('Quinn');
      const stats = service.getCacheStats();
      expect(stats.size).toBeGreaterThan(0);

      service.clearCache();
      const clearedStats = service.getCacheStats();
      expect(clearedStats.size).toBe(0);
    });
  });

  describe('error handling', () => {
    it('should handle network errors gracefully', async () => {
      const networkError: any = new Error('Network error');
      networkError.isAxiosError = true;
      networkError.code = 'ECONNREFUSED';
      
      mockAxiosInstance.get.mockRejectedValue(networkError);
      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow(MigrationError);
    });

    it('should handle timeout errors', async () => {
      const timeoutError: any = new Error('Timeout');
      timeoutError.isAxiosError = true;
      timeoutError.code = 'ETIMEDOUT';
      
      mockAxiosInstance.get.mockRejectedValue(timeoutError);
      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow(MigrationError);
    });

    it('should provide descriptive error messages', async () => {
      mockAxiosInstance.get.mockRejectedValue(new Error('Specific error message'));

      try {
        await service.fetchAllArticles('Quinn');
        fail('Should have thrown an error');
      } catch (error) {
        expect(error).toBeInstanceOf(MigrationError);
        expect((error as MigrationError).message).toContain('Failed to fetch articles from Zendesk');
        expect((error as MigrationError).message).toContain('Specific error message');
      }
    });
  });

  describe('API error handling - Network timeout scenarios', () => {
    it('should handle ETIMEDOUT error code', async () => {
      const timeoutError: any = new Error('Request timeout');
      timeoutError.isAxiosError = true;
      timeoutError.code = 'ETIMEDOUT';
      
      mockAxiosInstance.get.mockRejectedValue(timeoutError);
      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow(MigrationError);
      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow('Failed to fetch articles from Zendesk');
    });

    it('should handle ECONNABORTED error code', async () => {
      const abortedError: any = new Error('Connection aborted');
      abortedError.isAxiosError = true;
      abortedError.code = 'ECONNABORTED';
      
      mockAxiosInstance.get.mockRejectedValue(abortedError);
      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow(MigrationError);
    });

    it('should retry on timeout and eventually succeed', async () => {
      let attemptCount = 0;
      
      mockAxiosInstance.get.mockImplementation(() => {
        attemptCount++;
        if (attemptCount < 2) {
          const timeoutError: any = new Error('Timeout');
          timeoutError.isAxiosError = true;
          timeoutError.code = 'ETIMEDOUT';
          return Promise.reject(timeoutError);
        }
        return Promise.resolve({
          status: 200,
          data: { categories: [], sections: [], articles: [], next_page: null }
        });
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      const result = await service.fetchAllArticles('Quinn');
      
      expect(result).toBeDefined();
      expect(attemptCount).toBeGreaterThan(1);
    });

    it('should handle network errors without response', async () => {
      const networkError: any = new Error('Network Error');
      networkError.isAxiosError = true;
      networkError.response = undefined; // No response from server
      
      mockAxiosInstance.get.mockRejectedValue(networkError);
      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow(MigrationError);
    });

    it('should handle DNS resolution failures', async () => {
      const dnsError: any = new Error('getaddrinfo ENOTFOUND');
      dnsError.isAxiosError = true;
      dnsError.code = 'ENOTFOUND';
      dnsError.response = undefined;
      
      mockAxiosInstance.get.mockRejectedValue(dnsError);
      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow(MigrationError);
    });

    it('should handle connection refused errors', async () => {
      const connError: any = new Error('connect ECONNREFUSED');
      connError.isAxiosError = true;
      connError.code = 'ECONNREFUSED';
      connError.response = undefined;
      
      mockAxiosInstance.get.mockRejectedValue(connError);
      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow(MigrationError);
    });
  });

  describe('API error handling - Invalid API responses', () => {
    it('should handle malformed JSON response', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        status: 200,
        data: 'not valid json'
      });

      // This should fail when trying to access .categories property
      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow();
    });

    it('should handle missing required fields in response', async () => {
      mockAxiosInstance.get.mockImplementation((url: string) => {
        if (url.includes('/categories.json')) {
          return Promise.resolve({
            status: 200,
            data: { next_page: null } // Missing 'categories' field
          });
        }
        return Promise.resolve({
          status: 200,
          data: { sections: [], articles: [], next_page: null }
        });
      });

      const result = await service.fetchAllArticles('Quinn');
      
      // Should handle gracefully and return empty hierarchy
      expect(result.categories).toHaveLength(0);
    });

    it('should handle null response data', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        status: 200,
        data: null
      });

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow();
    });

    it('should handle unexpected response structure', async () => {
      mockAxiosInstance.get.mockImplementation((url: string) => {
        if (url.includes('/categories.json')) {
          return Promise.resolve({
            status: 200,
            data: {
              categories: [
                { id: 'not-a-number', name: 123, position: 'invalid' } // Wrong types
              ],
              next_page: null
            }
          });
        }
        return Promise.resolve({
          status: 200,
          data: { sections: [], articles: [], next_page: null }
        });
      });

      // Should handle type mismatches gracefully
      const result = await service.fetchAllArticles('Quinn');
      expect(result).toBeDefined();
    });

    it('should handle empty string responses', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        status: 200,
        data: ''
      });

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow();
    });

    it('should handle response with invalid status code', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        status: 201, // Unexpected success status
        data: { categories: [], sections: [], articles: [], next_page: null }
      });

      // Should still work as 201 is < 500
      const result = await service.fetchAllArticles('Quinn');
      expect(result).toBeDefined();
    });

    it('should handle article with missing required fields', async () => {
      mockAxiosInstance.get.mockImplementation((url: string) => {
        if (url.includes('/articles/100.json')) {
          return Promise.resolve({
            status: 200,
            data: {
              article: {
                id: 100,
                // Missing title, body, section_id, etc.
                created_at: '2024-01-01T00:00:00Z'
              }
            }
          });
        }
        return Promise.resolve({
          status: 200,
          data: {}
        });
      });

      await expect(service.fetchArticleContent('100')).rejects.toThrow();
    });

    it('should handle response with array instead of object', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        status: 200,
        data: [1, 2, 3] // Array instead of object
      });

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow();
    });
  });

  describe('API error handling - Rate limiting behavior', () => {
    it('should handle 429 rate limit with retry', async () => {
      let attemptCount = 0;
      
      mockAxiosInstance.get.mockImplementation(() => {
        attemptCount++;
        if (attemptCount === 1) {
          const rateLimitError: any = new Error('Too Many Requests');
          rateLimitError.isAxiosError = true;
          rateLimitError.response = { 
            status: 429,
            headers: {
              'retry-after': '1'
            }
          };
          return Promise.reject(rateLimitError);
        }
        return Promise.resolve({
          status: 200,
          data: { categories: [], sections: [], articles: [], next_page: null }
        });
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      const result = await service.fetchAllArticles('Quinn');
      
      expect(result).toBeDefined();
      expect(attemptCount).toBeGreaterThan(1);
    });

    it('should respect exponential backoff on rate limiting', async () => {
      let attemptCount = 0;
      
      mockAxiosInstance.get.mockImplementation(() => {
        attemptCount++;
        if (attemptCount <= 2) {
          const rateLimitError: any = new Error('Too Many Requests');
          rateLimitError.isAxiosError = true;
          rateLimitError.response = { status: 429 };
          return Promise.reject(rateLimitError);
        }
        return Promise.resolve({
          status: 200,
          data: { categories: [], sections: [], articles: [], next_page: null }
        });
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await service.fetchAllArticles('Quinn');
      
      // Verify that retries happened (more than 3 attempts due to retries)
      expect(attemptCount).toBeGreaterThan(3);
    }, 10000); // Increase timeout to 10 seconds to allow for actual delays

    it('should fail after max retries on persistent rate limiting', async () => {
      mockAxiosInstance.get.mockImplementation(() => {
        const rateLimitError: any = new Error('Too Many Requests');
        rateLimitError.isAxiosError = true;
        rateLimitError.response = { status: 429 };
        return Promise.reject(rateLimitError);
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow(MigrationError);
    });

    it('should handle rate limiting during pagination', async () => {
      let callCount = 0;
      
      mockAxiosInstance.get.mockImplementation((url: string) => {
        if (url.includes('/categories.json')) {
          return Promise.resolve({
            status: 200,
            data: { categories: [], next_page: null }
          });
        } else if (url.includes('/sections.json')) {
          return Promise.resolve({
            status: 200,
            data: { sections: [], next_page: null }
          });
        } else if (url.includes('/articles.json')) {
          callCount++;
          if (callCount === 1) {
            return Promise.resolve({
              status: 200,
              data: {
                articles: [{ id: 1, title: 'Article 1', body: '', section_id: 1, created_at: '2024-01-01', updated_at: '2024-01-01', author_id: 1, html_url: '', locale: 'en-us', draft: false, promoted: false }],
                next_page: 'https://test.zendesk.com/api/v2/help_center/articles.json?page=2'
              }
            });
          } else if (callCount === 2) {
            // Rate limit on second page
            const rateLimitError: any = new Error('Too Many Requests');
            rateLimitError.isAxiosError = true;
            rateLimitError.response = { status: 429 };
            return Promise.reject(rateLimitError);
          } else {
            return Promise.resolve({
              status: 200,
              data: {
                articles: [{ id: 2, title: 'Article 2', body: '', section_id: 1, created_at: '2024-01-01', updated_at: '2024-01-01', author_id: 1, html_url: '', locale: 'en-us', draft: false, promoted: false }],
                next_page: null
              }
            });
          }
        }
        return Promise.reject(new Error('Unknown endpoint'));
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      const result = await service.fetchAllArticles('Quinn');
      
      // Should successfully handle rate limit and complete pagination
      expect(result).toBeDefined();
      expect(callCount).toBeGreaterThanOrEqual(3);
    });

    it('should handle 503 service unavailable with retry', async () => {
      let attemptCount = 0;
      
      mockAxiosInstance.get.mockImplementation(() => {
        attemptCount++;
        if (attemptCount === 1) {
          const serviceError: any = new Error('Service Unavailable');
          serviceError.isAxiosError = true;
          serviceError.response = { status: 503 };
          return Promise.reject(serviceError);
        }
        return Promise.resolve({
          status: 200,
          data: { categories: [], sections: [], articles: [], next_page: null }
        });
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      const result = await service.fetchAllArticles('Quinn');
      
      expect(result).toBeDefined();
      expect(attemptCount).toBeGreaterThan(1);
    });

    it('should handle 502 bad gateway with retry', async () => {
      let attemptCount = 0;
      
      mockAxiosInstance.get.mockImplementation(() => {
        attemptCount++;
        if (attemptCount === 1) {
          const gatewayError: any = new Error('Bad Gateway');
          gatewayError.isAxiosError = true;
          gatewayError.response = { status: 502 };
          return Promise.reject(gatewayError);
        }
        return Promise.resolve({
          status: 200,
          data: { categories: [], sections: [], articles: [], next_page: null }
        });
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      const result = await service.fetchAllArticles('Quinn');
      
      expect(result).toBeDefined();
      expect(attemptCount).toBeGreaterThan(1);
    });

    it('should not retry on 401 unauthorized', async () => {
      let attemptCount = 0;
      
      mockAxiosInstance.get.mockImplementation(() => {
        attemptCount++;
        const authError: any = new Error('Unauthorized');
        authError.isAxiosError = true;
        authError.response = { status: 401 };
        return Promise.reject(authError);
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow();
      
      // Should only attempt once (no retries for 401)
      expect(attemptCount).toBe(3); // 3 endpoints called once each
    });

    it('should not retry on 403 forbidden', async () => {
      let attemptCount = 0;
      
      mockAxiosInstance.get.mockImplementation(() => {
        attemptCount++;
        const forbiddenError: any = new Error('Forbidden');
        forbiddenError.isAxiosError = true;
        forbiddenError.response = { status: 403 };
        return Promise.reject(forbiddenError);
      });

      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      await expect(service.fetchAllArticles('Quinn')).rejects.toThrow();
      
      // Should only attempt once (no retries for 403)
      expect(attemptCount).toBe(3); // 3 endpoints called once each
    });
  });
});
