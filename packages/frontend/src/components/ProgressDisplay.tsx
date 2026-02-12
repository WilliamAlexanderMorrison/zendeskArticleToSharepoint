/**
 * Progress Display Component
 * 
 * Provides real-time migration progress visualization:
 * - Progress bar with percentage completion
 * - Current operation status display
 * - Success/failure counters for both local export and SharePoint upload
 * - Detailed error reporting with retry functionality
 * - Visual distinction between local export and SharePoint upload operations
 * 
 * Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2, 6.4, 6.5
 */

import React from 'react';
import { MigrationProgress, MigrationError } from '../types';
import { ProgressBar } from './ProgressBar';
import { ErrorList } from './ErrorList';
import { MigrationSummary } from './MigrationSummary';
import './ProgressDisplay.css';

export interface ProgressDisplayProps {
  progress: MigrationProgress;
  onRetry?: (articleIds: string[]) => void;
  onCancel?: () => void;
  isComplete?: boolean;
}

export const ProgressDisplay: React.FC<ProgressDisplayProps> = ({
  progress,
  onRetry,
  onCancel,
  isComplete = false,
}) => {
  const percentComplete = progress.totalArticles > 0
    ? Math.round((progress.processedArticles / progress.totalArticles) * 100)
    : 0;

  const hasErrors = progress.errors.length > 0;
  const retryableErrors = progress.errors.filter(err => err.retryable);

  // Check if dual operations are enabled
  const localExportEnabled = progress.localExport?.enabled ?? false;
  const sharePointUploadEnabled = progress.sharePointUpload?.enabled ?? false;
  const dualOperationsMode = localExportEnabled && sharePointUploadEnabled;

  const handleRetryAll = () => {
    if (onRetry && retryableErrors.length > 0) {
      const articleIds = retryableErrors.map(err => err.articleId);
      onRetry(articleIds);
    }
  };

  const handleRetrySelected = (articleIds: string[]) => {
    if (onRetry) {
      onRetry(articleIds);
    }
  };

  const formatDuration = (startTime: Date): string => {
    const now = new Date();
    const durationMs = now.getTime() - startTime.getTime();
    const seconds = Math.floor(durationMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  };

  const formatEstimatedTime = (estimatedCompletion?: Date): string => {
    if (!estimatedCompletion) return 'Calculating...';
    
    const now = new Date();
    const remainingMs = estimatedCompletion.getTime() - now.getTime();
    
    if (remainingMs <= 0) return 'Almost done...';
    
    const seconds = Math.floor(remainingMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `~${hours}h ${minutes % 60}m remaining`;
    } else if (minutes > 0) {
      return `~${minutes}m ${seconds % 60}s remaining`;
    } else {
      return `~${seconds}s remaining`;
    }
  };

  return (
    <div className="progress-display">
      {/* Header Section */}
      <div className="progress-header">
        <h3>Migration Progress</h3>
        {!isComplete && onCancel && (
          <button
            className="btn btn-secondary btn-cancel"
            onClick={onCancel}
            type="button"
          >
            Cancel Migration
          </button>
        )}
      </div>

      {/* Progress Bar Section */}
      <div className="progress-section">
        <ProgressBar
          current={progress.processedArticles}
          total={progress.totalArticles}
          percentage={percentComplete}
          status={isComplete ? 'complete' : 'in-progress'}
        />
      </div>

      {/* Current Operation Status */}
      {!isComplete && (
        <div className="progress-status">
          <div className="status-indicator">
            <span className="status-icon">⚙️</span>
            <span className="status-text">{progress.currentOperation}</span>
          </div>
          <div className="status-time">
            <span>{formatEstimatedTime(progress.estimatedCompletion)}</span>
          </div>
        </div>
      )}

      {/* Dual Operations Progress Section */}
      {dualOperationsMode && (
        <div className="dual-operations-section">
          <h4 className="operations-title">Operation Progress</h4>
          <div className="operations-grid">
            {/* Local Export Progress */}
            {localExportEnabled && (
              <div className="operation-card local-export-card">
                <div className="operation-header">
                  <span className="operation-icon">💾</span>
                  <h5 className="operation-name">Local Export</h5>
                </div>
                <div className="operation-stats">
                  <div className="operation-stat">
                    <span className="stat-label">Processed:</span>
                    <span className="stat-value">{progress.localExport?.processed ?? 0}</span>
                  </div>
                  <div className="operation-stat stat-success">
                    <span className="stat-label">Successful:</span>
                    <span className="stat-value">{progress.localExport?.successful ?? 0}</span>
                  </div>
                  <div className="operation-stat stat-error">
                    <span className="stat-label">Failed:</span>
                    <span className="stat-value">{progress.localExport?.failed ?? 0}</span>
                  </div>
                </div>
                {!isComplete && progress.localExport?.currentFile && (
                  <div className="operation-current">
                    <span className="current-label">Current:</span>
                    <span className="current-file">{progress.localExport.currentFile}</span>
                  </div>
                )}
              </div>
            )}

            {/* SharePoint Upload Progress */}
            {sharePointUploadEnabled && (
              <div className="operation-card sharepoint-upload-card">
                <div className="operation-header">
                  <span className="operation-icon">☁️</span>
                  <h5 className="operation-name">SharePoint Upload</h5>
                </div>
                <div className="operation-stats">
                  <div className="operation-stat">
                    <span className="stat-label">Processed:</span>
                    <span className="stat-value">{progress.sharePointUpload?.processed ?? 0}</span>
                  </div>
                  <div className="operation-stat stat-success">
                    <span className="stat-label">Successful:</span>
                    <span className="stat-value">{progress.sharePointUpload?.successful ?? 0}</span>
                  </div>
                  <div className="operation-stat stat-error">
                    <span className="stat-label">Failed:</span>
                    <span className="stat-value">{progress.sharePointUpload?.failed ?? 0}</span>
                  </div>
                </div>
                {!isComplete && progress.sharePointUpload?.currentFile && (
                  <div className="operation-current">
                    <span className="current-label">Current:</span>
                    <span className="current-file">{progress.sharePointUpload.currentFile}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Statistics Section (Legacy/Single Operation Mode) */}
      {!dualOperationsMode && (
        <div className="progress-stats">
          <div className="stat-card">
            <div className="stat-value">{progress.processedArticles}</div>
            <div className="stat-label">Processed</div>
          </div>
          <div className="stat-card stat-success">
            <div className="stat-value">{progress.successfulUploads}</div>
            <div className="stat-label">Successful</div>
          </div>
          <div className="stat-card stat-error">
            <div className="stat-value">{progress.failedUploads}</div>
            <div className="stat-label">Failed</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">
              {progress.totalArticles - progress.processedArticles}
            </div>
            <div className="stat-label">Remaining</div>
          </div>
        </div>
      )}

      {/* Single Operation Progress Section */}
      {!dualOperationsMode && (localExportEnabled || sharePointUploadEnabled) && (
        <div className="single-operation-section">
          {localExportEnabled && (
            <div className="operation-card local-export-card">
              <div className="operation-header">
                <span className="operation-icon">💾</span>
                <h5 className="operation-name">Local Export</h5>
              </div>
              <div className="operation-stats">
                <div className="operation-stat">
                  <span className="stat-label">Processed:</span>
                  <span className="stat-value">{progress.localExport?.processed ?? 0}</span>
                </div>
                <div className="operation-stat stat-success">
                  <span className="stat-label">Successful:</span>
                  <span className="stat-value">{progress.localExport?.successful ?? 0}</span>
                </div>
                <div className="operation-stat stat-error">
                  <span className="stat-label">Failed:</span>
                  <span className="stat-value">{progress.localExport?.failed ?? 0}</span>
                </div>
              </div>
              {!isComplete && progress.localExport?.currentFile && (
                <div className="operation-current">
                  <span className="current-label">Current:</span>
                  <span className="current-file">{progress.localExport.currentFile}</span>
                </div>
              )}
            </div>
          )}
          {sharePointUploadEnabled && (
            <div className="operation-card sharepoint-upload-card">
              <div className="operation-header">
                <span className="operation-icon">☁️</span>
                <h5 className="operation-name">SharePoint Upload</h5>
              </div>
              <div className="operation-stats">
                <div className="operation-stat">
                  <span className="stat-label">Processed:</span>
                  <span className="stat-value">{progress.sharePointUpload?.processed ?? 0}</span>
                </div>
                <div className="operation-stat stat-success">
                  <span className="stat-label">Successful:</span>
                  <span className="stat-value">{progress.sharePointUpload?.successful ?? 0}</span>
                </div>
                <div className="operation-stat stat-error">
                  <span className="stat-label">Failed:</span>
                  <span className="stat-value">{progress.sharePointUpload?.failed ?? 0}</span>
                </div>
              </div>
              {!isComplete && progress.sharePointUpload?.currentFile && (
                <div className="operation-current">
                  <span className="current-label">Current:</span>
                  <span className="current-file">{progress.sharePointUpload.currentFile}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Duration Display */}
      <div className="progress-duration">
        <span className="duration-label">Duration:</span>
        <span className="duration-value">{formatDuration(progress.startTime)}</span>
      </div>

      {/* Summary Section (shown when complete) */}
      {isComplete && (
        <MigrationSummary
          totalArticles={progress.totalArticles}
          successfulUploads={progress.successfulUploads}
          failedUploads={progress.failedUploads}
          duration={new Date().getTime() - progress.startTime.getTime()}
          errors={progress.errors}
        />
      )}

      {/* Error Section */}
      {hasErrors && (
        <div className="progress-errors">
          <div className="errors-header">
            <h4>
              {progress.errors.length} Error{progress.errors.length !== 1 ? 's' : ''} Occurred
            </h4>
            {retryableErrors.length > 0 && onRetry && (
              <button
                className="btn btn-primary btn-retry-all"
                onClick={handleRetryAll}
                type="button"
              >
                Retry All ({retryableErrors.length})
              </button>
            )}
          </div>
          <ErrorList
            errors={progress.errors}
            onRetry={onRetry ? handleRetrySelected : undefined}
          />
        </div>
      )}
    </div>
  );
};

export default ProgressDisplay;
