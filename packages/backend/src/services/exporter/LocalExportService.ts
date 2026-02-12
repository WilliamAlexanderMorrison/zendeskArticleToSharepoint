import { promises as fs } from 'fs';
import * as path from 'path';

/**
 * Structured log entry for export operations
 */
export interface ExportLogEntry {
  timestamp: Date;
  level: 'info' | 'warning' | 'error';
  operation: string;
  message: string;
  articleId?: string;
  filePath?: string;
  errorCode?: string;
  details?: any;
}

/**
 * Logger for export operations
 */
class ExportLogger {
  private logs: ExportLogEntry[] = [];

  log(
    level: 'info' | 'warning' | 'error',
    operation: string,
    message: string,
    context?: {
      articleId?: string;
      filePath?: string;
      errorCode?: string;
      details?: any;
    }
  ): void {
    const entry: ExportLogEntry = {
      timestamp: new Date(),
      level,
      operation,
      message,
      ...context
    };
    this.logs.push(entry);

    // Also log to console for immediate visibility
    const logMessage = `[${entry.timestamp.toISOString()}] [${level.toUpperCase()}] [${operation}] ${message}`;
    if (level === 'error') {
      console.error(logMessage, context?.details || '');
    } else if (level === 'warning') {
      console.warn(logMessage);
    } else {
      console.log(logMessage);
    }
  }

  getLogs(): ExportLogEntry[] {
    return [...this.logs];
  }

  getErrorLogs(): ExportLogEntry[] {
    return this.logs.filter(log => log.level === 'error');
  }

  clearLogs(): void {
    this.logs = [];
  }
}

/**
 * Configuration for local file export operations
 */
export interface ExportConfiguration {
  enabled: boolean;
  exportPath: string;
  fileFormat: 'html' | 'markdown';
  overwriteExisting: boolean;
  validateAfterWrite: boolean;
}

/**
 * Result of a single article export operation
 */
export interface ExportResult {
  success: boolean;
  filePath?: string;
  fileSize?: number;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  timestamp: Date;
}

/**
 * Result of directory validation
 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Result of disk space check
 */
export interface SpaceCheckResult {
  available: number;
  required: number;
  sufficient: boolean;
  percentageAvailable: number;
}

/**
 * Article content structure for export
 */
export interface ArticleContent {
  id: string;
  title: string;
  content: string;
  format: 'html' | 'markdown';
}

/**
 * Failed export detail
 */
export interface FailedExportDetail {
  articleId: string;
  errorCode: string;
  errorMessage: string;
  timestamp: Date;
}

/**
 * Export summary report
 */
export interface ExportSummary {
  totalProcessed: number;
  successful: number;
  failed: number;
  exportPath: string;
  failedExports: FailedExportDetail[];
  timestamp: Date;
}

/**
 * Local Export Service
 * Handles all local file system export operations for migrated articles
 */
export class LocalExportService {
  private exportPath: string;
  private config: ExportConfiguration;
  private logger: ExportLogger;
  private failedArticleIds: Set<string>;

  constructor(config: ExportConfiguration) {
    this.config = config;
    this.exportPath = config.exportPath;
    this.logger = new ExportLogger();
    this.failedArticleIds = new Set();
    this.logger.log('info', 'initialization', `LocalExportService initialized with export path: ${config.exportPath}`);
  }

