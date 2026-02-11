/**
 * Tests for MigrationPage component
 * Validates complete migration workflow integration
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MigrationPage } from './MigrationPage';
import { useArticles } from '../hooks/useArticles';
import { useMigration } from '../hooks/useMigration';

// Mock hooks
jest.mock('../hooks/useArticles');
jest.mock('../hooks/useMigration');

// Mock components
jest.mock('../components/SelectionManager', () => ({
  SelectionManager: ({ onSelectionChange }: any) => (
    <div data-testid="selection-manager">
      <button onClick={() => onSelectionChange(new Set(['article-1', 'article-2']))}>
        Select Articles
      </button>
    </div>
  ),
}));

jest.mock('../components/ProgressDisplay', () => ({
  ProgressDisplay: ({ progress, onCancel }: any) => (
    <div data-testid="progress-display">
      <div>Progress: {progress.processedArticles}/{progress.totalArticles}</div>
      {onCancel && <button onClick={onCancel}>Cancel</button>}
    </div>
  ),
}));

jest.mock('../components/ErrorList', () => ({
  ErrorList: ({ errors, onRetry }: any) => (
    <div data-testid="error-list">
      <div>Errors: {errors.length}</div>
      {onRetry && <button onClick={onRetry}>Retry</button>}
    </div>
  ),
}));

jest.mock('../components/MigrationSummary', () => ({
  MigrationSummary: ({ totalArticles, successfulUploads, failedUploads }: any) => (
    <div data-testid="migration-summary">
      <div>Total: {totalArticles}</div>
      <div>Success: {successfulUploads}</div>
      <div>Failed: {failedUploads}</div>
    </div>
  ),
}));

describe('MigrationPage', () => {
  const mockArticles = {
    knowledgeBaseName: 'Quinn',
    totalArticles: 10,
    categories: [
      {
        id: 'cat-1',
        title: 'Category 1',
        type: 'category' as const,
        children: [],
        metadata: {
          createdAt: new Date(),
          updatedAt: new Date(),
          author: 'Test',
          locale: 'en-us',
          url: 'http://test.com',
        },
        selected: false,
        expanded: false,
      },
    ],
    flatMap: new Map(),
    lastUpdated: new Date(),
  };

  const mockProgress = {
    totalArticles: 2,
    processedArticles: 1,
    successfulUploads: 1,
    failedUploads: 0,
    currentOperation: 'Uploading article 2',
    errors: [],
    startTime: new Date(),
  };

  const mockUseArticles = useArticles as jest.MockedFunction<typeof useArticles>;
  const mockUseMigration = useMigration as jest.MockedFunction<typeof useMigration>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Article Loading', () => {
    it('should show loading state while fetching articles', () => {
      mockUseArticles.mockReturnValue({
        articles: null,
        loading: true,
        error: null,
        fetchArticles: jest.fn(),
        refresh: jest.fn(),
      });

      mockUseMigration.mockReturnValue({
        migrationId: null,
        progress: null,
        isActive: false,
        error: null,
        logs: [],
        startMigration: jest.fn(),
        cancelMigration: jest.fn(),
        retryFailedArticles: jest.fn(),
        refreshStatus: jest.fn(),
        reset: jest.fn(),
      });

      render(<MigrationPage />);
      expect(screen.getByText(/Loading articles from Zendesk/i)).toBeInTheDocument();
    });

    it('should show error state when article loading fails', () => {
      mockUseArticles.mockReturnValue({
        articles: null,
        loading: false,
        error: new Error('Failed to load articles'),
        fetchArticles: jest.fn(),
        refresh: jest.fn(),
      });

      mockUseMigration.mockReturnValue({
        migrationId: null,
        progress: null,
        isActive: false,
        error: null,
        logs: [],
        startMigration: jest.fn(),
        cancelMigration: jest.fn(),
        retryFailedArticles: jest.fn(),
        refreshStatus: jest.fn(),
        reset: jest.fn(),
      });

      render(<MigrationPage />);
      expect(screen.getByText(/Error Loading Articles/i)).toBeInTheDocument();
    });

    it('should show articles when loaded successfully', () => {
      mockUseArticles.mockReturnValue({
        articles: mockArticles,
        loading: false,
        error: null,
        fetchArticles: jest.fn(),
        refresh: jest.fn(),
      });

      mockUseMigration.mockReturnValue({
        migrationId: null,
        progress: null,
        isActive: false,
        error: null,
        logs: [],
        startMigration: jest.fn(),
        cancelMigration: jest.fn(),
        retryFailedArticles: jest.fn(),
        refreshStatus: jest.fn(),
        reset: jest.fn(),
      });

      render(<MigrationPage />);
      expect(screen.getByText(/Select Articles to Migrate/i)).toBeInTheDocument();
    });
  });

  describe('Article Selection', () => {
    beforeEach(() => {
      mockUseArticles.mockReturnValue({
        articles: mockArticles,
        loading: false,
        error: null,
        fetchArticles: jest.fn(),
        refresh: jest.fn(),
      });

      mockUseMigration.mockReturnValue({
        migrationId: null,
        progress: null,
        isActive: false,
        error: null,
        logs: [],
        startMigration: jest.fn(),
        cancelMigration: jest.fn(),
        retryFailedArticles: jest.fn(),
        refreshStatus: jest.fn(),
        reset: jest.fn(),
      });
    });

    it('should allow article selection', () => {
      render(<MigrationPage />);
      
      const selectButton = screen.getByText('Select Articles');
      fireEvent.click(selectButton);
      
      // Selection should be tracked
      expect(screen.getByTestId('selection-manager')).toBeInTheDocument();
    });

    it('should enable start migration button when articles are selected', async () => {
      render(<MigrationPage />);
      
      const selectButton = screen.getByText('Select Articles');
      fireEvent.click(selectButton);
      
      await waitFor(() => {
        const startButton = screen.getByText(/Start Migration/i);
        expect(startButton).not.toBeDisabled();
      });
    });
  });

  describe('Migration Workflow', () => {
    const mockStartMigration = jest.fn().mockResolvedValue(undefined);
    const mockCancelMigration = jest.fn().mockResolvedValue(undefined);
    const mockRetryFailedArticles = jest.fn().mockResolvedValue(undefined);
    const mockReset = jest.fn();

    it('should start migration when button is clicked', async () => {
      mockUseArticles.mockReturnValue({
        articles: mockArticles,
        loading: false,
        error: null,
        fetchArticles: jest.fn(),
        refresh: jest.fn(),
      });

      mockUseMigration.mockReturnValue({
        migrationId: null,
        progress: null,
        isActive: false,
        error: null,
        logs: [],
        startMigration: mockStartMigration,
        cancelMigration: mockCancelMigration,
        retryFailedArticles: mockRetryFailedArticles,
        refreshStatus: jest.fn(),
        reset: mockReset,
      });

      render(<MigrationPage />);
      
      // Select articles
      const selectButton = screen.getByText('Select Articles');
      fireEvent.click(selectButton);
      
      // Start migration
      await waitFor(() => {
        const startButton = screen.getByText(/Start Migration/i);
        fireEvent.click(startButton);
      });
      
      expect(mockStartMigration).toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    it('should handle migration errors gracefully', () => {
      mockUseArticles.mockReturnValue({
        articles: mockArticles,
        loading: false,
        error: null,
        fetchArticles: jest.fn(),
        refresh: jest.fn(),
      });

      const migrationError = new Error('Migration failed');
      mockUseMigration.mockReturnValue({
        migrationId: 'test-migration-id',
        progress: mockProgress,
        isActive: false,
        error: migrationError,
        logs: [],
        startMigration: jest.fn(),
        cancelMigration: jest.fn(),
        retryFailedArticles: jest.fn(),
        refreshStatus: jest.fn(),
        reset: jest.fn(),
      });

      render(<MigrationPage />);
      
      // Component should render without crashing
      expect(screen.getByText(/Select Articles to Migrate/i)).toBeInTheDocument();
    });
  });

  describe('Migration Summary', () => {
    it('should render migration options', () => {
      mockUseArticles.mockReturnValue({
        articles: mockArticles,
        loading: false,
        error: null,
        fetchArticles: jest.fn(),
        refresh: jest.fn(),
      });

      mockUseMigration.mockReturnValue({
        migrationId: null,
        progress: null,
        isActive: false,
        error: null,
        logs: [],
        startMigration: jest.fn(),
        cancelMigration: jest.fn(),
        retryFailedArticles: jest.fn(),
        refreshStatus: jest.fn(),
        reset: jest.fn(),
      });

      render(<MigrationPage />);
      
      // Should show migration options
      expect(screen.getByText(/Migration Options/i)).toBeInTheDocument();
      expect(screen.getByText(/Verify upload integrity/i)).toBeInTheDocument();
    });
  });

  describe('Cleanup', () => {
    it('should cleanup on unmount', () => {
      const mockCancel = jest.fn().mockResolvedValue(undefined);
      
      mockUseArticles.mockReturnValue({
        articles: mockArticles,
        loading: false,
        error: null,
        fetchArticles: jest.fn(),
        refresh: jest.fn(),
      });

      mockUseMigration.mockReturnValue({
        migrationId: 'test-migration-id',
        progress: mockProgress,
        isActive: true,
        error: null,
        logs: [],
        startMigration: jest.fn(),
        cancelMigration: mockCancel,
        retryFailedArticles: jest.fn(),
        refreshStatus: jest.fn(),
        reset: jest.fn(),
      });

      const { unmount } = render(<MigrationPage />);
      unmount();
      
      // Should cancel active migration on unmount
      expect(mockCancel).toHaveBeenCalled();
    });
  });
});
