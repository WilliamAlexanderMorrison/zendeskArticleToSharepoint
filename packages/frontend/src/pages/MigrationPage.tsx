/**
 * Main migration page component
 * Integrates article selection, migration controls, and progress tracking
 * 
 * Implements complete migration workflow:
 * - Article fetching and display
 * - Selection management
 * - Migration orchestration
 * - Progress tracking
 * - Error handling and recovery
 * - Cleanup operations
 * 
 * Validates: All requirements integration
 */

import React, { useState, useCallback, useEffect } from 'react';
import { SelectionManager } from '../components/SelectionManager';
import { ProgressDisplay } from '../components/ProgressDisplay';
import { ErrorList } from '../components/ErrorList';
import { MigrationSummary } from '../components/MigrationSummary';
import { useArticles } from '../hooks/useArticles';
import { useMigration } from '../hooks/useMigration';
import { MigrationProgress } from '../types';
import './MigrationPage.css';

type ViewMode = 'selection' | 'migration' | 'summary';

export function MigrationPage() {
  const [viewMode, setViewMode] = useState<ViewMode>('selection');
  const [selectedArticleIds, setSelectedArticleIds] = useState<Set<string>>(new Set());
  const [migrationOptions, setMigrationOptions] = useState({
    verifyIntegrity: true,
    maxRetries: 3,
    batchSize: 10,
  });
  const [showConfirmCancel, setShowConfirmCancel] = useState(false);
  const [showConfirmReset, setShowConfirmReset] = useState(false);

  // Fetch articles
  const { articles, loading: articlesLoading, error: articlesError, refresh: refreshArticles } = useArticles();

  // Migration management
  const {
    migrationId,
    progress,
    isActive,
    error: migrationError,
    logs,
    startMigration,
    cancelMigration,
    retryFailedArticles,
    reset: resetMigration,
  } = useMigration({
    onProgress: (progress: MigrationProgress) => {
      console.log('Migration progress:', progress);
    },
    onComplete: (progress: MigrationProgress) => {
      console.log('Migration completed:', progress);
      setViewMode('summary');
    },
    onError: (error: Error) => {
      console.error('Migration error:', error);
    },
    onCancel: () => {
      console.log('Migration cancelled');
      setViewMode('selection');
    },
  });

  /**
   * Handle selection changes
   */
  const handleSelectionChange = useCallback((selectedIds: Set<string>) => {
    setSelectedArticleIds(selectedIds);
  }, []);

  /**
   * Start migration with selected articles
   */
  const handleStartMigration = useCallback(async () => {
    if (selectedArticleIds.size === 0) {
      alert('Please select at least one article to migrate');
      return;
    }

    try {
      setViewMode('migration');
      await startMigration(Array.from(selectedArticleIds), migrationOptions);
    } catch (error) {
      console.error('Failed to start migration:', error);
      setViewMode('selection');
    }
  }, [selectedArticleIds, migrationOptions, startMigration]);

  /**
   * Handle cancel migration with confirmation
   */
  const handleCancelMigration = useCallback(async () => {
    setShowConfirmCancel(true);
  }, []);

  /**
   * Confirm cancel migration
   */
  const confirmCancelMigration = useCallback(async () => {
    setShowConfirmCancel(false);
    try {
      await cancelMigration();
      setViewMode('selection');
    } catch (error) {
      console.error('Failed to cancel migration:', error);
      alert('Failed to cancel migration. Please try again.');
    }
  }, [cancelMigration]);

  /**
   * Handle retry failed articles
   */
  const handleRetryFailed = useCallback(async () => {
    try {
      await retryFailedArticles();
    } catch (error) {
      console.error('Failed to retry migration:', error);
    }
  }, [retryFailedArticles]);

  /**
   * Handle back to selection
   */
  const handleBackToSelection = useCallback(() => {
    setShowConfirmReset(true);
  }, []);

  /**
   * Confirm reset and go back to selection
   */
  const confirmBackToSelection = useCallback(() => {
    setShowConfirmReset(false);
    setViewMode('selection');
    setSelectedArticleIds(new Set());
    
    // Reset migration state
    resetMigration();
    
    // Clear session storage for selection
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem('zendesk-migration-selection');
      } catch (error) {
        console.error('Failed to clear selection from storage:', error);
      }
    }
  }, [resetMigration]);

  /**
   * Handle view migration results (from migration view)
   */
  const handleViewResults = useCallback(() => {
    if (progress) {
      setViewMode('summary');
    }
  }, [progress]);

  /**
   * Cleanup on component unmount
   */
  useEffect(() => {
    return () => {
      // Cleanup: cancel active migration if component unmounts
      if (isActive && migrationId && cancelMigration) {
        try {
          const result = cancelMigration();
          if (result && typeof result.catch === 'function') {
            result.catch(console.error);
          }
        } catch (error) {
          console.error('Error canceling migration on unmount:', error);
        }
      }
    };
  }, [isActive, migrationId, cancelMigration]);

  /**
   * Render loading state
   */
  if (articlesLoading) {
    return (
      <div className="migration-page">
        <div className="migration-container">
          <div className="loading-state">
            <div className="loading-spinner" />
            <p>Loading articles from Zendesk...</p>
          </div>
        </div>
      </div>
    );
  }

  /**
   * Render error state
   */
  if (articlesError) {
    return (
      <div className="migration-page">
        <div className="migration-container">
          <div className="error-state">
            <h2>Error Loading Articles</h2>
            <p>{articlesError.message}</p>
            <button onClick={refreshArticles} className="btn btn-primary">
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  /**
   * Render empty state
   */
  if (!articles) {
    return (
      <div className="migration-page">
        <div className="migration-container">
          <div className="empty-state">
            <h2>No Articles Found</h2>
            <p>Unable to load articles from Zendesk</p>
            <button onClick={refreshArticles} className="btn btn-primary">
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="migration-page">
      <div className="migration-container">
        {/* Selection View */}
        {viewMode === 'selection' && (
          <>
            <div className="migration-header">
              <h2>Select Articles to Migrate</h2>
              <p>Choose articles from the Zendesk knowledge base to migrate to SharePoint</p>
            </div>

            <SelectionManager
              hierarchy={articles}
              onSelectionChange={handleSelectionChange}
              persistKey="zendesk-migration-selection"
            />

            <div className="migration-options">
              <h3>Migration Options</h3>
              <div className="options-grid">
                <label>
                  <input
                    type="checkbox"
                    checked={migrationOptions.verifyIntegrity}
                    onChange={(e) => setMigrationOptions(prev => ({
                      ...prev,
                      verifyIntegrity: e.target.checked,
                    }))}
                  />
                  Verify upload integrity
                </label>
                <label>
                  Max retries:
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={migrationOptions.maxRetries}
                    onChange={(e) => setMigrationOptions(prev => ({
                      ...prev,
                      maxRetries: parseInt(e.target.value, 10),
                    }))}
                  />
                </label>
                <label>
                  Batch size:
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={migrationOptions.batchSize}
                    onChange={(e) => setMigrationOptions(prev => ({
                      ...prev,
                      batchSize: parseInt(e.target.value, 10),
                    }))}
                  />
                </label>
              </div>
            </div>

            <div className="migration-actions">
              <button
                className="btn btn-primary btn-large"
                onClick={handleStartMigration}
                disabled={selectedArticleIds.size === 0}
              >
                Start Migration ({selectedArticleIds.size} articles)
              </button>
            </div>
          </>
        )}

        {/* Migration Progress View */}
        {viewMode === 'migration' && progress && (
          <>
            <div className="migration-header">
              <h2>Migration in Progress</h2>
              <p>Migrating {progress.totalArticles} articles to SharePoint...</p>
            </div>

            <ProgressDisplay
              progress={progress}
              onCancel={isActive ? handleCancelMigration : undefined}
            />

            {progress.errors.length > 0 && (
              <div className="migration-errors-section">
                <h3>Errors Encountered</h3>
                <ErrorList
                  errors={progress.errors}
                  onRetry={handleRetryFailed}
                />
              </div>
            )}

            {migrationError && (
              <div className="error-banner">
                <strong>Migration Error:</strong> {migrationError.message}
                <button 
                  className="btn btn-secondary btn-small"
                  onClick={handleRetryFailed}
                  style={{ marginLeft: '1rem' }}
                >
                  Retry Failed Articles
                </button>
              </div>
            )}

            {!isActive && progress.processedArticles === progress.totalArticles && (
              <div className="migration-actions">
                <button
                  className="btn btn-primary"
                  onClick={handleViewResults}
                >
                  View Results
                </button>
              </div>
            )}

            {/* Cancel Confirmation Dialog */}
            {showConfirmCancel && (
              <div className="modal-overlay" onClick={() => setShowConfirmCancel(false)}>
                <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <h3>Cancel Migration?</h3>
                  </div>
                  <div className="modal-body">
                    <p>
                      Are you sure you want to cancel the migration? 
                      Articles that have already been migrated will remain in SharePoint.
                    </p>
                    <p className="modal-warning">
                      Progress: {progress.processedArticles} of {progress.totalArticles} articles processed
                    </p>
                  </div>
                  <div className="modal-actions">
                    <button
                      className="btn btn-secondary"
                      onClick={() => setShowConfirmCancel(false)}
                    >
                      Continue Migration
                    </button>
                    <button
                      className="btn btn-danger"
                      onClick={confirmCancelMigration}
                    >
                      Cancel Migration
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Summary View */}
        {viewMode === 'summary' && progress && (
          <>
            <div className="migration-header">
              <h2>Migration Complete</h2>
              <p>Review the migration results below</p>
            </div>

            <MigrationSummary
              totalArticles={progress.totalArticles}
              successfulUploads={progress.successfulUploads}
              failedUploads={progress.failedUploads}
              duration={progress.estimatedCompletion 
                ? progress.estimatedCompletion.getTime() - progress.startTime.getTime()
                : Date.now() - progress.startTime.getTime()}
              errors={progress.errors}
            />

            {progress.errors.length > 0 && (
              <div className="migration-errors-section">
                <h3>Failed Articles</h3>
                <p className="error-description">
                  The following articles failed to migrate. You can retry them or start a new migration.
                </p>
                <ErrorList
                  errors={progress.errors}
                  onRetry={handleRetryFailed}
                />
              </div>
            )}

            <div className="migration-actions">
              {progress.failedUploads > 0 && (
                <button
                  className="btn btn-secondary"
                  onClick={handleRetryFailed}
                >
                  Retry Failed Articles ({progress.failedUploads})
                </button>
              )}
              <button
                className="btn btn-primary"
                onClick={handleBackToSelection}
              >
                Start New Migration
              </button>
            </div>

            {/* Reset Confirmation Dialog */}
            {showConfirmReset && (
              <div className="modal-overlay" onClick={() => setShowConfirmReset(false)}>
                <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <h3>Start New Migration?</h3>
                  </div>
                  <div className="modal-body">
                    <p>
                      Starting a new migration will clear your current selection and results.
                    </p>
                    <p className="modal-info">
                      You can review the current results before proceeding.
                    </p>
                  </div>
                  <div className="modal-actions">
                    <button
                      className="btn btn-secondary"
                      onClick={() => setShowConfirmReset(false)}
                    >
                      Stay Here
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={confirmBackToSelection}
                    >
                      Start New Migration
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}