  /**
   * Export a single article to the local file system
   * @param article - Article content to export
   * @param hierarchy - Folder hierarchy (e.g., ['Category', 'Section'])
   * @param exportPath - Base export path (optional, uses config if not provided)
   * @returns Export result with success status and file details
   */
  async exportArticle(
    article: ArticleContent,
    hierarchy: string[],
    exportPath?: string
  ): Promise<ExportResult> {
    const basePath = exportPath || this.exportPath;
    const timestamp = new Date();

    this.logger.log('info', 'export_article', `Starting export for article: ${article.title}`, {
      articleId: article.id,
      filePath: basePath
    });

    try {
      // Create folder structure
      const folderPath = await this.createFolderStructure(hierarchy, basePath);
      this.logger.log('info', 'folder_creation', `Folder structure created: ${folderPath}`, {
        articleId: article.id,
        filePath: folderPath
      });

      // Generate sanitized filename
      const fileName = this.sanitizeFileName(article.title);
      const extension = article.format === 'html' ? '.html' : '.md';
      let filePath = path.join(folderPath, `${fileName}${extension}`);

      // Handle file conflicts if not overwriting
      if (!this.config.overwriteExisting) {
        const originalPath = filePath;
        filePath = await this.handleFileConflict(filePath);
        if (originalPath !== filePath) {
          this.logger.log('warning', 'file_conflict', `File conflict resolved: ${originalPath} -> ${filePath}`, {
            articleId: article.id,
            filePath
          });
        }
      }

      // Write file
      await fs.writeFile(filePath, article.content, 'utf-8');
      this.logger.log('info', 'file_write', `File written successfully: ${filePath}`, {
        articleId: article.id,
        filePath
      });

      // Verify write if configured
      if (this.config.validateAfterWrite) {
        const verified = await this.verifyFileWrite(
          filePath,
          Buffer.byteLength(article.content, 'utf-8')
        );
        if (!verified) {
          this.logger.log('error', 'verification_failed', `File write verification failed for: ${filePath}`, {
            articleId: article.id,
            filePath,
            errorCode: 'VERIFICATION_FAILED',
            details: { expectedSize: Buffer.byteLength(article.content, 'utf-8') }
          });
          return {
            success: false,
            error: {
              code: 'VERIFICATION_FAILED',
              message: 'File write verification failed',
              details: { filePath }
            },
            timestamp
          };
        }
        this.logger.log('info', 'verification_success', `File write verified: ${filePath}`, {
          articleId: article.id,
          filePath
        });
      }

      // Get file stats
      const stats = await fs.stat(filePath);

      this.logger.log('info', 'export_success', `Article exported successfully: ${article.title}`, {
        articleId: article.id,
        filePath,
        details: { fileSize: stats.size }
      });

      // Remove from failed list if it was there (successful retry)
      this.failedArticleIds.delete(article.id);

      return {
        success: true,
        filePath,
        fileSize: stats.size,
        timestamp
      };
    } catch (error: any) {
      // Track failed article ID
      this.failedArticleIds.add(article.id);
      
      this.logger.log('error', 'export_error', `Failed to export article: ${article.title} - ${error.message}`, {
        articleId: article.id,
        errorCode: error.code || 'EXPORT_ERROR',
        details: {
          message: error.message,
          stack: error.stack,
          code: error.code
        }
      });
      return {
        success: false,
        error: {
          code: error.code || 'EXPORT_ERROR',
          message: error.message || 'Failed to export article',
          details: error
        },
        timestamp
      };
    }
  }

  /**
   * Create hierarchical folder structure
   * @param hierarchy - Array of folder names (e.g., ['Category', 'Section'])
   * @param basePath - Base path where folders should be created
   * @returns Full path to the deepest folder
   */
  async createFolderStructure(
    hierarchy: string[],
    basePath: string
  ): Promise<string> {
    this.logger.log('info', 'create_folder_structure', `Creating folder structure: ${hierarchy.join('/')}`, {
      filePath: basePath,
      details: { hierarchy }
    });

    try {
      // Sanitize each folder name in the hierarchy
      const sanitizedHierarchy = hierarchy.map(folder => this.sanitizeFolderName(folder));

      // Build the full path
      const fullPath = path.join(basePath, ...sanitizedHierarchy);

      // Create folders recursively
      await fs.mkdir(fullPath, { recursive: true });

      this.logger.log('info', 'folder_structure_created', `Folder structure created successfully: ${fullPath}`, {
        filePath: fullPath
      });

      return fullPath;
    } catch (error: any) {
      this.logger.log('error', 'folder_creation_error', `Failed to create folder structure: ${error.message}`, {
        filePath: basePath,
        errorCode: error.code || 'FOLDER_CREATION_ERROR',
        details: {
          hierarchy,
          message: error.message,
          stack: error.stack,
          code: error.code
        }
      });
      throw error;
    }
  }

