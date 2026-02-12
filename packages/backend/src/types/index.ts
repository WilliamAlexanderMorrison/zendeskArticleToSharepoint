/**
 * Core TypeScript interfaces and types for Zendesk to SharePoint migration
 * Based on the design document data models
 */

// ============================================================================
// Core Data Structures
// ============================================================================

export interface ArticleNode {
  id: string;
  title: string;
  type: 'category' | 'section' | 'article';
  parentId?: string;
  children: ArticleNode[];
  metadata: {
    createdAt: Date;
    updatedAt: Date;
    author: string;
    locale: string;
    url: string;
  };
  content?: string; // Only populated for articles
  selected: boolean;
  expanded: boolean;
}

export interface ArticleHierarchy {
  knowledgeBaseName: string;
  totalArticles: number;
  categories: ArticleNode[];
  flatMap: Map<string, ArticleNode>; // For quick lookups
  lastUpdated: Date;
}

export interface MigrationProgress {
  totalArticles: number;
  processedArticles: number;
  successfulUploads: number;
  failedUploads: number;
  currentOperation: string;
  errors: MigrationErrorInfo[];
  startTime: Date;
  estimatedCompletion?: Date;
  localExport?: {
    enabled: boolean;
    successful: number;
    failed: number;
    currentOperation?: string;
    errors: ExportError[];
  };
  sharePointUpload?: {
    enabled: boolean;
    successful: number;
    failed: number;
    currentOperation?: string;
    hasAuthError?: boolean;
  };
}

export interface ExportError {
  articleId: string;
  articleTitle: string;
  errorCode: string;
  errorMessage: string;
  filePath?: string;
  timestamp: Date;
  recoverable: boolean;
}

export interface MigrationErrorInfo {
  code: string;
  articleId: string;
  articleTitle: string;
  errorType: 'fetch' | 'conversion' | 'upload' | 'validation';
  message: string;
  details?: any;
  timestamp: Date;
  retryable: boolean;
}

export interface SharePointFileMetadata {
  originalId: string;
  title: string;
  author: string;
  createdDate: Date;
  modifiedDate: Date;
  sourceUrl: string;
  category: string;
  section: string;
  tags: string[];
}

// ============================================================================
// API Response Models
// ============================================================================

export interface ZendeskArticleResponse {
  articles: {
    id: number;
    title: string;
    body: string;
    section_id: number;
    created_at: string;
    updated_at: string;
    author_id: number;
    html_url: string;
    locale: string;
  }[];
  sections: {
    id: number;
    name: string;
    category_id: number;
    position: number;
  }[];
  categories: {
    id: number;
    name: string;
    position: number;
  }[];
}

export interface SharePointUploadResponse {
  success: boolean;
  fileUrl?: string;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  metadata: {
    size: number;
    checksum: string;
    uploadTime: Date;
  };
}

// ============================================================================
// Service Interfaces
// ============================================================================

export interface ArticleFetcher {
  fetchAllArticles(knowledgeBaseName: string): Promise<ArticleHierarchy>;
  fetchArticleContent(articleId: string): Promise<ArticleContent>;
  buildHierarchy(articles: ZendeskArticleResponse): ArticleHierarchy;
}

export interface ContentConverter {
  convertToMarkdown(htmlContent: string, metadata: ArticleMetadata): Promise<string>;
  addMetadataAnnotations(content: string, metadata: ArticleMetadata): string;
  validateMarkdown(content: string): ValidationResult;
}

export interface SharePointUploader {
  uploadFile(filePath: string, content: string, metadata: FileMetadata): Promise<UploadResult>;
  createFolderStructure(hierarchy: FolderStructure): Promise<void>;
  verifyUpload(filePath: string, checksum: string): Promise<boolean>;
}

export interface HierarchyManager {
  mapZendeskToSharePoint(zendeskPath: string): string;
  createFolderPath(hierarchy: string[]): Promise<string>;
  sanitizeFolderName(name: string): string;
}

export interface AuthenticationManager {
  authenticateZendesk(credentials: ZendeskCredentials): Promise<AuthResult>;
  authenticateSharePoint(credentials: SharePointCredentials): Promise<AuthResult>;
  refreshToken(service: 'zendesk' | 'sharepoint'): Promise<string>;
  isAuthenticated(service: 'zendesk' | 'sharepoint'): boolean;
}

