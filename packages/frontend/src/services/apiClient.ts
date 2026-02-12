/**
 * API Client for communicating with the backend
 * Handles all HTTP requests to the migration backend
 */

import { ArticleHierarchy, MigrationProgress, MigrationError } from '../types';

// Default API base URL - can be overridden in constructor
const getDefaultApiBaseUrl = (): string => {
  // Check if running in Vite environment
  if (typeof window !== 'undefined' && (window as any).__VITE_API_BASE_URL__) {
    return (window as any).__VITE_API_BASE_URL__;
  }
  // Default fallback
  return 'http://localhost:3001/api';
};

const DEFAULT_API_BASE_URL = getDefaultApiBaseUrl();

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

interface MigrationStartResponse {
  migrationId: string;
  status: string;
  totalArticles: number;
}

interface ArticlesResponse {
  knowledgeBaseName: string;
  totalArticles: number;
  categories: any[];
  lastUpdated: string;
}

export class ApiClient {
  private baseUrl: string;

  constructor(baseUrl?: string) {
    // Use provided baseUrl, or try to get from environment, or use default
    if (baseUrl) {
      this.baseUrl = baseUrl;
    } else {
      this.baseUrl = DEFAULT_API_BASE_URL;
    }
    console.log('ApiClient initialized with baseUrl:', this.baseUrl);
  }

  /**
   * Fetch all articles from Zendesk
   */
  async fetchArticles(knowledgeBase: string = 'Quinn'): Promise<ArticleHierarchy> {
    const response = await fetch(`${this.baseUrl}/articles?knowledgeBase=${knowledgeBase}`);
    
    if (!response.ok) {
      throw new Error(`Failed to fetch articles: ${response.statusText}`);
    }

    const result: ApiResponse<ArticlesResponse> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.error || 'Failed to fetch articles');
    }

    // Transform API response to ArticleHierarchy
    return {
      knowledgeBaseName: result.data.knowledgeBaseName,
      totalArticles: result.data.totalArticles,
      categories: this.transformArticleNodes(result.data.categories),
      flatMap: new Map(),
      lastUpdated: new Date(result.data.lastUpdated),
    };
  }

  /**
   * Start a new migration
   */
  async startMigration(
    config: {
      selectedArticles: string[];
      sharePointUpload: {
        enabled: boolean;
      };
      localExport: {
        enabled: boolean;
        path?: string;
      };
      options?: {
        verifyIntegrity?: boolean;
        maxRetries?: number;
        batchSize?: number;
      };
    }
  ): Promise<MigrationStartResponse> {
    const response = await fetch(`${this.baseUrl}/migration/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        config,
      }),
    });

    if (!response.ok) {
      throw new Error(`Failed to start migration: ${response.statusText}`);
    }

    const result: ApiResponse<MigrationStartResponse> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.error || 'Failed to start migration');
    }

    return result.data;
  }

  /**
   * Get migration status and progress
   */
  async getMigrationStatus(migrationId: string): Promise<MigrationProgress> {
    const response = await fetch(`${this.baseUrl}/migration/${migrationId}/status`);
    
    if (!response.ok) {
      throw new Error(`Failed to get migration status: ${response.statusText}`);
    }

    const result: ApiResponse<MigrationProgress> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.error || 'Failed to get migration status');
    }

    return result.data;
  }

  /**
   * Cancel an ongoing migration
   */
  async cancelMigration(migrationId: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/migration/${migrationId}/cancel`, {
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error(`Failed to cancel migration: ${response.statusText}`);
    }

    const result: ApiResponse<void> = await response.json();
    
    if (!result.success) {
      throw new Error(result.error || 'Failed to cancel migration');
    }
  }

  /**
   * Retry failed articles
   */
  async retryFailedArticles(migrationId: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/migration/${migrationId}/retry`, {
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error(`Failed to retry migration: ${response.statusText}`);
    }

    const result: ApiResponse<void> = await response.json();
    
    if (!result.success) {
      throw new Error(result.error || 'Failed to retry migration');
    }
  }

  /**
   * Get migration audit logs
   */
  async getMigrationLogs(migrationId: string): Promise<any[]> {
    const response = await fetch(`${this.baseUrl}/migration/${migrationId}/logs`);
    
    if (!response.ok) {
      throw new Error(`Failed to get migration logs: ${response.statusText}`);
    }

    const result: ApiResponse<any[]> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.error || 'Failed to get migration logs');
    }

    return result.data;
  }

  /**
   * Delete completed migration
   */
  async deleteMigration(migrationId: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/migration/${migrationId}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error(`Failed to delete migration: ${response.statusText}`);
    }

    const result: ApiResponse<void> = await response.json();
    
    if (!result.success) {
      throw new Error(result.error || 'Failed to delete migration');
    }
  }

  /**
   * Transform article nodes from API response
   */
  private transformArticleNodes(nodes: any[]): any[] {
    return nodes.map(node => ({
      ...node,
      metadata: {
        ...node.metadata,
        createdAt: new Date(node.metadata.createdAt),
        updatedAt: new Date(node.metadata.updatedAt),
      },
      children: node.children ? this.transformArticleNodes(node.children) : [],
    }));
  }
}

// Export singleton instance
export const apiClient = new ApiClient();