  /**
   * Sanitize a filename to be valid across Windows, macOS, and Linux
   * @param name - Original filename
   * @returns Sanitized filename
   */
  sanitizeFileName(name: string): string {
    if (!name || name.trim().length === 0) {
      return 'untitled';
    }

    let sanitized = name.trim();

    // Remove or replace invalid characters for Windows, macOS, and Linux
    // Invalid characters: < > : " / \ | ? *
    sanitized = sanitized.replace(/[<>:"/\\|?*]/g, '_');

    // Remove control characters (0x00-0x1F)
    sanitized = sanitized.replace(/[\x00-\x1F]/g, '');

    // Handle Windows reserved names (CON, PRN, AUX, NUL, COM1-9, LPT1-9)
    // Check both with and without extension
    const baseNameWithoutExt = sanitized.replace(/\.[^.]*$/, '');
    const reservedNames = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
    if (reservedNames.test(sanitized) || reservedNames.test(baseNameWithoutExt)) {
      sanitized = `_${sanitized}`;
    }

    // Remove trailing dots and spaces (Windows restriction)
    sanitized = sanitized.replace(/[. ]+$/, '');

    // Ensure the name is not empty after sanitization
    if (sanitized.length === 0) {
      return 'untitled';
    }

    // Limit length to 255 bytes (UTF-8) for macOS and Linux compatibility
    // Also limit to 255 characters for Windows
    while (Buffer.byteLength(sanitized, 'utf-8') > 255 || sanitized.length > 255) {
      // Trim from the end
      sanitized = sanitized.substring(0, sanitized.length - 1);
    }

    // Ensure we didn't create an empty string
    if (sanitized.length === 0) {
      return 'untitled';
    }

    return sanitized;
  }

  /**
   * Sanitize a folder name to be valid across Windows, macOS, and Linux
   * @param name - Original folder name
   * @returns Sanitized folder name
   */
  sanitizeFolderName(name: string): string {
    // Use the same sanitization logic as filenames
    return this.sanitizeFileName(name);
  }

  /**
   * Handle file name conflicts by appending a unique identifier
   * @param filePath - Original file path
   * @returns Unique file path that doesn't conflict
   */
  async handleFileConflict(filePath: string): Promise<string> {
    try {
      await fs.access(filePath);
      // File exists, need to generate unique name
      const dir = path.dirname(filePath);
      const ext = path.extname(filePath);
      const base = path.basename(filePath, ext);

      let counter = 1;
      let newPath = path.join(dir, `${base}_${counter}${ext}`);

      while (true) {
        try {
          await fs.access(newPath);
          counter++;
          newPath = path.join(dir, `${base}_${counter}${ext}`);
        } catch {
          // File doesn't exist, we can use this path
          return newPath;
        }
      }
    } catch {
      // File doesn't exist, return original path
      return filePath;
    }
  }

  /**
   * Verify that a file was written successfully
   * @param filePath - Path to the file to verify
   * @param expectedSize - Expected file size in bytes
   * @returns True if verification passed, false otherwise
   */
  async verifyFileWrite(filePath: string, expectedSize: number): Promise<boolean> {
    try {
      // Check if file exists
      await fs.access(filePath);

      // Check file size
      const stats = await fs.stat(filePath);
      return stats.size === expectedSize;
    } catch {
      return false;
    }
  }

  /**
   * Validate export path before starting export
   * @param exportPath - Path to validate
   * @returns Validation result
   */
  async validateExportPath(exportPath: string): Promise<ValidationResult> {
    this.logger.log('info', 'validate_export_path', `Validating export path: ${exportPath}`, {
      filePath: exportPath
    });

    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      // Check if path exists
      await fs.access(exportPath);

      // Check if it's a directory
      const stats = await fs.stat(exportPath);
      if (!stats.isDirectory()) {
        const error = 'Export path must be a directory';
        errors.push(error);
        this.logger.log('error', 'validation_failed', error, {
          filePath: exportPath,
          errorCode: 'NOT_A_DIRECTORY'
        });
      }

      // Check write permissions by attempting to create a test file
      const testFile = path.join(exportPath, `.test_${Date.now()}`);
      try {
        await fs.writeFile(testFile, 'test', 'utf-8');
        await fs.unlink(testFile);
        this.logger.log('info', 'write_permission_check', `Write permission verified for: ${exportPath}`, {
          filePath: exportPath
        });
      } catch (error: any) {
        const errorMsg = `No write permission: ${error.message}`;
        errors.push(errorMsg);
        this.logger.log('error', 'validation_failed', errorMsg, {
          filePath: exportPath,
          errorCode: 'NO_WRITE_PERMISSION',
          details: error
        });
      }
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        const errorMsg = 'Export path does not exist';
        errors.push(errorMsg);
        this.logger.log('error', 'validation_failed', errorMsg, {
          filePath: exportPath,
          errorCode: 'ENOENT'
        });
      } else {
        const errorMsg = `Cannot access export path: ${error.message}`;
        errors.push(errorMsg);
        this.logger.log('error', 'validation_failed', errorMsg, {
          filePath: exportPath,
          errorCode: error.code || 'ACCESS_ERROR',
          details: error
        });
      }
    }

    const result = {
      valid: errors.length === 0,
      errors,
      warnings
    };

    if (result.valid) {
      this.logger.log('info', 'validation_success', `Export path validation successful: ${exportPath}`, {
        filePath: exportPath
      });
    } else {
      this.logger.log('error', 'validation_failed', `Export path validation failed: ${exportPath}`, {
        filePath: exportPath,
        details: { errors, warnings }
      });
    }

    return result;
  }

