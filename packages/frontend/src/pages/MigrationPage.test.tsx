/**
 * Tests for MigrationPage component
 * Validates complete migration workflow integration
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MigrationPage } from './MigrationPage';
import { useArticles } from '../hooks/useArticles';
import { useMigration } from '../hooks/useMigration';

// Mock apiClient to avoid import.meta issues
jest.mock('../services/apiClient', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));

// Mock websocketClient to avoid import.meta issues
jest.mock('../services/websocketClient', () => ({
  websocketClient: {
    connect: jest.fn(),
    disconnect: jest.fn(),
    on: jest.fn(),
    off: jest.fn(),
  },
}));

// Mock hooks
jest.mock('../hooks/useArticles');
jest.mock('../hooks/useMigration');

// Mock window.alert
global.alert = jest.fn();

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

jest.mock('../components/ExportToggle', () => ({
  ExportToggle: ({ enabled, onChange, disabled }: any) => (
    <div data-testid="export-toggle">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        aria-label="Enable local file export"
      />
      <span>Enable Local File Export</span>
    </div>
  ),
}));

jest.mock('../components/DirectorySelector', () => ({
  DirectorySelector: ({ selectedPath, onPathSelected, onValidationError }: any) => (
    <div data-testid="directory-selector">
      <input
        type="text"
        value={selectedPath || ''}
        onChange={(e) => onPathSelected(e.target.value)}
        placeholder="Enter directory path"
        aria-label="Directory path"
      />
      <button onClick={() => onPathSelected('/test/path')}>
        Select Directory
      </button>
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
        children: [
          {
            id: 'article-1',
            title: 'Article 1',
            type: 'article' as const,
            children: [],
            metadata: {
              createdAt: new Date(),
              updatedAt: new Date(),
              author: 'Test',
              locale: 'en-us',
              url: 'http://test.com/article-1',
            },
            selected: false,
            expanded: false,
          },
          {
            id: 'article-2',
            title: 'Article 2',
            type: 'article' as const,
            children: [],
            metadata: {
              createdAt: new Date(),
              updatedAt: new Date(),
              author: 'Test',
              locale: 'en-us',
              url: 'http://test.com/article-2',
            },
            selected: false,
            expanded: false,
          },
        ],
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

  describe('Export Controls Integration', () => {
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

      // Clear session storage before each test
      sessionStorage.clear();
    });

    it('should show export toggle control', () => {
      render(<MigrationPage />);
      
      expect(screen.getByTestId('export-toggle')).toBeInTheDocument();
      expect(screen.getByLabelText('Enable local file export')).toBeInTheDocument();
    });

    it('should hide directory selector when export toggle is disabled', () => {
      render(<MigrationPage />);
      
      // Directory selector should not be visible initially
      expect(screen.queryByTestId('directory-selector')).not.toBeInTheDocument();
    });

    it('should show directory selector when export toggle is enabled', async () => {
      render(<MigrationPage />);
      
      const exportToggle = screen.getByLabelText('Enable local file export');
      fireEvent.click(exportToggle);
      
      await waitFor(() => {
        expect(screen.getByTestId('directory-selector')).toBeInTheDocument();
      });
    });

    it('should hide directory selector when export toggle is disabled after being enabled', async () => {
      render(<MigrationPage />);
      
      const exportToggle = screen.getByLabelText('Enable local file export');
      
      // Enable export
      fireEvent.click(exportToggle);
      await waitFor(() => {
        expect(screen.getByTestId('directory-selector')).toBeInTheDocument();
      });
      
      // Disable export
      fireEvent.click(exportToggle);
      await waitFor(() => {
        expect(screen.queryByTestId('directory-selector')).not.toBeInTheDocument();
      });
    });

    it('should persist export toggle state in session storage', async () => {
      render(<MigrationPage />);
      
      const exportToggle = screen.getByLabelText('Enable local file export');
      fireEvent.click(exportToggle);
      
      await waitFor(() => {
        const savedState = sessionStorage.getItem('zendesk-migration-export-enabled');
        expect(savedState).toBe('true');
      });
    });

    it('should persist export path in session storage when directory is selected', async () => {
      render(<MigrationPage />);
      
      // Enable export
      const exportToggle = screen.getByLabelText('Enable local file export');
      fireEvent.click(exportToggle);
      
      await waitFor(() => {
        expect(screen.getByTestId('directory-selector')).toBeInTheDocument();
      });
      
      // Select directory
      const selectDirButton = screen.getByText('Select Directory');
      fireEvent.click(selectDirButton);
      
      await waitFor(() => {
        const savedPath = sessionStorage.getItem('zendesk-migration-export-path');
        expect(savedPath).toBe('/test/path');
      });
    });

    it('should restore export settings from session storage on mount', () => {
      // Set up session storage before rendering
      sessionStorage.setItem('zendesk-migration-export-enabled', 'true');
      sessionStorage.setItem('zendesk-migration-export-path', '/saved/path');
      
      render(<MigrationPage />);
      
      // Export toggle should be enabled
      const exportToggle = screen.getByLabelText('Enable local file export') as HTMLInputElement;
      expect(exportToggle.checked).toBe(true);
      
      // Directory selector should be visible
      expect(screen.getByTestId('directory-selector')).toBeInTheDocument();
      
      // Path should be restored
      const pathInput = screen.getByLabelText('Directory path') as HTMLInputElement;
      expect(pathInput.value).toBe('/saved/path');
    });

    it('should clear export path when export toggle is disabled', async () => {
      render(<MigrationPage />);
      
      const exportToggle = screen.getByLabelText('Enable local file export');
      
      // Enable export and select directory
      fireEvent.click(exportToggle);
      await waitFor(() => {
        expect(screen.getByTestId('directory-selector')).toBeInTheDocument();
      });
      
      const selectDirButton = screen.getByText('Select Directory');
      fireEvent.click(selectDirButton);
      
      await waitFor(() => {
        const pathInput = screen.getByLabelText('Directory path') as HTMLInputElement;
        expect(pathInput.value).toBe('/test/path');
      });
      
      // Disable export
      fireEvent.click(exportToggle);
      
      // Re-enable export
      fireEvent.click(exportToggle);
      
      await waitFor(() => {
        const pathInput = screen.getByLabelText('Directory path') as HTMLInputElement;
        expect(pathInput.value).toBe('');
      });
    });

    it('should prevent migration start when export is enabled but no directory is selected', async () => {
      // Mock window.alert
      const alertMock = jest.spyOn(window, 'alert').mockImplementation(() => {});
      
      render(<MigrationPage />);
      
      // Select articles
      const selectButton = screen.getByText('Select Articles');
      fireEvent.click(selectButton);
      
      // Enable export but don't select directory
      const exportToggle = screen.getByLabelText('Enable local file export');
      fireEvent.click(exportToggle);
      
      await waitFor(() => {
        expect(screen.getByTestId('directory-selector')).toBeInTheDocument();
      });
      
      // Try to start migration
      const startButton = screen.getByText(/Start Migration/i);
      fireEvent.click(startButton);
      
      // Should show alert
      expect(alertMock).toHaveBeenCalledWith(
        'Please select and validate an export directory before starting migration'
      );
      
      alertMock.mockRestore();
    });

    it('should allow migration start when export is enabled and directory is selected', async () => {
      const mockStartMigration = jest.fn().mockResolvedValue(undefined);
      
      mockUseMigration.mockReturnValue({
        migrationId: null,
        progress: null,
        isActive: false,
        error: null,
        logs: [],
        startMigration: mockStartMigration,
        cancelMigration: jest.fn(),
        retryFailedArticles: jest.fn(),
        refreshStatus: jest.fn(),
        reset: jest.fn(),
      });
      
      render(<MigrationPage />);
      
      // Select articles
      const selectButton = screen.getByText('Select Articles');
      fireEvent.click(selectButton);
      
      // Enable export and select directory
      const exportToggle = screen.getByLabelText('Enable local file export');
      fireEvent.click(exportToggle);
      
      await waitFor(() => {
        expect(screen.getByTestId('directory-selector')).toBeInTheDocument();
      });
      
      const selectDirButton = screen.getByText('Select Directory');
      fireEvent.click(selectDirButton);
      
      // Start migration
      await waitFor(() => {
        const startButton = screen.getByText(/Start Migration/i);
        fireEvent.click(startButton);
      });
      
      expect(mockStartMigration).toHaveBeenCalled();
    });

    it('should clear export settings when starting new migration', async () => {
      // Set up initial state with export enabled
      sessionStorage.setItem('zendesk-migration-export-enabled', 'true');
      sessionStorage.setItem('zendesk-migration-export-path', '/test/path');
      
      const mockReset = jest.fn();
      
      mockUseArticles.mockReturnValue({
        articles: mockArticles,
        loading: false,
        error: null,
        fetchArticles: jest.fn(),
        refresh: jest.fn(),
      });

      mockUseMigration.mockReturnValue({
        migrationId: 'test-id',
        progress: {
          ...mockProgress,
          processedArticles: 2,
        },
        isActive: false,
        error: null,
        logs: [],
        startMigration: jest.fn(),
        cancelMigration: jest.fn(),
        retryFailedArticles: jest.fn(),
        refreshStatus: jest.fn(),
        reset: mockReset,
      });
      
      const { rerender } = render(<MigrationPage />);
      
      // Manually trigger the onComplete callback to transition to summary view
      const onComplete = mockUseMigration.mock.calls[0]?.[0]?.onComplete;
      if (onComplete) {
        onComplete({
          ...mockProgress,
          processedArticles: 2,
        });
      }
      
      // Force re-render to show summary view
      rerender(<MigrationPage />);
      
      await waitFor(() => {
        expect(screen.getByText('Migration Complete')).toBeInTheDocument();
      });
      
      // Click "Start New Migration" button
      const newMigrationButton = screen.getByText('Start New Migration');
      fireEvent.click(newMigrationButton);
      
      // Confirm in dialog
      await waitFor(() => {
        const confirmButtons = screen.getAllByText('Start New Migration');
        // The second one is in the dialog
        fireEvent.click(confirmButtons[1]);
      });
      
      // Session storage should be cleared
      await waitFor(() => {
        expect(sessionStorage.getItem('zendesk-migration-export-enabled')).toBeNull();
        expect(sessionStorage.getItem('zendesk-migration-export-path')).toBeNull();
      });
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
