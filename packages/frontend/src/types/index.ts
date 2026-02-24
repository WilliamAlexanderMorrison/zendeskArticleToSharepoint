/**
 * Frontend TypeScript interfaces and types for Zendesk to SharePoint migration
 * Shared types between frontend and backend
 */

// ============================================================================
// Core Data Structures (Frontend-specific)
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
  content?: string;
  selected: boolean;
  expanded: boolean;
}

export interface ArticleHierarchy {
  knowledgeBaseName: string;
  totalArticles: number;
  categories: ArticleNode[];
  flatMap: Map<string, ArticleNode>;
  lastUpdated: Date;
}

export interface MigrationProgress {
  totalArticles: number;
  processedArticles: number;
  successfulUploads: number;
  failedUploads: number;
  currentOperation: string;
  errors: MigrationError[];
  startTime: Date;
  estimatedCompletion?: Date;
  localExport?: {
    enabled: boolean;
    successful: number;
    failed: number;
    currentOperation?: string;
    errors: any[];
  };
  sharePointUpload?: {
    enabled: boolean;
    successful: number;
    failed: number;
    currentOperation?: string;
    hasAuthError?: boolean;
  };
}

export interface MigrationError {
  articleId: string;
  articleTitle: string;
  errorType: 'fetch' | 'conversion' | 'upload' | 'validation' | 'export';
  message: string;
  details?: any;
  timestamp: Date;
  retryable: boolean;
  operation?: 'local-export' | 'sharepoint-upload';
}

// ============================================================================
// UI Component Props
// ============================================================================

export interface TreeProps {
  articles: ArticleNode[];
  selectedIds: Set<string>;
  onSelectionChange: (id: string, selected: boolean) => void;
  expandedNodes: Set<string>;
  onNodeToggle: (id: string) => void;
  loading?: boolean;
}

export interface TreeNodeProps {
  node: ArticleNode;
  level: number;
  selectedIds: Set<string>;
  expandedNodes: Set<string>;
  onSelectionChange: (id: string, selected: boolean) => void;
  onNodeToggle: (id: string) => void;
}

export interface ProgressDisplayProps {
  progress: MigrationProgress;
  onRetry?: (articleIds: string[]) => void;
  onCancel?: () => void;
}

export interface SelectionManagerProps {
  hierarchy: ArticleHierarchy;
  onSelectionChange: (selectedIds: Set<string>) => void;
  initialSelection?: Set<string>;
}

// ============================================================================
// API Client Types
// ============================================================================

export interface ApiClient {
  fetchArticles(): Promise<ArticleListResponse>;
  startMigration(request: MigrationRequest): Promise<MigrationResponse>;
  getMigrationProgress(migrationId: string): Promise<MigrationProgress>;
  retryFailedArticles(migrationId: string, articleIds: string[]): Promise<void>;
  cancelMigration(migrationId: string): Promise<void>;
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
// Application State Types
// ============================================================================

export interface AppState {
  articles: ArticleHierarchy | null;
  selectedArticles: Set<string>;
  expandedNodes: Set<string>;
  migration: {
    isActive: boolean;
    migrationId: string | null;
    progress: MigrationProgress | null;
  };
  ui: {
    loading: boolean;
    error: string | null;
    view: 'selection' | 'migration' | 'results';
  };
}

export interface SelectionState {
  selectedIds: Set<string>;
  partiallySelectedIds: Set<string>; // Parent nodes with some children selected
  totalSelected: number;
}

// ============================================================================
// WebSocket/SSE Types for Real-time Updates
// ============================================================================

export interface ProgressUpdate {
  type: 'progress';
  migrationId: string;
  progress: MigrationProgress;
}

export interface ErrorUpdate {
  type: 'error';
  migrationId: string;
  error: MigrationError;
}

export interface CompletionUpdate {
  type: 'completion';
  migrationId: string;
  summary: MigrationSummary;
}

export interface MigrationSummary {
  totalArticles: number;
  successfulUploads: number;
  failedUploads: number;
  duration: number; // in milliseconds
  errors: MigrationError[];
}

export type WebSocketMessage = ProgressUpdate | ErrorUpdate | CompletionUpdate;

// ============================================================================
// Form and Validation Types
// ============================================================================

export interface MigrationOptions {
  preserveHierarchy: boolean;
  includeMetadata: boolean;
  overwriteExisting: boolean;
}

export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

// ============================================================================
// Utility Types
// ============================================================================

export type LoadingState = 'idle' | 'loading' | 'success' | 'error';

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

// ============================================================================
// React Hook Types
// ============================================================================

export interface UseSelectionReturn {
  selectedIds: Set<string>;
  partiallySelectedIds: Set<string>;
  selectArticle: (id: string) => void;
  deselectArticle: (id: string) => void;
  toggleArticle: (id: string) => void;
  selectAll: () => void;
  deselectAll: () => void;
  isSelected: (id: string) => boolean;
  isPartiallySelected: (id: string) => boolean;
  totalSelected: number;
}

export interface UseTreeExpansionReturn {
  expandedNodes: Set<string>;
  expandNode: (id: string) => void;
  collapseNode: (id: string) => void;
  toggleNode: (id: string) => void;
  expandAll: () => void;
  collapseAll: () => void;
  isExpanded: (id: string) => boolean;
}

export interface UseMigrationReturn {
  startMigration: (selectedIds: string[], options: MigrationOptions) => Promise<void>;
  cancelMigration: () => Promise<void>;
  retryFailedArticles: (articleIds: string[]) => Promise<void>;
  progress: MigrationProgress | null;
  isActive: boolean;
  migrationId: string | null;
}

// ============================================================================
// Theme and Styling Types
// ============================================================================

export interface ThemeColors {
  primary: string;
  secondary: string;
  success: string;
  warning: string;
  error: string;
  background: string;
  surface: string;
  text: string;
  textSecondary: string;
  border: string;
}

export interface ComponentVariants {
  size: 'small' | 'medium' | 'large';
  variant: 'primary' | 'secondary' | 'outline' | 'ghost';
}