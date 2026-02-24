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
import { LocalExportService } from '../../services/exporter/LocalExportService';
import { 
  MigrationProgress, 
  MigrationError, 
  ArticleContent, 
  MigrationConfig,
  ExportConfiguration,
  ExportResult
} from '../../types';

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
  private migrationConfig?: MigrationConfig;

  // Services
  private articleFetcher?: ArticleFetcherService;
  private contentConverter?: ContentConverterService;
  private sharePointUploader?: SharePointUploaderService;
  private hierarchyManager?: HierarchyManagerService;
  private localExportService?: LocalExportService;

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
      localExport: {
        enabled: false,
        successful: 0,
        failed: 0,
        errors: []
      },
      sharePointUpload: {
        enabled: true,
        successful: 0,
        failed: 0
      }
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
    // Deep copy with proper Date handling
    const copy = JSON.parse(JSON.stringify(this.progress));
    
    // Restore Date objects
    if (copy.startTime) {
      copy.startTime = new Date(copy.startTime);
    }
    if (copy.estimatedCompletion) {
      copy.estimatedCompletion = new Date(copy.estimatedCompletion);
    }
    if (copy.errors) {
      copy.errors = copy.errors.map((err: any) => ({
        ...err,
        timestamp: new Date(err.timestamp)
      }));
    }
    if (copy.localExport?.errors) {
      copy.localExport.errors = copy.localExport.errors.map((err: any) => ({
        ...err,
        timestamp: new Date(err.timestamp)
      }));
    }
    
    return copy;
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
  async startMigration(config: MigrationConfig): Promise<void> {
    try {
      this.migrationConfig = config;
      const articleIds = config.selectedArticles;
      const options = config.options || {};
      
      this.progress.totalArticles = articleIds.length;
      this.progress.startTime = new Date();
      
      // Initialize progress tracking for enabled operations
      if (config.localExport.enabled) {
        this.progress.localExport = {
          enabled: true,
          successful: 0,
          failed: 0,
          errors: []
        };
      }
      
      if (config.sharePointUpload.enabled) {
        this.progress.sharePointUpload = {
          enabled: true,
          successful: 0,
          failed: 0
        };
      }
      
      this.addAuditLog('info', `Migration started with ${articleIds.length} articles`);
      this.addAuditLog('info', `Local export: ${config.localExport.enabled ? 'enabled' : 'disabled'}`);
      this.addAuditLog('info', `SharePoint upload: ${config.sharePointUpload.enabled ? 'enabled' : 'disabled'}`);

      // Initialize services
      await this.initializeServices(config);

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
   * Retry failed local exports only
   * @returns Promise that resolves when retry is complete
   */
  async retryFailedExports(): Promise<void> {
    if (!this.localExportService || !this.migrationConfig) {
      this.addAuditLog('warning', 'Cannot retry exports: service not initialized');
      return;
    }

    const failedExportIds = this.localExportService.getFailedArticleIds();
    
    if (failedExportIds.length === 0) {
      this.addAuditLog('info', 'No failed exports to retry');
      return;
    }

    this.addAuditLog('info', `Retrying ${failedExportIds.length} failed exports`);
    
    // Reset export counters for retry
    if (this.progress.localExport) {
      this.progress.localExport.failed = 0;
      this.progress.localExport.errors = [];
    }
    this.progress.currentOperation = 'retrying_exports';

    // Process only the failed exports
    await this.processArticles(failedExportIds, {});
    
    this.addAuditLog('info', 'Export retry completed');
  }

  /**
   * Get list of failed export article IDs
   * @returns Array of article IDs that failed to export
   */
  getFailedExportIds(): string[] {
    if (!this.localExportService) {
      return [];
    }
    return this.localExportService.getFailedArticleIds();
  }

  /**
   * Get export summary report
   * @returns Complete export summary with all details
   */
  getExportSummary(): any {
    if (!this.localExportService) {
      return null;
    }

    const summary = this.localExportService.getExportSummary();
    
    return {
      ...summary,
      completionMessage: this.generateCompletionMessage(summary),
      detailedErrors: summary.failedExports.map(failure => ({
        articleId: failure.articleId,
        errorCode: failure.errorCode,
        errorMessage: failure.errorMessage,
        timestamp: failure.timestamp
      }))
    };
  }

  /**
   * Generate completion message for export summary
   * @param summary - Export summary data
   * @returns Formatted completion message
   */
  private generateCompletionMessage(summary: any): string {
    const { successful, failed, totalProcessed, exportPath } = summary;
    
    if (failed === 0) {
      return `Export completed successfully! ${successful} article${successful !== 1 ? 's' : ''} exported to ${exportPath}`;
    } else if (successful === 0) {
      return `Export failed. ${failed} article${failed !== 1 ? 's' : ''} could not be exported. See error details below.`;
    } else {
      return `Export completed with errors. ${successful} article${successful !== 1 ? 's' : ''} exported successfully to ${exportPath}, but ${failed} article${failed !== 1 ? 's' : ''} failed. See error details below.`;
    }
  }
  /**
   * Initialize all required services
   */
  private async initializeServices(config: MigrationConfig): Promise<void> {
    this.progress.currentOperation = 'initializing';
    this.addAuditLog('info', 'Initializing services');

    const credentialStore = new CredentialStore();
    
    // Initialize authentication manager
    const authManager = new AuthenticationManager();
    
    // Initialize services
    this.articleFetcher = new ArticleFetcherService(authManager);
    this.hierarchyManager = new HierarchyManagerService();
    
    // Initialize SharePoint services if enabled
    if (config.sharePointUpload.enabled) {
      const sharePointAuthProvider = new SharePointAuthProvider(credentialStore);
      this.sharePointUploader = new SharePointUploaderService(
        sharePointAuthProvider,
        this.hierarchyManager
      );
      this.addAuditLog('info', 'SharePoint uploader initialized');
    }
    
    // Initialize local export service if enabled
    if (config.localExport.enabled) {
      this.localExportService = new LocalExportService(config.localExport);
      this.addAuditLog('info', `Local export service initialized with path: ${config.localExport.exportPath}`);
    }
    
    // Initialize content converter
    this.contentConverter = new ContentConverterService();

    this.addAuditLog('info', 'Services initialized successfully');
  }

  /**
   * Create folder structure in SharePoint
   */
  private async createFolderStructure(articleIds: string[]): Promise<void> {
    if (!this.articleFetcher) {
      throw new Error('Services not initialized');
    }
    
    // Only create SharePoint folder structure if SharePoint upload is enabled
    if (!this.migrationConfig?.sharePointUpload.enabled || !this.sharePointUploader) {
      this.addAuditLog('info', 'SharePoint upload disabled, skipping folder structure creation');
      return;
    }

    this.progress.currentOperation = 'creating_folders';
    this.addAuditLog('info', 'Creating folder structure in SharePoint');

    try {
      // Fetch article metadata to determine folder structure
      const hierarchy = await this.articleFetcher.fetchAllArticles('Quinn');
      
      // Build folder structure from hierarchy
      const folderStructure = this.buildFolderStructure(hierarchy.categories);
      
      // Create folders in SharePoint
      await this.sharePointUploader.createFolderStructure(folderStructure);

      this.addAuditLog('info', 'Folder structure created successfully');
    } catch (error) {
      // Error isolation - SharePoint folder creation failure doesn't prevent local export (Requirement 5.6)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      // If local export is enabled, log warning and continue with local export
      if (this.migrationConfig?.localExport.enabled) {
        this.addAuditLog('warning', `SharePoint folder structure creation failed: ${errorMessage}. Local export will continue.`, undefined, error);
        
        // Mark SharePoint upload as having issues but don't throw - allow migration to continue
        if (this.progress.sharePointUpload) {
          this.progress.sharePointUpload.hasAuthError = true;
        }
      } else {
        // If local export is not enabled and SharePoint fails, the migration should fail
        this.addAuditLog('error', `SharePoint folder structure creation failed: ${errorMessage}`, undefined, error);
        throw error;
      }
    }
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
      if (!this.articleFetcher || !this.contentConverter) {
        throw new Error('Services not initialized');
      }
      
      if (!this.migrationConfig) {
        throw new Error('Migration configuration not set');
      }

      this.addAuditLog('info', `Processing article ${articleId}`, articleId);

      // Fetch article content
      const article = await this.articleFetcher.fetchArticleContent(articleId);

      // Convert to markdown ONCE (content conversion efficiency - Requirement 5.4)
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

      // Determine hierarchy for folder structure
      const hierarchy = [article.metadata.category, article.metadata.section].filter(Boolean);

      // Track operation results
      let localExportSuccess = false;
      let sharePointUploadSuccess = false;

      // Perform local export if enabled (Requirements 5.1, 5.2)
      if (this.migrationConfig.localExport.enabled && this.localExportService) {
        try {
          if (this.progress.localExport) {
            this.progress.localExport.currentOperation = `Exporting ${article.title}`;
          }
          
          // Emit progress event to show current file being exported
          this.emit('progress', this.getProgress());
          
          const exportResult = await this.localExportService.exportArticle(
            {
              id: article.id,
              title: article.title,
              content: markdown,
              format: this.migrationConfig.localExport.fileFormat
            },
            hierarchy
          );

          if (exportResult.success) {
            localExportSuccess = true;
            if (this.progress.localExport) {
              this.progress.localExport.successful++;
              this.progress.localExport.currentOperation = undefined;
            }
            this.addAuditLog('info', `Article ${articleId} exported successfully to ${exportResult.filePath}`, articleId);
            
            // Emit progress event after successful export
            this.emit('progress', this.getProgress());
          } else {
            if (this.progress.localExport) {
              this.progress.localExport.failed++;
              this.progress.localExport.currentOperation = undefined;
              this.progress.localExport.errors.push({
                articleId,
                articleTitle: article.title,
                errorCode: exportResult.error?.code || 'EXPORT_FAILED',
                errorMessage: exportResult.error?.message || 'Export failed',
                filePath: exportResult.filePath,
                timestamp: exportResult.timestamp,
                recoverable: true
              });
            }
            this.addAuditLog('error', `Article ${articleId} export failed: ${exportResult.error?.message}`, articleId);
            
            // Emit progress event after failed export
            this.emit('progress', this.getProgress());
          }
        } catch (error) {
          // Error isolation - local export failure doesn't prevent SharePoint upload (Requirement 5.5)
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          if (this.progress.localExport) {
            this.progress.localExport.failed++;
            this.progress.localExport.currentOperation = undefined;
            this.progress.localExport.errors.push({
              articleId,
              articleTitle: article.title,
              errorCode: 'EXPORT_ERROR',
              errorMessage,
              timestamp: new Date(),
              recoverable: true
            });
          }
          this.addAuditLog('error', `Article ${articleId} export error: ${errorMessage}`, articleId, error);
          
          // Emit progress event after export error
          this.emit('progress', this.getProgress());
        }
      }

      // Perform SharePoint upload if enabled (Requirements 5.1, 5.3)
      if (this.migrationConfig.sharePointUpload.enabled && this.sharePointUploader) {
        // Skip SharePoint upload if authentication failed during folder structure creation
        if (this.progress.sharePointUpload?.hasAuthError) {
          this.progress.failedUploads++;
          if (this.progress.sharePointUpload) {
            this.progress.sharePointUpload.failed++;
          }
          this.failedArticleIds.push(articleId);
          this.addAuditLog('warning', `Article ${articleId} SharePoint upload skipped due to authentication failure`, articleId);
          
          // Emit progress event after skipping SharePoint upload
          this.emit('progress', this.getProgress());
        } else {
          try {
            if (this.progress.sharePointUpload) {
              this.progress.sharePointUpload.currentOperation = `Uploading ${article.title}`;
            }
            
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
              sharePointUploadSuccess = true;
              this.progress.successfulUploads++;
              if (this.progress.sharePointUpload) {
                this.progress.sharePointUpload.successful++;
              }
              this.addAuditLog('info', `Article ${articleId} uploaded successfully`, articleId);
            } else {
              this.progress.failedUploads++;
              if (this.progress.sharePointUpload) {
                this.progress.sharePointUpload.failed++;
              }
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
            // Error isolation - SharePoint upload failure doesn't affect local export (Requirement 5.6)
            this.progress.failedUploads++;
            if (this.progress.sharePointUpload) {
              this.progress.sharePointUpload.failed++;
            }
            this.failedArticleIds.push(articleId);
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.progress.errors.push({
              code: 'UPLOAD_ERROR',
              articleId,
              articleTitle: article.title,
              errorType: 'upload',
              message: errorMessage,
              timestamp: new Date(),
              retryable: true,
            });
            this.addAuditLog('error', `Article ${articleId} upload error: ${errorMessage}`, articleId, error);
          }
        }
      }

      // Log overall result
      const operations = [];
      if (this.migrationConfig.localExport.enabled) {
        operations.push(`export: ${localExportSuccess ? 'success' : 'failed'}`);
      }
      if (this.migrationConfig.sharePointUpload.enabled) {
        operations.push(`upload: ${sharePointUploadSuccess ? 'success' : 'failed'}`);
      }
      this.addAuditLog('info', `Article ${articleId} processing complete - ${operations.join(', ')}`, articleId);
      
    } catch (error) {
      // Handle unexpected errors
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
