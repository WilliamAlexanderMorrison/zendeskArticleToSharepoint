/**
 * Migration Service
 * Orchestrates the complete migration workflow from Zendesk to SharePoint
 */

import { v4 as uuidv4 } from 'uuid';
import { EventEmitter } from 'events';
import { ArticleFetcherService } from '../../services/fetcher/ArticleFetcherService';
import { ContentConverterService } from '../../services/converter/ContentConverterService';
import { SharePointUploaderService } from '../../services/uploader/SharePointUploaderService';
import { HierarchyManagerService } from '../../services/hierarchy/HierarchyManagerService';
import { AuthenticationManager } from '../../services/auth/AuthenticationManager';
import { ZendeskAuthProvider } from '../../services/auth/providers/ZendeskAuthProvider';
import { SharePointAuthProvider } from '../../services/auth/providers/SharePointAuthProvider';
import { CredentialStore } from '../../services/auth/CredentialStore';
import { MigrationProgress, MigrationError, ArticleContent } from '../../types';

interface MigrationOptions {
  verifyIntegrity?: boolean;
  maxRetries?: number;
  batchSize?: number;
}

interface AuditLogEntry {
  timestamp: Date;
  level: 'info' | 'warning' | 'error';
  message: string;
  articleId?: string;
  details?: any;
}

export class MigrationService extends EventEmitter {
  private migrationId: string;
  private progress: MigrationProgress;
  private auditLogs: AuditLogEntry[];
  private cancelled: boolean;
  private failedArticleIds: string[];

  // Services
  private articleFetcher?: ArticleFetcherService;
  private contentConverter?: ContentConverterService;
  private sharePointUploader?: SharePointUploaderService;
  private hierarchyManager?: HierarchyManagerService;

  constructor() {
    super();
    this.migrationId = uuidv4();
    this.cancelled = false;
    this.failedArticleIds = [];
    this.auditLogs = [];
    this.progress = {
      totalArticles: 0,
      processedArticles: 0,
      successfulUploads: 0,
      failedUploads: 0,
      currentOperation: 'initializing',
      errors: [],
      startTime: new Date(),
    };
  }

  /**
   * Get migration ID
   */
  getMigrationId(): string {
    return this.migrationId;
  }

  /**
   * Get current migration progress
   */
  getProgress(): MigrationProgress {
    return { ...this.progress };
  }

  /**
   * Get audit logs
   */
  getAuditLogs(): AuditLogEntry[] {
    return [...this.auditLogs];
  }

  /**
   * Cancel migration
   */
  cancel(): void {
    this.cancelled = true;
    this.progress.currentOperation = 'cancelled';
    this.addAuditLog('warning', 'Migration cancelled by user');
    this.emit('cancelled');
  }

  /**
   * Start migration process
   */
  async startMigration(articleIds: string[], options: MigrationOptions = {}): Promise<void> {
    try {
      this.progress.totalArticles = articleIds.length;
      this.progress.startTime = new Date();
      this.addAuditLog('info', `Migration started with ${articleIds.length} articles`);

      // Initialize services
      await this.initializeServices();

      // Create folder structure
      await this.createFolderStructure(articleIds);

      // Process articles in batches
      await this.processArticles(articleIds, options);

      // Complete migration
      this.progress.currentOperation = 'completed';
      this.progress.estimatedCompletion = new Date();
      this.addAuditLog('info', `Migration completed: ${this.progress.successfulUploads} successful, ${this.progress.failedUploads} failed`);
      this.emit('completed', this.progress);
    } catch (error) {
      this.progress.currentOperation = 'failed';
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.addAuditLog('error', `Migration failed: ${errorMessage}`, undefined, error);
      this.emit('error', error);
      throw error;
    }
  }

  /**
   * Retry failed articles
   */
  async retryFailed(): Promise<void> {
    if (this.failedArticleIds.length === 0) {
      this.addAuditLog('info', 'No failed articles to retry');
      return;
    }

    this.addAuditLog('info', `Retrying ${this.failedArticleIds.length} failed articles`);
    
    // Reset counters for retry
    const articlesToRetry = [...this.failedArticleIds];
    this.failedArticleIds = [];
    this.progress.failedUploads = 0;
    this.progress.currentOperation = 'retrying';

    await this.processArticles(articlesToRetry, {});
  }

  /**
   * Initialize all required services
   */
  private async initializeServices(): Promise<void> {
    this.progress.currentOperation = 'initializing';
    this.addAuditLog('info', 'Initializing services');

    const credentialStore = new CredentialStore();
    
    // Initialize authentication manager
    const authManager = new AuthenticationManager();
    
    // Initialize services
    this.articleFetcher = new ArticleFetcherService(authManager);
    this.hierarchyManager = new HierarchyManagerService();
    
    // Initialize SharePoint services
    const sharePointAuthProvider = new SharePointAuthProvider(credentialStore);
    this.sharePointUploader = new SharePointUploaderService(
      sharePointAuthProvider,
      this.hierarchyManager
    );
    
    // Initialize content converter
    this.contentConverter = new ContentConverterService();

    this.addAuditLog('info', 'Services initialized successfully');
  }

