/**
 * Error List Component
 * 
 * Displays migration errors with actionable guidance and retry functionality
 * Validates: Requirements 5.4, 5.5
 */

import React, { useState } from 'react';
import { MigrationError } from '../types';
import './ErrorList.css';

export interface ErrorListProps {
  errors: MigrationError[];
  onRetry?: (articleIds: string[]) => void;
}

export const ErrorList: React.FC<ErrorListProps> = ({ errors, onRetry }) => {
  const [selectedErrors, setSelectedErrors] = useState<Set<string>>(new Set());
  const [expandedErrors, setExpandedErrors] = useState<Set<string>>(new Set());

  const handleSelectError = (articleId: string) => {
    setSelectedErrors(prev => {
      const newSet = new Set(prev);
      if (newSet.has(articleId)) {
        newSet.delete(articleId);
      } else {
        newSet.add(articleId);
      }
      return newSet;
    });
  };

  const handleSelectAll = () => {
    const retryableIds = errors
      .filter(err => err.retryable)
      .map(err => err.articleId);
    setSelectedErrors(new Set(retryableIds));
  };

  const handleDeselectAll = () => {
    setSelectedErrors(new Set());
  };

  const handleRetrySelected = () => {
    if (onRetry && selectedErrors.size > 0) {
      onRetry(Array.from(selectedErrors));
      setSelectedErrors(new Set());
    }
  };

  const toggleErrorDetails = (articleId: string) => {
    setExpandedErrors(prev => {
      const newSet = new Set(prev);
      if (newSet.has(articleId)) {
        newSet.delete(articleId);
      } else {
        newSet.add(articleId);
      }
      return newSet;
    });
  };

  const getErrorIcon = (errorType: MigrationError['errorType']): string => {
    switch (errorType) {
      case 'fetch':
        return '📥';
      case 'conversion':
        return '🔄';
      case 'upload':
        return '📤';
      case 'validation':
        return '✓';
      default:
        return '⚠️';
    }
  };

  const getErrorTypeLabel = (errorType: MigrationError['errorType']): string => {
    switch (errorType) {
      case 'fetch':
        return 'Fetch Error';
      case 'conversion':
        return 'Conversion Error';
      case 'upload':
        return 'Upload Error';
      case 'validation':
        return 'Validation Error';
      default:
        return 'Unknown Error';
    }
  };

  const getActionableGuidance = (error: MigrationError): string => {
    switch (error.errorType) {
      case 'fetch':
        return 'Check your network connection and Zendesk API credentials. The article may have been deleted or moved.';
      case 'conversion':
        return 'The article content may contain unsupported HTML elements. Review the article in Zendesk and simplify complex formatting.';
      case 'upload':
        return 'Verify SharePoint permissions and storage quota. Check if the destination folder exists and is accessible.';
      case 'validation':
        return 'The article content failed validation checks. Review the content for required fields and proper formatting.';
      default:
        return 'An unexpected error occurred. Please try again or contact support if the issue persists.';
    }
  };

  const formatTimestamp = (timestamp: Date): string => {
    return new Date(timestamp).toLocaleTimeString();
  };

  const retryableErrors = errors.filter(err => err.retryable);
  const hasRetryableErrors = retryableErrors.length > 0;

  return (
    <div className="error-list">
      {hasRetryableErrors && onRetry && (
        <div className="error-list-actions">
          <div className="error-selection-controls">
            <button
              className="btn btn-link"
              onClick={handleSelectAll}
              type="button"
              disabled={selectedErrors.size === retryableErrors.length}
            >
              Select All
            </button>
            <button
              className="btn btn-link"
              onClick={handleDeselectAll}
              type="button"
              disabled={selectedErrors.size === 0}
            >
              Deselect All
            </button>
          </div>
          <button
            className="btn btn-primary"
            onClick={handleRetrySelected}
            type="button"
            disabled={selectedErrors.size === 0}
          >
            Retry Selected ({selectedErrors.size})
          </button>
        </div>
      )}

      <div className="error-list-items">
        {errors.map((error) => {
          const isExpanded = expandedErrors.has(error.articleId);
          const isSelected = selectedErrors.has(error.articleId);

          return (
            <div
              key={error.articleId}
              className={`error-item ${error.retryable ? 'retryable' : 'non-retryable'} ${
                isSelected ? 'selected' : ''
              }`}
            >
              <div className="error-item-header">
                {error.retryable && onRetry && (
                  <input
                    type="checkbox"
                    className="error-checkbox"
                    checked={isSelected}
                    onChange={() => handleSelectError(error.articleId)}
                    aria-label={`Select ${error.articleTitle} for retry`}
                  />
                )}
                <div className="error-icon">{getErrorIcon(error.errorType)}</div>
                <div className="error-main">
                  <div className="error-title-row">
                    <h5 className="error-article-title">{error.articleTitle}</h5>
                    <span className="error-type-badge">{getErrorTypeLabel(error.errorType)}</span>
                  </div>
                  <p className="error-message">{error.message}</p>
                  <div className="error-meta">
                    <span className="error-timestamp">{formatTimestamp(error.timestamp)}</span>
                    {error.retryable && (
                      <span className="error-retryable-badge">Retryable</span>
                    )}
                  </div>
                </div>
                <button
                  className="btn btn-icon error-expand-btn"
                  onClick={() => toggleErrorDetails(error.articleId)}
                  type="button"
                  aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
                >
                  {isExpanded ? '▼' : '▶'}
                </button>
              </div>

              {isExpanded && (
                <div className="error-item-details">
                  <div className="error-guidance">
                    <h6>Suggested Action:</h6>
                    <p>{getActionableGuidance(error)}</p>
                  </div>
                  {error.details && (
                    <div className="error-technical-details">
                      <h6>Technical Details:</h6>
                      <pre>{JSON.stringify(error.details, null, 2)}</pre>
                    </div>
                  )}
                  {error.retryable && onRetry && (
                    <div className="error-actions">
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => onRetry([error.articleId])}
                        type="button"
                      >
                        Retry This Article
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ErrorList;