  /**
   * Update export configuration
   * @param config - New configuration
   */
  updateConfig(config: Partial<ExportConfiguration>): void {
    this.config = { ...this.config, ...config };
    if (config.exportPath) {
      this.exportPath = config.exportPath;
    }
  }

  /**
   * Get current configuration
   * @returns Current export configuration
   */
  getConfig(): ExportConfiguration {
    return { ...this.config };
  }

  /**
   * Get all export logs
   * @returns Array of log entries
   */
  getLogs(): ExportLogEntry[] {
    return this.logger.getLogs();
  }

  /**
   * Get error logs only
   * @returns Array of error log entries
   */
  getErrorLogs(): ExportLogEntry[] {
    return this.logger.getErrorLogs();
  }

  /**
   * Clear all logs
   */
  clearLogs(): void {
    this.logger.clearLogs();
  }

  /**
   * Get export summary report
   * @returns Summary of export operations
   */
  getExportSummary(): ExportSummary {
    const logs = this.logger.getLogs();
    const errorLogs = this.logger.getErrorLogs();

    // Count successful and failed exports
    const exportLogs = logs.filter(log => log.operation === 'export_success' || log.operation === 'export_error');
    const successfulExports = exportLogs.filter(log => log.operation === 'export_success').length;
    const failedExports = exportLogs.filter(log => log.operation === 'export_error').length;

    // Extract failed export details
    const failedExportDetails = errorLogs
      .filter(log => log.operation === 'export_error')
      .map(log => ({
        articleId: log.articleId || 'unknown',
        errorCode: log.errorCode || 'UNKNOWN_ERROR',
        errorMessage: log.message,
        timestamp: log.timestamp
      }));

    return {
      totalProcessed: successfulExports + failedExports,
      successful: successfulExports,
      failed: failedExports,
      exportPath: this.exportPath,
      failedExports: failedExportDetails,
      timestamp: new Date()
    };
  }

  /**
   * Get list of failed article IDs
   * @returns Array of article IDs that failed to export
   */
  getFailedArticleIds(): string[] {
    return Array.from(this.failedArticleIds);
  }

  /**
   * Clear failed article IDs list
   */
  clearFailedArticleIds(): void {
    this.failedArticleIds.clear();
  }

  /**
   * Check if there are any failed exports
   * @returns True if there are failed exports
   */
  hasFailedExports(): boolean {
    return this.failedArticleIds.size > 0;
  }
}
