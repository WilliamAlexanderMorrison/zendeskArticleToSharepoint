/**
 * Article Fetcher Service
 * Retrieves articles from Zendesk Help Center API and builds hierarchical structure
 * Implements error handling and retry logic for API failures
 */

import axios, { AxiosInstance, AxiosError } from 'axios';
import {
  ArticleFetcher,
  ArticleHierarchy,
  ArticleContent,
  ArticleNode,
  ZendeskArticleResponse,
  ArticleMetadata,
  MigrationError
} from '../../types';
import { AuthenticationManager } from '../auth/AuthenticationManager';
import { appConfig } from '../../config';

interface ZendeskCategory {
  id: number;
  name: string;
  position: number;
  description?: string;
  locale: string;
  created_at: string;
  updated_at: string;
}

interface ZendeskSection {
  id: number;
  name: string;
  category_id: number;
  position: number;
  description?: string;
  locale: string;
  created_at: string;
  updated_at: string;
}

interface ZendeskArticle {
  id: number;
  title: string;
  body: string;
  section_id: number;
  created_at: string;
  updated_at: string;
  author_id: number;
  html_url: string;
  locale: string;
  draft: boolean;
  promoted: boolean;
}

interface RetryOptions {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

export class ArticleFetcherService implements ArticleFetcher {
  private authManager: AuthenticationManager;
  private axiosClient?: AxiosInstance;
  private cache: Map<string, { data: any; timestamp: number }> = new Map();
  private readonly cacheTTL = 5 * 60 * 1000; // 5 minutes
  private readonly retryOptions: RetryOptions;

  constructor(authManager?: AuthenticationManager) {
    this.authManager = authManager || new AuthenticationManager();
    this.retryOptions = {
      maxRetries: appConfig.zendesk.maxRetries,
      initialDelay: appConfig.zendesk.rateLimitDelay,
      maxDelay: 30000, // 30 seconds max delay
      backoffMultiplier: 2
    };
  }

  /**
   * Fetch all articles from the specified Zendesk knowledge base
   */
  async fetchAllArticles(knowledgeBaseName: string): Promise<ArticleHierarchy> {
    try {
      // Ensure we're authenticated
      if (!this.authManager.isAuthenticated('zendesk')) {
        await this.authManager.authenticateZendesk();
      }

      // Initialize axios client
      await this.initializeClient();

      // Fetch all data with retry logic
      const [categories, sections, articles] = await Promise.all([
        this.fetchWithRetry<ZendeskCategory[]>(() => this.fetchCategories()),
        this.fetchWithRetry<ZendeskSection[]>(() => this.fetchSections()),
        this.fetchWithRetry<ZendeskArticle[]>(() => this.fetchArticles())
      ]);

      // Build the response structure
      const response: ZendeskArticleResponse = {
        articles: articles.map(a => ({
          id: a.id,
          title: a.title,
          body: a.body,
          section_id: a.section_id,
          created_at: a.created_at,
          updated_at: a.updated_at,
          author_id: a.author_id,
          html_url: a.html_url,
          locale: a.locale
        })),
        sections: sections.map(s => ({
          id: s.id,
          name: s.name,
          category_id: s.category_id,
          position: s.position
        })),
        categories: categories.map(c => ({
          id: c.id,
          name: c.name,
          position: c.position
        }))
      };

      // Build and return hierarchy
      return this.buildHierarchy(response);
    } catch (error) {
      throw new MigrationError(
        `Failed to fetch articles from Zendesk: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'FETCH_FAILED',
        error
      );
    }
  }

  /**
   * Fetch content for a specific article
   */
  async fetchArticleContent(articleId: string): Promise<ArticleContent> {
    try {
      // Ensure we're authenticated
      if (!this.authManager.isAuthenticated('zendesk')) {
        await this.authManager.authenticateZendesk();
      }

      await this.initializeClient();

      // Fetch article with retry logic
      const article = await this.fetchWithRetry<ZendeskArticle>(
        () => this.fetchSingleArticle(parseInt(articleId, 10))
      );

      // Fetch section and category info for metadata
      const section = await this.fetchWithRetry<ZendeskSection>(
        () => this.fetchSingleSection(article.section_id)
      );

      const category = await this.fetchWithRetry<ZendeskCategory>(
        () => this.fetchSingleCategory(section.category_id)
      );

      return {
        id: article.id.toString(),
        title: article.title,
        htmlContent: article.body,
        metadata: {
          id: article.id.toString(),
          title: article.title,
          author: article.author_id.toString(),
          createdAt: new Date(article.created_at),
          updatedAt: new Date(article.updated_at),
          category: category.name,
          section: section.name,
          locale: article.locale,
          sourceUrl: article.html_url,
          tags: []
        }
      };
    } catch (error) {
      throw new MigrationError(
        `Failed to fetch article ${articleId}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'ARTICLE_FETCH_FAILED',
        error
      );
    }
  }

