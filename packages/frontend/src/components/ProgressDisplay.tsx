/**
 * Progress Display Component
 * 
 * Provides real-time migration progress visualization:
 * - Progress bar with percentage completion
 * - Current operation status display
 * - Success/failure counters
 * - Detailed error reporting with retry functionality
 * 
 * Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5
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

      {/* Statistics Section */}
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
