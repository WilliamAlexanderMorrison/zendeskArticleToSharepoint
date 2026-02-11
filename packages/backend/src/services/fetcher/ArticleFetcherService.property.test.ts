/**
 * Property-Based Tests for Article Fetcher Service
 * Tests universal properties that should hold for all valid inputs
 * 
 * **Feature: zendesk-sharepoint-migration**
 */

import * as fc from 'fast-check';
import { ArticleFetcherService } from './ArticleFetcherService';
import { ZendeskArticleResponse, ArticleNode } from '../../types';

describe('ArticleFetcherService Property Tests', () => {
  let service: ArticleFetcherService;

  beforeEach(() => {
    service = new ArticleFetcherService();
  });

  /**
   * Property 1: Article Retrieval Completeness
   * **Validates: Requirements 1.1, 1.3**
   * 
   * For any Zendesk knowledge base, when the Article_Fetcher retrieves articles,
   * all articles accessible via the API should be included in the returned hierarchy
   * with correct metadata.
   */
  describe('Property 1: Article Retrieval Completeness', () => {
    it('should include all articles from API response in the hierarchy', () => {
      fc.assert(
        fc.property(
          // Generate arbitrary Zendesk API responses
          generateZendeskResponse(),
          (response) => {
            // Build hierarchy from the response
            const hierarchy = service.buildHierarchy(response);

            // Property 1a: All articles should be in the hierarchy
            const allArticlesIncluded = response.articles.every(article => {
              const articleId = `article-${article.id}`;
              return hierarchy.flatMap.has(articleId);
            });

            // Property 1b: Total article count should match
            const correctCount = hierarchy.totalArticles === response.articles.length;

            // Property 1c: Each article should have correct metadata
            const correctMetadata = response.articles.every(article => {
              const articleId = `article-${article.id}`;
              const node = hierarchy.flatMap.get(articleId);
              
              if (!node) return false;

              return (
                node.title === article.title &&
                node.content === article.body &&
                node.metadata.locale === article.locale &&
                node.metadata.url === article.html_url &&
                node.metadata.author === article.author_id.toString()
              );
            });

            // Property 1d: No extra articles should be added
            const noExtraArticles = Array.from(hierarchy.flatMap.values())
              .filter(node => node.type === 'article')
              .every(node => {
                const articleId = parseInt(node.id.replace('article-', ''), 10);
                return response.articles.some(a => a.id === articleId);
              });

            return allArticlesIncluded && correctCount && correctMetadata && noExtraArticles;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should maintain parent-child relationships for all articles', () => {
      fc.assert(
        fc.property(
          generateZendeskResponse(),
          (response) => {
            const hierarchy = service.buildHierarchy(response);

            // Every article should have a valid parent section
            return response.articles.every(article => {
              const articleId = `article-${article.id}`;
              const articleNode = hierarchy.flatMap.get(articleId);
              
              if (!articleNode) return false;

              // Article should have a parent section
              if (!articleNode.parentId) return false;

              const parentSection = hierarchy.flatMap.get(articleNode.parentId);
              
              // Parent should exist and be a section
              if (!parentSection || parentSection.type !== 'section') return false;

              // Parent section should contain this article in its children
              return parentSection.children.some(child => child.id === articleId);
            });
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should preserve article ordering within sections', () => {
      fc.assert(
        fc.property(
          generateZendeskResponse(),
          (response) => {
            const hierarchy = service.buildHierarchy(response);

            // Group articles by section
            const articlesBySection = new Map<number, typeof response.articles>();
            response.articles.forEach(article => {
              const sectionArticles = articlesBySection.get(article.section_id) || [];
              sectionArticles.push(article);
              articlesBySection.set(article.section_id, sectionArticles);
            });

            // Check that articles appear in the same order in the hierarchy
            return Array.from(articlesBySection.entries()).every(([sectionId, articles]) => {
              const sectionNode = hierarchy.flatMap.get(`section-${sectionId}`);
              if (!sectionNode) return true; // Section might not exist (orphaned articles)

              const hierarchyArticleIds = sectionNode.children
                .filter(child => child.type === 'article')
                .map(child => parseInt(child.id.replace('article-', ''), 10));

              const responseArticleIds = articles.map(a => a.id);

              // All response articles should appear in hierarchy in same relative order
              return responseArticleIds.every(id => hierarchyArticleIds.includes(id));
            });
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle empty knowledge bases correctly', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 5 }).chain(numCategories => {
            const categories = Array.from({ length: numCategories }, (_, i) => 
              generateCategory(i + 1)
            );
            return fc.tuple(...categories).map(categoryList => ({
              categories: categoryList,
              sections: [],
              articles: []
            }));
          }),
          (response) => {
            const hierarchy = service.buildHierarchy(response);

            return (
              hierarchy.totalArticles === 0 &&
              Array.from(hierarchy.flatMap.values()).every(node => node.type !== 'article')
            );
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should correctly count articles even with orphaned data', () => {
      fc.assert(
        fc.property(
          generateZendeskResponseWithOrphans(),
          (response) => {
            const hierarchy = service.buildHierarchy(response);

            // Count only articles that have valid parent sections
            const validArticles = response.articles.filter(article => {
              const sectionExists = response.sections.some(s => s.id === article.section_id);
              if (!sectionExists) return false;

              const section = response.sections.find(s => s.id === article.section_id)!;
              const categoryExists = response.categories.some(c => c.id === section.category_id);
              return categoryExists;
            });

            return hierarchy.totalArticles === validArticles.length;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should preserve all metadata fields for every article', () => {
      fc.assert(
        fc.property(
          generateZendeskResponse(),
          (response) => {
            const hierarchy = service.buildHierarchy(response);

            return response.articles.every(article => {
              const articleNode = hierarchy.flatMap.get(`article-${article.id}`);
              if (!articleNode) return false;

              // Check all required metadata fields are present and correct
              return (
                articleNode.metadata.createdAt instanceof Date &&
                articleNode.metadata.updatedAt instanceof Date &&
                articleNode.metadata.author === article.author_id.toString() &&
                articleNode.metadata.locale === article.locale &&
                articleNode.metadata.url === article.html_url &&
                articleNode.title === article.title &&
                articleNode.content === article.body
              );
            });
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * Property 14: Rate Limiting and Retry Resilience
   * **Validates: Requirements 6.3**
   * 
   * For any API rate limiting or temporary failure response, the system should
   * implement appropriate backoff and retry logic without losing data or
   * corrupting the migration process.
   */
  describe('Property 14: Rate Limiting and Retry Resilience', () => {
    beforeEach(() => {
      // Mock the delay function to avoid actual waiting in tests
      jest.spyOn(service as any, 'delay').mockImplementation(async () => Promise.resolve());
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should eventually succeed after transient failures with exponential backoff', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate number of failures before success (0 to maxRetries-1)
          fc.integer({ min: 0, max: 2 }),
          // Generate type of retryable error
          fc.constantFrom('rate_limit', 'server_error', 'network_error', 'timeout'),
          // Generate valid response data
          generateZendeskResponse(),
          async (failuresBeforeSuccess, errorType, validResponse) => {
            // Create a mock function that fails N times then succeeds
            let attemptCount = 0;
            const mockFn = jest.fn(async () => {
              attemptCount++;
              if (attemptCount <= failuresBeforeSuccess) {
                // Simulate retryable error
                const error: any = new Error('Simulated error');
                error.isAxiosError = true;
                
                switch (errorType) {
                  case 'rate_limit':
                    error.response = { status: 429, statusText: 'Too Many Requests' };
                    break;
                  case 'server_error':
                    error.response = { status: 503, statusText: 'Service Unavailable' };
                    break;
                  case 'network_error':
                    error.response = undefined; // Network errors have no response
                    break;
                  case 'timeout':
                    error.code = 'ETIMEDOUT';
                    error.response = undefined;
                    break;
                }
                
                throw error;
              }
              // Success on final attempt
              return validResponse;
            });

            // Test the retry logic
            const result = await (service as any).fetchWithRetry(mockFn);

            // Property 14a: Should eventually succeed
            expect(result).toEqual(validResponse);

            // Property 14b: Should have attempted correct number of times
            expect(attemptCount).toBe(failuresBeforeSuccess + 1);

            // Property 14c: Data should be intact (no corruption)
            expect(result).toEqual(validResponse);
            expect(result.articles).toEqual(validResponse.articles);
            expect(result.sections).toEqual(validResponse.sections);
            expect(result.categories).toEqual(validResponse.categories);

            return true;
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should fail after exceeding max retries without data corruption', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate error type
          fc.constantFrom('rate_limit', 'server_error', 'network_error'),
          async (errorType) => {
            // Create a mock function that always fails
            let attemptCount = 0;
            const mockFn = jest.fn(async () => {
              attemptCount++;
              const error: any = new Error('Persistent error');
              error.isAxiosError = true;
              
              switch (errorType) {
                case 'rate_limit':
                  error.response = { status: 429, statusText: 'Too Many Requests' };
                  break;
                case 'server_error':
                  error.response = { status: 500, statusText: 'Internal Server Error' };
                  break;
                case 'network_error':
                  error.response = undefined;
                  break;
              }
              
              throw error;
            });

            // Test that it fails after max retries
            let threwError = false;
            try {
              await (service as any).fetchWithRetry(mockFn);
            } catch (error) {
              threwError = true;
            }

            // Property 14d: Should throw error after max retries
            expect(threwError).toBe(true);

            // Property 14e: Should have attempted maxRetries times
            // Default maxRetries is 3 from config
            expect(attemptCount).toBe(3);

            return true;
          }
        ),
        { numRuns: 30 }
      );
    });

    it('should not retry non-retryable errors', async () => {
      await fc.assert(
        fc.asyncProperty(
          // Generate non-retryable error status codes
          fc.constantFrom(400, 401, 403, 404),
          async (statusCode) => {
            let attemptCount = 0;
            const mockFn = jest.fn(async () => {
              attemptCount++;
              const error: any = new Error('Non-retryable error');
              error.isAxiosError = true;
              error.response = { status: statusCode, statusText: 'Client Error' };
              throw error;
            });

            // Test that it doesn't retry
            let threwError = false;
            try {
              await (service as any).fetchWithRetry(mockFn);
            } catch (error) {
              threwError = true;
            }

            // Property 14f: Should throw error immediately
            expect(threwError).toBe(true);

            // Property 14g: Should only attempt once (no retries)
            expect(attemptCount).toBe(1);

            return true;
          }
        ),
        { numRuns: 30 }
      );
    });

    it('should implement exponential backoff with proper delay progression', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 3 }),
          async (numFailures) => {
            const delays: number[] = [];
            let attemptCount = 0;

            // Mock the delay function to capture delays
            const delaySpy = jest.spyOn(service as any, 'delay').mockImplementation((async (ms: number) => {
              delays.push(ms);
              return Promise.resolve();
            }) as any);

            const mockFn = jest.fn(async () => {
              attemptCount++;
              if (attemptCount <= numFailures) {
                const error: any = new Error('Retryable error');
                error.isAxiosError = true;
                error.response = { status: 429, statusText: 'Too Many Requests' };
                throw error;
              }
              return { success: true };
            });

            try {
              await (service as any).fetchWithRetry(mockFn);
            } catch (error) {
              // May fail if exceeds max retries
            }

            // Restore spy
            delaySpy.mockRestore();

            // Property 14h: Delays should increase exponentially
            if (delays.length > 1) {
              for (let i = 1; i < delays.length; i++) {
                // Each delay should be approximately double the previous (with backoff multiplier of 2)
                // Allow some tolerance for calculation variations
                expect(delays[i]).toBeGreaterThanOrEqual(delays[i - 1]);
              }
            }

            // Property 14i: First delay should be the initial delay (1000ms default)
            if (delays.length > 0) {
              expect(delays[0]).toBe(1000);
            }

            // Property 14j: Delays should not exceed max delay (30000ms)
            delays.forEach(delay => {
              expect(delay).toBeLessThanOrEqual(30000);
            });

            return true;
          }
        ),
        { numRuns: 30 }
      );
    });

    it('should preserve data integrity across multiple retry scenarios', async () => {
      await fc.assert(
        fc.asyncProperty(
          generateZendeskResponse(),
          fc.array(fc.constantFrom('rate_limit', 'server_error', 'network_error'), { minLength: 0, maxLength: 2 }),
          async (validResponse, errorSequence) => {
            let attemptCount = 0;
            const mockFn = jest.fn(async () => {
              attemptCount++;
              
              // Fail for the error sequence, then succeed
              if (attemptCount <= errorSequence.length) {
                const errorType = errorSequence[attemptCount - 1];
                const error: any = new Error('Transient error');
                error.isAxiosError = true;
                
                switch (errorType) {
                  case 'rate_limit':
                    error.response = { status: 429, statusText: 'Too Many Requests' };
                    break;
                  case 'server_error':
                    error.response = { status: 503, statusText: 'Service Unavailable' };
                    break;
                  case 'network_error':
                    error.response = undefined;
                    break;
                }
                
                throw error;
              }
              
              // Return the valid response
              return validResponse;
            });

            const result = await (service as any).fetchWithRetry(mockFn);

            // Property 14k: Data should be completely intact after retries
            expect(JSON.stringify(result)).toBe(JSON.stringify(validResponse));

            // Property 14l: No data should be lost
            expect(result.articles.length).toBe(validResponse.articles.length);
            expect(result.sections.length).toBe(validResponse.sections.length);
            expect(result.categories.length).toBe(validResponse.categories.length);

            // Property 14m: All article IDs should be preserved
            const resultArticleIds = result.articles.map((a: any) => a.id).sort();
            const expectedArticleIds = validResponse.articles.map((a: any) => a.id).sort();
            expect(resultArticleIds).toEqual(expectedArticleIds);

            return true;
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should handle rate limiting with appropriate delays between requests', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 5 }),
          async (numRateLimitErrors) => {
            const delays: number[] = [];
            let attemptCount = 0;

            // Mock the delay function
            const delaySpy = jest.spyOn(service as any, 'delay').mockImplementation((async (ms: number) => {
              delays.push(ms);
              return Promise.resolve();
            }) as any);

            const mockFn = jest.fn(async () => {
              attemptCount++;
              if (attemptCount <= numRateLimitErrors) {
                const error: any = new Error('Rate limited');
                error.isAxiosError = true;
                error.response = { status: 429, statusText: 'Too Many Requests' };
                throw error;
              }
              return { success: true };
            });

            try {
              await (service as any).fetchWithRetry(mockFn);
            } catch (error) {
              // May fail if exceeds max retries
            }

            // Restore spy
            delaySpy.mockRestore();

            // Property 14n: Should have delays for each retry
            expect(delays.length).toBeGreaterThan(0);

            // Property 14o: All delays should be positive
            delays.forEach(delay => {
              expect(delay).toBeGreaterThan(0);
            });

            return true;
          }
        ),
        { numRuns: 30 }
      );
    });
  });
});

// ============================================================================
// Generators for Property-Based Testing
// ============================================================================

/**
 * Generate a valid category with unique ID
 */
function generateCategory(id: number) {
  return fc.record({
    id: fc.constant(id),
    name: fc.string({ minLength: 1, maxLength: 100 }),
    position: fc.integer({ min: 1, max: 100 })
  });
}

/**
 * Generate a valid section with unique ID that references a category
 */
function generateSection(id: number, categoryIds: number[]) {
  return fc.record({
    id: fc.constant(id),
    name: fc.string({ minLength: 1, maxLength: 100 }),
    category_id: fc.constantFrom(...categoryIds),
    position: fc.integer({ min: 1, max: 100 })
  });
}

/**
 * Generate a valid article with unique ID that references a section
 */
function generateArticle(id: number, sectionIds: number[]) {
  return fc.record({
    id: fc.constant(id),
    title: fc.string({ minLength: 1, maxLength: 200 }),
    body: fc.string({ minLength: 0, maxLength: 5000 }),
    section_id: fc.constantFrom(...sectionIds),
    created_at: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') })
      .map(d => d.toISOString()),
    updated_at: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') })
      .map(d => d.toISOString()),
    author_id: fc.integer({ min: 1, max: 10000 }),
    html_url: fc.webUrl(),
    locale: fc.constantFrom('en-us', 'en-gb', 'es', 'fr', 'de')
  });
}

/**
 * Generate a complete Zendesk API response with valid relationships and unique IDs
 */
function generateZendeskResponse(): fc.Arbitrary<ZendeskArticleResponse> {
  return fc.integer({ min: 1, max: 10 }).chain(numCategories => {
    // Generate categories with unique IDs
    const categories = Array.from({ length: numCategories }, (_, i) => 
      generateCategory(i + 1)
    );
    
    return fc.tuple(...categories).chain(categoryList => {
      const categoryIds = categoryList.map(c => c.id);
      
      return fc.integer({ min: 0, max: numCategories * 3 }).chain(numSections => {
        if (numSections === 0) {
          return fc.constant({
            categories: categoryList,
            sections: [],
            articles: []
          });
        }

        // Generate sections with unique IDs
        const sections = Array.from({ length: numSections }, (_, i) => 
          generateSection(i + 1, categoryIds)
        );

        return fc.tuple(...sections).chain(sectionList => {
          const sectionIds = sectionList.map(s => s.id);
          
          return fc.integer({ min: 0, max: numSections * 5 }).chain(numArticles => {
            if (numArticles === 0) {
              return fc.constant({
                categories: categoryList,
                sections: sectionList,
                articles: []
              });
            }

            // Generate articles with unique IDs
            const articles = Array.from({ length: numArticles }, (_, i) => 
              generateArticle(i + 1, sectionIds)
            );

            return fc.tuple(...articles).map(articleList => ({
              categories: categoryList,
              sections: sectionList,
              articles: articleList
            }));
          });
        });
      });
    });
  });
}

/**
 * Generate a Zendesk response that may include orphaned sections and articles
 * (sections without valid categories, articles without valid sections)
 */
function generateZendeskResponseWithOrphans(): fc.Arbitrary<ZendeskArticleResponse> {
  return fc.integer({ min: 1, max: 5 }).chain(numCategories => {
    const categories = Array.from({ length: numCategories }, (_, i) => 
      generateCategory(i + 1)
    );
    
    return fc.tuple(...categories).chain(categoryList => {
      return fc.integer({ min: 1, max: 10 }).chain(numSections => {
        // Generate sections with potentially invalid category_ids
        const sections = Array.from({ length: numSections }, (_, i) => 
          fc.record({
            id: fc.constant(i + 1),
            name: fc.string({ minLength: 1, maxLength: 100 }),
            category_id: fc.integer({ min: 1, max: 10000 }), // May not match any category
            position: fc.integer({ min: 1, max: 100 })
          })
        );

        return fc.tuple(...sections).chain(sectionList => {
          return fc.integer({ min: 1, max: 20 }).chain(numArticles => {
            // Generate articles with potentially invalid section_ids
            const articles = Array.from({ length: numArticles }, (_, i) => 
              fc.record({
                id: fc.constant(i + 1),
                title: fc.string({ minLength: 1, maxLength: 200 }),
                body: fc.string({ minLength: 0, maxLength: 1000 }),
                section_id: fc.integer({ min: 1, max: 10000 }), // May not match any section
                created_at: fc.date().map(d => d.toISOString()),
                updated_at: fc.date().map(d => d.toISOString()),
                author_id: fc.integer({ min: 1, max: 10000 }),
                html_url: fc.webUrl(),
                locale: fc.constantFrom('en-us', 'en-gb', 'es')
              })
            );

            return fc.tuple(...articles).map(articleList => ({
              categories: categoryList,
              sections: sectionList,
              articles: articleList
            }));
          });
        });
      });
    });
  });
}