  /**
   * Build hierarchical structure from flat API responses
   */
  buildHierarchy(response: ZendeskArticleResponse): ArticleHierarchy {
    const flatMap = new Map<string, ArticleNode>();
    const categoryNodes: ArticleNode[] = [];

    // Create category nodes
    const sortedCategories = [...response.categories].sort((a, b) => a.position - b.position);
    
    for (const category of sortedCategories) {
      const categoryNode: ArticleNode = {
        id: `category-${category.id}`,
        title: category.name,
        type: 'category',
        children: [],
        metadata: {
          createdAt: new Date(),
          updatedAt: new Date(),
          author: '',
          locale: '',
          url: ''
        },
        selected: false,
        expanded: false
      };

      flatMap.set(categoryNode.id, categoryNode);
      categoryNodes.push(categoryNode);
    }

    // Create section nodes and attach to categories
    const sortedSections = [...response.sections].sort((a, b) => a.position - b.position);
    
    for (const section of sortedSections) {
      const parentCategoryId = `category-${section.category_id}`;
      const parentCategory = flatMap.get(parentCategoryId);

      if (parentCategory) {
        const sectionNode: ArticleNode = {
          id: `section-${section.id}`,
          title: section.name,
          type: 'section',
          parentId: parentCategoryId,
          children: [],
          metadata: {
            createdAt: new Date(),
            updatedAt: new Date(),
            author: '',
            locale: '',
            url: ''
          },
          selected: false,
          expanded: false
        };

        flatMap.set(sectionNode.id, sectionNode);
        parentCategory.children.push(sectionNode);
      }
    }

    // Create article nodes and attach to sections
    let totalArticles = 0;
    
    for (const article of response.articles) {
      const parentSectionId = `section-${article.section_id}`;
      const parentSection = flatMap.get(parentSectionId);

      if (parentSection) {
        const articleNode: ArticleNode = {
          id: `article-${article.id}`,
          title: article.title,
          type: 'article',
          parentId: parentSectionId,
          children: [],
          metadata: {
            createdAt: new Date(article.created_at),
            updatedAt: new Date(article.updated_at),
            author: article.author_id.toString(),
            locale: article.locale,
            url: article.html_url
          },
          content: article.body,
          selected: false,
          expanded: false
        };

        flatMap.set(articleNode.id, articleNode);
        parentSection.children.push(articleNode);
        totalArticles++;
      }
    }

    return {
      knowledgeBaseName: appConfig.zendesk.knowledgeBaseName,
      totalArticles,
      categories: categoryNodes,
      flatMap,
      lastUpdated: new Date()
    };
  }

  /**
   * Initialize the axios client with authentication
   */
  private async initializeClient(): Promise<void> {
    if (this.axiosClient) {
      return;
    }

    const headers = await this.authManager.getAuthHeaders('zendesk');
    const baseUrl = `https://${appConfig.zendesk.subdomain}.zendesk.com`;

    this.axiosClient = axios.create({
      baseURL: baseUrl,
      headers,
      timeout: 30000,
      validateStatus: (status) => status < 500
    });
  }

  /**
   * Fetch all categories from Zendesk
   */
  private async fetchCategories(): Promise<ZendeskCategory[]> {
    const cacheKey = 'categories';
    const cached = this.getFromCache<ZendeskCategory[]>(cacheKey);
    if (cached) return cached;

    if (!this.axiosClient) {
      throw new Error('Axios client not initialized');
    }

    const allCategories: ZendeskCategory[] = [];
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      const response = await this.axiosClient.get('/api/v2/help_center/categories.json', {
        params: {
          page,
          per_page: 100
        }
      });

      if (response.status < 200 || response.status >= 300) {
        throw new Error(`Failed to fetch categories: ${response.status} ${response.statusText}`);
      }

      // Validate response structure
      if (!response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
        throw new MigrationError('Invalid response format: expected object with categories', 'INVALID_RESPONSE');
      }

      const categories = response.data.categories || [];
      allCategories.push(...categories);

      // Check if there are more pages
      hasMore = response.data.next_page !== null;
      page++;

      // Add delay to respect rate limits
      if (hasMore) {
        await this.delay(appConfig.zendesk.rateLimitDelay);
      }
    }