  /**
   * Create folder structure in SharePoint
   */
  private async createFolderStructure(articleIds: string[]): Promise<void> {
    if (!this.articleFetcher || !this.sharePointUploader) {
      throw new Error('Services not initialized');
    }

    this.progress.currentOperation = 'creating_folders';
    this.addAuditLog('info', 'Creating folder structure in SharePoint');

    // Fetch article metadata to determine folder structure
    const hierarchy = await this.articleFetcher.fetchAllArticles('Quinn');
    
    // Build folder structure from hierarchy
    const folderStructure = this.buildFolderStructure(hierarchy.categories);
    
    // Create folders in SharePoint
    await this.sharePointUploader.createFolderStructure(folderStructure);

    this.addAuditLog('info', 'Folder structure created successfully');
  }

  /**
   * Build folder structure from article hierarchy
   */
  private buildFolderStructure(categories: any[]): any {
    // Simplified folder structure - in real implementation, 
    // this would recursively build the complete hierarchy
    return {
      path: 'Quinn',
      children: categories.map(category => ({
        path: category.title,
        children: (category.children || []).map((section: any) => ({
          path: section.title,
          children: [],
        })),
      })),
    };
  }

  /**
   * Process articles in batches
   */
  private async processArticles(articleIds: string[], options: MigrationOptions): Promise<void> {
    if (!this.articleFetcher || !this.contentConverter || !this.sharePointUploader) {
      throw new Error('Services not initialized');
    }

    this.progress.currentOperation = 'processing';
    const batchSize = options.batchSize || 10;

    for (let i = 0; i < articleIds.length; i += batchSize) {
      if (this.cancelled) {
        this.addAuditLog('warning', 'Migration cancelled during processing');
        break;
      }

      const batch = articleIds.slice(i, i + batchSize);
      await this.processBatch(batch, options);

      // Update progress
      this.progress.processedArticles = Math.min(i + batchSize, articleIds.length);
      this.emit('progress', this.progress);
    }
  }

  /**
   * Process a batch of articles
   */
  private async processBatch(articleIds: string[], options: MigrationOptions): Promise<void> {
    const promises = articleIds.map(articleId => this.processArticle(articleId, options));
    await Promise.all(promises);
  }

  /**
   * Process a single article
   */
  private async processArticle(articleId: string, options: MigrationOptions): Promise<void> {
    try {
      if (!this.articleFetcher || !this.contentConverter || !this.sharePointUploader) {
        throw new Error('Services not initialized');
      }

      this.addAuditLog('info', `Processing article ${articleId}`, articleId);

      // Fetch article content
      const article = await this.articleFetcher.fetchArticleContent(articleId);

      // Convert to markdown
      const markdown = await this.contentConverter.convertToMarkdown(
        article.htmlContent,
        {
          articleId: article.id,
          id: article.id,
          title: article.title,
          author: article.metadata.author,
          createdAt: article.metadata.createdAt,
          updatedAt: article.metadata.updatedAt,
          category: article.metadata.category,
          section: article.metadata.section,
          locale: article.metadata.locale,
          sourceUrl: article.metadata.sourceUrl,
          tags: article.metadata.tags,
        }
      );

      // Determine file path
      const filePath = this.determineFilePath(article);

      // Upload to SharePoint
      const result = await this.sharePointUploader.uploadFile(
        filePath,
        markdown,
        {
          originalPath: `zendesk/${articleId}`,
          destinationPath: filePath,
          size: Buffer.byteLength(markdown, 'utf8'),
          checksum: '',
          contentType: 'text/markdown',
        },
        {
          verifyIntegrity: options.verifyIntegrity,
          maxRetries: options.maxRetries,
        }
      );

      if (result.success) {
        this.progress.successfulUploads++;
        this.addAuditLog('info', `Article ${articleId} uploaded successfully`, articleId);
      } else {
        this.progress.failedUploads++;
        this.failedArticleIds.push(articleId);
        this.progress.errors.push({
          code: 'UPLOAD_FAILED',
          articleId,
          articleTitle: article.title,
          errorType: 'upload',
          message: result.error || 'Upload failed',
          timestamp: new Date(),
          retryable: true,
        });
        this.addAuditLog('error', `Article ${articleId} upload failed: ${result.error}`, articleId);
      }
    } catch (error) {
      this.progress.failedUploads++;
      this.failedArticleIds.push(articleId);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.progress.errors.push({
        code: 'PROCESSING_ERROR',
        articleId,
        articleTitle: 'Unknown',
        errorType: 'fetch',
        message: errorMessage,
        timestamp: new Date(),
        retryable: true,
      });
      this.addAuditLog('error', `Article ${articleId} processing failed: ${errorMessage}`, articleId, error);
    }
  }

  /**
   * Determine file path for article in SharePoint
   */
  private determineFilePath(article: ArticleContent): string {
    // Simplified path determination - in real implementation,
    // this would use the hierarchy manager to determine the correct path
    const sanitizedTitle = article.title.replace(/[^a-zA-Z0-9\-_]/g, '-').toLowerCase();
    return `Quinn/${sanitizedTitle}-${article.id}.md`;
  }

  /**
   * Add entry to audit log
   */
  private addAuditLog(
    level: 'info' | 'warning' | 'error',
    message: string,
    articleId?: string,
    details?: any
  ): void {
    const entry: AuditLogEntry = {
      timestamp: new Date(),
      level,
      message,
      articleId,
      details,
    };
    this.auditLogs.push(entry);
    this.emit('log', entry);
  }
}