// ============================================================================
// Supporting Types
// ============================================================================

export interface ArticleContent {
  id: string;
  title: string;
  htmlContent: string;
  metadata: ArticleMetadata;
}

export interface ArticleMetadata {
  articleId?: string; // Optional for backward compatibility
  id: string;
  title: string;
  author: string;
  createdAt: Date;
  updatedAt: Date;
  category: string;
  section: string;
  locale: string;
  sourceUrl: string;
  tags: string[];
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface UploadResult {
  success: boolean;
  fileUrl?: string;
  error?: string;
  checksum: string;
  uploadTime: Date;
}

export interface FileMetadata {
  originalPath: string;
  destinationPath: string;
  size: number;
  checksum: string;
  contentType: string;
}

export interface FolderStructure {
  path: string;
  name: string;
  children: FolderStructure[];
}

export interface ZendeskCredentials {
  subdomain: string;
  email: string;
  apiToken: string;
}

export interface SharePointCredentials {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  siteUrl: string;
  libraryName: string;
}

export interface AuthResult {
  success: boolean;
  token?: string;
  expiresAt?: Date;
  error?: string;
}

// ============================================================================
// Configuration Types
// ============================================================================

export interface AppConfig {
  server: {
    port: number;
    host: string;
    corsOrigins: string[];
  };
  zendesk: {
    subdomain: string;
    email: string;
    apiToken: string;
    knowledgeBaseName: string;
    rateLimitDelay: number;
    maxRetries: number;
  };
  sharepoint: {
    tenantId: string;
    clientId: string;
    clientSecret: string;
    siteUrl: string;
    libraryName: string;
    batchSize: number;
    concurrency: number;
  };
  migration: {
    tempDirectory: string;
    maxFileSize: number;
    supportedLocales: string[];
    cleanupAfterMigration: boolean;
  };
}

// ============================================================================
// Export Configuration Types
// ============================================================================

export interface ExportConfiguration {
  enabled: boolean;
  exportPath: string;
  fileFormat: 'html' | 'markdown';
  overwriteExisting: boolean;
  validateAfterWrite: boolean;
}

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

export interface FailedExportDetail {
  articleId: string;
  errorCode: string;
  errorMessage: string;
  timestamp: Date;
}

export interface ExportSummary {
  totalProcessed: number;
  successful: number;
  failed: number;
  exportPath: string;
  failedExports: FailedExportDetail[];
  timestamp: Date;
}

// ============================================================================
// API Request/Response Types
// ============================================================================

export interface MigrationConfig {
  selectedArticles: string[];
  sharePointUpload: {
    enabled: boolean;
    siteUrl?: string;
    libraryName?: string;
    credentials?: SharePointCredentials;
  };
  localExport: ExportConfiguration;
  options?: {
    verifyIntegrity?: boolean;
    maxRetries?: number;
    batchSize?: number;
  };
}

export interface MigrationRequest {
  selectedArticleIds: string[];
  options: {
    preserveHierarchy: boolean;
    includeMetadata: boolean;
    overwriteExisting: boolean;
  };
}

export interface MigrationResponse {
  migrationId: string;
  status: 'started' | 'in_progress' | 'completed' | 'failed';
  progress: MigrationProgress;
}

export interface ArticleListResponse {
  hierarchy: ArticleHierarchy;
  totalCount: number;
  lastUpdated: Date;
}

// ============================================================================
// Error Types
// ============================================================================

export class MigrationError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: any;

  constructor(
    message: string,
    code: string,
    details?: any,
    statusCode: number = 500
  ) {
    super(message);
    this.name = 'MigrationError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class AuthenticationError extends Error {
  public readonly service: 'zendesk' | 'sharepoint';
  public readonly details?: any;

  constructor(
    message: string,
    service: 'zendesk' | 'sharepoint',
    details?: any
  ) {
    super(message);
    this.name = 'AuthenticationError';
    this.service = service;
    this.details = details;
  }
}

export class ValidationError extends Error {
  constructor(
    message: string,
    public readonly field: string,
    public readonly value?: any
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}