    this.setCache(cacheKey, allCategories);
    return allCategories;
  }

  /**
   * Fetch all sections from Zendesk
   */
  private async fetchSections(): Promise<ZendeskSection[]> {
    const cacheKey = 'sections';
    const cached = this.getFromCache<ZendeskSection[]>(cacheKey);
    if (cached) return cached;

    if (!this.axiosClient) {
      throw new Error('Axios client not initialized');
    }

    const allSections: ZendeskSection[] = [];
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      const response = await this.axiosClient.get('/api/v2/help_center/sections.json', {
        params: {
          page,
          per_page: 100
        }
      });

      if (response.status < 200 || response.status >= 300) {
        throw new Error(`Failed to fetch sections: ${response.status} ${response.statusText}`);
      }

      // Validate response structure
      if (!response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
        throw new MigrationError('Invalid response format: expected object with sections', 'INVALID_RESPONSE');
      }

      const sections = response.data.sections || [];
      allSections.push(...sections);

      // Check if there are more pages
      hasMore = response.data.next_page !== null;
      page++;

      // Add delay to respect rate limits
      if (hasMore) {
        await this.delay(appConfig.zendesk.rateLimitDelay);
      }
    }

    this.setCache(cacheKey, allSections);
    return allSections;
  }

  /**
   * Fetch all articles from Zendesk with pagination
   */
  private async fetchArticles(): Promise<ZendeskArticle[]> {
    const cacheKey = 'articles';
    const cached = this.getFromCache<ZendeskArticle[]>(cacheKey);
    if (cached) return cached;

    if (!this.axiosClient) {
      throw new Error('Axios client not initialized');
    }

    const allArticles: ZendeskArticle[] = [];
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      const response = await this.axiosClient.get('/api/v2/help_center/articles.json', {
        params: {
          page,
          per_page: 100
        }
      });

      if (response.status < 200 || response.status >= 300) {
        throw new Error(`Failed to fetch articles: ${response.status} ${response.statusText}`);
      }

      // Validate response structure
      if (!response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
        throw new MigrationError('Invalid response format: expected object with articles', 'INVALID_RESPONSE');
      }

      const articles = response.data.articles || [];
      allArticles.push(...articles);

      // Check if there are more pages
      hasMore = response.data.next_page !== null;
      page++;

      // Add delay to respect rate limits
      if (hasMore) {
        await this.delay(appConfig.zendesk.rateLimitDelay);
      }
    }

    this.setCache(cacheKey, allArticles);
    return allArticles;
  }

  /**
   * Fetch a single article by ID
   */
  private async fetchSingleArticle(articleId: number): Promise<ZendeskArticle> {
    if (!this.axiosClient) {
      throw new Error('Axios client not initialized');
    }

    const response = await this.axiosClient.get(`/api/v2/help_center/articles/${articleId}.json`);

    if (response.status === 404) {
      throw new MigrationError(`Article ${articleId} not found`, 'ARTICLE_NOT_FOUND');
    }

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Failed to fetch article ${articleId}: ${response.status} ${response.statusText}`);
    }

    // Validate response structure
    if (!response.data || typeof response.data !== 'object' || !response.data.article) {
      throw new MigrationError('Invalid response format: expected object with article', 'INVALID_RESPONSE');
    }

    // Validate required article fields
    const article = response.data.article;
    if (!article.id || !article.title || !article.body || !article.section_id) {
      throw new MigrationError('Article missing required fields', 'INVALID_RESPONSE');
    }

    return article;
  }

  /**
   * Fetch a single section by ID
   */
  private async fetchSingleSection(sectionId: number): Promise<ZendeskSection> {
    if (!this.axiosClient) {
      throw new Error('Axios client not initialized');
    }

    const response = await this.axiosClient.get(`/api/v2/help_center/sections/${sectionId}.json`);

    if (response.status === 404) {
      throw new MigrationError(`Section ${sectionId} not found`, 'SECTION_NOT_FOUND');
    }

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Failed to fetch section ${sectionId}: ${response.status} ${response.statusText}`);
    }

    return response.data.section;
  }

  /**
   * Fetch a single category by ID
   */
  private async fetchSingleCategory(categoryId: number): Promise<ZendeskCategory> {
    if (!this.axiosClient) {
      throw new Error('Axios client not initialized');
    }

    const response = await this.axiosClient.get(`/api/v2/help_center/categories/${categoryId}.json`);

    if (response.status === 404) {
      throw new MigrationError(`Category ${categoryId} not found`, 'CATEGORY_NOT_FOUND');
    }

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Failed to fetch category ${categoryId}: ${response.status} ${response.statusText}`);
    }

    return response.data.category;
  }

  /**
   * Execute a function with retry logic and exponential backoff
   */
  private async fetchWithRetry<T>(
    fn: () => Promise<T>,
    attempt: number = 1
  ): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      // Don't retry if we've exceeded max retries
      if (attempt >= this.retryOptions.maxRetries) {
        throw error;
      }

      // Check if error is retryable
      if (!this.isRetryableError(error)) {
        throw error;
      }

      // Calculate delay with exponential backoff
      const delay = Math.min(
        this.retryOptions.initialDelay * Math.pow(this.retryOptions.backoffMultiplier, attempt - 1),
        this.retryOptions.maxDelay
      );

      console.log(`Retry attempt ${attempt} after ${delay}ms delay...`);
      await this.delay(delay);

      // Retry the operation
      return this.fetchWithRetry(fn, attempt + 1);
    }
  }

  /**
   * Determine if an error is retryable
   */
  private isRetryableError(error: any): boolean {
    // Don't retry validation errors
    if (error instanceof MigrationError && error.code === 'INVALID_RESPONSE') {
      return false;
    }

    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError;
      
      // Retry on network errors
      if (!axiosError.response) {
        return true;
      }

      // Retry on rate limiting (429)
      if (axiosError.response.status === 429) {
        return true;
      }

      // Retry on server errors (5xx)
      if (axiosError.response.status >= 500) {
        return true;
      }

      // Retry on timeout
      if (axiosError.code === 'ETIMEDOUT' || axiosError.code === 'ECONNABORTED') {
        return true;
      }
    }

    return false;
  }

  /**
   * Delay execution for specified milliseconds
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get data from cache if not expired
   */
  private getFromCache<T>(key: string): T | null {
    const cached = this.cache.get(key);
    
    if (!cached) {
      return null;
    }

    const now = Date.now();
    if (now - cached.timestamp > this.cacheTTL) {
      this.cache.delete(key);
      return null;
    }

    return cached.data as T;
  }

  /**
   * Store data in cache with timestamp
   */
  private setCache(key: string, data: any): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now()
    });
  }

  /**
   * Clear all cached data
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys())
    };
  }

  /**
   * Debug method to dump raw Zendesk API responses to files
   * Files are saved to debug/ directory and are gitignored
   */
  async dumpRawZendeskData(knowledgeBaseName: string): Promise<{
    categoriesFile: string;
    sectionsFile: string;
    articlesFile: string;
    hierarchyFile: string;
    totalCategories: number;
    totalSections: number;
    totalArticles: number;
  }> {
    const fs = await import('fs/promises');
    const path = await import('path');

    // Create debug directory if it doesn't exist
    const debugDir = path.join(process.cwd(), 'debug');
    try {
      await fs.mkdir(debugDir, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }

    // Initialize client
    await this.initializeClient();

    // Fetch all data
    const categories = await this.fetchCategories();
    const sections = await this.fetchSections();
    const articles = await this.fetchArticles();

    // Build hierarchy
    const hierarchy = this.buildHierarchy({
      categories,
      sections,
      articles
    });

    // Generate timestamp for filenames
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

    // Write files
    const categoriesFile = path.join(debugDir, `zendesk-categories-${timestamp}.json`);
    const sectionsFile = path.join(debugDir, `zendesk-sections-${timestamp}.json`);
    const articlesFile = path.join(debugDir, `zendesk-articles-${timestamp}.json`);
    const hierarchyFile = path.join(debugDir, `zendesk-hierarchy-${timestamp}.json`);

    await fs.writeFile(categoriesFile, JSON.stringify(categories, null, 2), 'utf-8');
    await fs.writeFile(sectionsFile, JSON.stringify(sections, null, 2), 'utf-8');
    await fs.writeFile(articlesFile, JSON.stringify(articles, null, 2), 'utf-8');
    await fs.writeFile(hierarchyFile, JSON.stringify(hierarchy, null, 2), 'utf-8');

    return {
      categoriesFile,
      sectionsFile,
      articlesFile,
      hierarchyFile,
      totalCategories: categories.length,
      totalSections: sections.length,
      totalArticles: articles.length
    };
  }
}
