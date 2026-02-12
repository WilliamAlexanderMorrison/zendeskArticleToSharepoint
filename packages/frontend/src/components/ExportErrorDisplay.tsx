/**
 * Export Error Display Component
 * 
 * Displays file system errors with actionable guidance for users.
 * Provides specific error messages and remediation steps for common issues.
 * 
 * Validates: Requirements 7.1, 7.2, 7.4, 8.3
 */

import React from 'react';
import './ExportErrorDisplay.css';

export interface ExportError {
  articleId: string;
  articleTitle: string;
  errorCode: string;
  errorMessage: string;
  filePath?: string;
  timestamp: Date;
  recoverable: boolean;
}

export interface ExportErrorDisplayProps {
  errors: ExportError[];
  onRetry?: (articleIds: string[]) => void;
  onDismiss?: () => void;
}

/**
 * Get actionable guidance for specific error codes
 */
const getErrorGuidance = (errorCode: string): string => {
  switch (errorCode) {
    case 'ENOSPC':
    case 'INSUFFICIENT_DISK_SPACE':
      return 'Free up disk space or select a different export directory with more available space.';
    
    case 'EACCES':
    case 'EPERM':
    case 'NO_WRITE_PERMISSION':
      return 'Check that you have write permissions for the export directory. Try running the application as administrator or selecting a different directory.';
    
    case 'ENOENT':
      return 'The export directory no longer exists. Please select a valid directory and try again.';
    
    case 'EROFS':
      return 'The export directory is on a read-only file system. Select a writable directory.';
    
    case 'EMFILE':
    case 'ENFILE':
      return 'Too many files are open. Close other applications and try again.';
    
    case 'VERIFICATION_FAILED':
      return 'The file was written but verification failed. Check disk integrity and available space, then retry.';
    
    case 'FOLDER_CREATION_ERROR':
      return 'Failed to create folder structure. Check permissions and path validity.';
    
    case 'INVALID_PATH_FORMAT':
      return 'The export path format is invalid. Ensure you are using an absolute path.';
    
    case 'NOT_A_DIRECTORY':
      return 'The selected path is a file, not a directory. Please select a valid directory.';
    
    case 'PATH_TOO_LONG':
      return 'The file path exceeds the maximum length. Try using a shorter export directory path or article hierarchy.';
    
    default:
      return 'An unexpected error occurred. Check the error details and try again.';
  }
};

/**
 * Get error severity level
 */
const getErrorSeverity = (errorCode: string): 'critical' | 'warning' | 'info' => {
  const criticalErrors = ['ENOSPC', 'INSUFFICIENT_DISK_SPACE', 'EROFS', 'EACCES', 'EPERM'];
  const warningErrors = ['VERIFICATION_FAILED', 'FOLDER_CREATION_ERROR', 'NO_WRITE_PERMISSION'];
  
  if (criticalErrors.includes(errorCode)) {
    return 'critical';
  } else if (warningErrors.includes(errorCode)) {
    return 'warning';
  }
  return 'info';
};

/**
 * Format timestamp for display
 */
const formatTimestamp = (timestamp: Date): string => {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(timestamp);
};

export const ExportErrorDisplay: React.FC<ExportErrorDisplayProps> = ({
  errors,
  onRetry,
  onDismiss,
}) => {
  if (errors.length === 0) {
    return null;
  }

  // Group errors by error code
  const errorsByCode = errors.reduce((acc, error) => {
    if (!acc[error.errorCode]) {
      acc[error.errorCode] = [];
    }
    acc[error.errorCode].push(error);
    return {};
  }, {} as Record<string, ExportError[]>);

  const recoverableErrors = errors.filter(err => err.recoverable);

  const handleRetryAll = () => {
    if (onRetry && recoverableErrors.length > 0) {
      const articleIds = recoverableErrors.map(err => err.articleId);
      onRetry(articleIds);
    }
  };

  return (
    <div className="export-error-display">
      <div className="export-error-header">
        <div className="export-error-title">
          <span className="error-icon">⚠️</span>
          <h3>Export Errors ({errors.length})</h3>
        </div>
        <div className="export-error-actions">
          {recoverableErrors.length > 0 && onRetry && (
            <button
              className="btn btn-primary btn-small"
              onClick={handleRetryAll}
              type="button"
            >
              Retry All ({recoverableErrors.length})
            </button>
          )}
          {onDismiss && (
            <button
              className="btn btn-secondary btn-small"
              onClick={onDismiss}
              type="button"
            >
              Dismiss
            </button>
          )}
        </div>
      </div>

      <div className="export-error-list">
        {Object.entries(errorsByCode).map(([errorCode, codeErrors]) => {
          const severity = getErrorSeverity(errorCode);
          const guidance = getErrorGuidance(errorCode);
          
          return (
            <div key={errorCode} className={`export-error-group severity-${severity}`}>
              <div className="export-error-group-header">
                <h4 className="export-error-code">{errorCode}</h4>
                <span className="export-error-count">{codeErrors.length} article(s)</span>
              </div>
              
              <div className="export-error-guidance">
                <strong>How to fix:</strong> {guidance}
              </div>

              <div className="export-error-items">
                {codeErrors.map((error) => (
                  <div key={error.articleId} className="export-error-item">
                    <div className="export-error-item-header">
                      <span className="export-error-article-title">{error.articleTitle}</span>
                      <span className="export-error-timestamp">{formatTimestamp(error.timestamp)}</span>
                    </div>
                    <div className="export-error-message">{error.errorMessage}</div>
                    {error.filePath && (
                      <div className="export-error-path">
                        <strong>Path:</strong> <code>{error.filePath}</code>
                      </div>
                    )}
                    {error.recoverable && onRetry && (
                      <button
                        className="btn btn-link btn-small"
                        onClick={() => onRetry([error.articleId])}
                        type="button"
                      >
                        Retry this article
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="export-error-summary">
        <div className="export-error-summary-item">
          <strong>Total Errors:</strong> {errors.length}
        </div>
        <div className="export-error-summary-item">
          <strong>Recoverable:</strong> {recoverableErrors.length}
        </div>
        <div className="export-error-summary-item">
          <strong>Non-Recoverable:</strong> {errors.length - recoverableErrors.length}
        </div>
      </div>
    </div>
  );
};

export default ExportErrorDisplay;
