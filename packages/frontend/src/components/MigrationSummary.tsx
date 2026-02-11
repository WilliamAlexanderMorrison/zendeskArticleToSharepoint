/**
 * Migration Summary Component
 * 
 * Displays final migration results and statistics
 * Validates: Requirements 5.3
 */

import React from 'react';
import { MigrationError } from '../types';
import './MigrationSummary.css';

export interface MigrationSummaryProps {
  totalArticles: number;
  successfulUploads: number;
  failedUploads: number;
  duration: number; // in milliseconds
  errors: MigrationError[];
}

export const MigrationSummary: React.FC<MigrationSummaryProps> = ({
  totalArticles,
  successfulUploads,
  failedUploads,
  duration,
  errors,
}) => {
  const successRate = totalArticles > 0
    ? Math.round((successfulUploads / totalArticles) * 100)
    : 0;

  const formatDuration = (durationMs: number): string => {
    const seconds = Math.floor(durationMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  };

  const getSummaryStatus = (): 'success' | 'partial' | 'failure' => {
    if (failedUploads === 0) return 'success';
    if (successfulUploads === 0) return 'failure';
    return 'partial';
  };

  const status = getSummaryStatus();

  const getStatusIcon = (): string => {
    switch (status) {
      case 'success':
        return '✅';
      case 'partial':
        return '⚠️';
      case 'failure':
        return '❌';
    }
  };

  const getStatusMessage = (): string => {
    switch (status) {
      case 'success':
        return 'Migration completed successfully!';
      case 'partial':
        return 'Migration completed with some errors';
      case 'failure':
        return 'Migration failed';
    }
  };

  const errorsByType = errors.reduce((acc, error) => {
    acc[error.errorType] = (acc[error.errorType] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className={`migration-summary ${status}`}>
      <div className="summary-header">
        <div className="summary-icon">{getStatusIcon()}</div>
        <h3 className="summary-title">{getStatusMessage()}</h3>
      </div>

      <div className="summary-stats">
        <div className="summary-stat-row">
          <div className="summary-stat">
            <span className="summary-stat-label">Total Articles:</span>
            <span className="summary-stat-value">{totalArticles}</span>
          </div>
          <div className="summary-stat">
            <span className="summary-stat-label">Duration:</span>
            <span className="summary-stat-value">{formatDuration(duration)}</span>
          </div>
        </div>

        <div className="summary-stat-row">
          <div className="summary-stat summary-stat-success">
            <span className="summary-stat-label">Successful:</span>
            <span className="summary-stat-value">{successfulUploads}</span>
          </div>
          <div className="summary-stat summary-stat-error">
            <span className="summary-stat-label">Failed:</span>
            <span className="summary-stat-value">{failedUploads}</span>
          </div>
        </div>

        <div className="summary-success-rate">
          <div className="success-rate-label">Success Rate:</div>
          <div className="success-rate-bar">
            <div
              className="success-rate-fill"
              style={{ width: `${successRate}%` }}
            />
          </div>
          <div className="success-rate-value">{successRate}%</div>
        </div>
      </div>

      {errors.length > 0 && (
        <div className="summary-errors">
          <h4>Error Breakdown:</h4>
          <div className="error-breakdown">
            {Object.entries(errorsByType).map(([type, count]) => (
              <div key={type} className="error-breakdown-item">
                <span className="error-breakdown-type">
                  {type.charAt(0).toUpperCase() + type.slice(1)}:
                </span>
                <span className="error-breakdown-count">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="summary-actions">
        <p className="summary-note">
          {status === 'success' && 'All articles have been successfully migrated to SharePoint.'}
          {status === 'partial' && 'Some articles failed to migrate. Review the errors above and retry if needed.'}
          {status === 'failure' && 'No articles were successfully migrated. Please review the errors and try again.'}
        </p>
      </div>
    </div>
  );
};

export default MigrationSummary;
