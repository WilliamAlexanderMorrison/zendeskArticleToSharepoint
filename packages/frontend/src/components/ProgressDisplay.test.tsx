/**
 * Unit tests for ProgressDisplay component
 * Tests Requirements 5.1, 5.2, 5.3, 5.4, 5.5
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ProgressDisplay } from './ProgressDisplay';
import { MigrationProgress } from '../types';

describe('ProgressDisplay', () => {
  const mockProgress: MigrationProgress = {
    totalArticles: 100,
    processedArticles: 50,
    successfulUploads: 45,
    failedUploads: 5,
    currentOperation: 'Converting article: Test Article',
    errors: [
      {
        articleId: '1',
        articleTitle: 'Failed Article',
        errorType: 'upload',
        message: 'Upload failed',
        timestamp: new Date(),
        retryable: true,
      },
    ],
    startTime: new Date(Date.now() - 60000), // 1 minute ago
  };

  it('renders progress information correctly', () => {
    render(<ProgressDisplay progress={mockProgress} />);

    expect(screen.getByText('Migration Progress')).toBeInTheDocument();
    expect(screen.getByText('Processed')).toBeInTheDocument();
    expect(screen.getByText('Successful')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument(); // Successful count
    expect(screen.getByText('5')).toBeInTheDocument(); // Failed count
  });

  it('displays current operation status', () => {
    render(<ProgressDisplay progress={mockProgress} />);

    expect(screen.getByText('Converting article: Test Article')).toBeInTheDocument();
  });

  it('shows cancel button when onCancel is provided', () => {
    const mockCancel = jest.fn();
    render(<ProgressDisplay progress={mockProgress} onCancel={mockCancel} />);

    const cancelButton = screen.getByText('Cancel Migration');
    expect(cancelButton).toBeInTheDocument();

    fireEvent.click(cancelButton);
    expect(mockCancel).toHaveBeenCalledTimes(1);
  });

  it('does not show cancel button when migration is complete', () => {
    const mockCancel = jest.fn();
    render(<ProgressDisplay progress={mockProgress} onCancel={mockCancel} isComplete={true} />);

    expect(screen.queryByText('Cancel Migration')).not.toBeInTheDocument();
  });

  it('displays error count and retry button', () => {
    const mockRetry = jest.fn();
    render(<ProgressDisplay progress={mockProgress} onRetry={mockRetry} />);

    expect(screen.getByText(/1 Error Occurred/)).toBeInTheDocument();
    expect(screen.getByText(/Retry All \(1\)/)).toBeInTheDocument();
  });

  it('calls onRetry with correct article IDs when retry all is clicked', () => {
    const mockRetry = jest.fn();
    render(<ProgressDisplay progress={mockProgress} onRetry={mockRetry} />);

    const retryButton = screen.getByText(/Retry All \(1\)/);
    fireEvent.click(retryButton);

    expect(mockRetry).toHaveBeenCalledWith(['1']);
  });

  it('shows migration summary when complete', () => {
    render(<ProgressDisplay progress={mockProgress} isComplete={true} />);

    expect(screen.getByText(/Migration completed/)).toBeInTheDocument();
  });

  it('calculates percentage correctly', () => {
    render(<ProgressDisplay progress={mockProgress} />);

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '50');
  });

  it('handles zero total articles gracefully', () => {
    const emptyProgress: MigrationProgress = {
      ...mockProgress,
      totalArticles: 0,
      processedArticles: 0,
    };

    render(<ProgressDisplay progress={emptyProgress} />);

    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('displays remaining articles count', () => {
    render(<ProgressDisplay progress={mockProgress} />);

    expect(screen.getByText('Remaining')).toBeInTheDocument();
    // Remaining = 100 - 50 = 50
  });

  // Additional tests for progress update handling (Requirement 5.1, 5.2, 5.3)
  describe('Progress Update Handling', () => {
    it('updates progress display when progress prop changes', () => {
      const { rerender } = render(<ProgressDisplay progress={mockProgress} />);

      expect(screen.getByText('45')).toBeInTheDocument(); // Initial successful count

      const updatedProgress: MigrationProgress = {
        ...mockProgress,
        processedArticles: 75,
        successfulUploads: 70,
        failedUploads: 5,
      };

      rerender(<ProgressDisplay progress={updatedProgress} />);

      expect(screen.getByText('70')).toBeInTheDocument(); // Updated successful count
    });

    it('updates current operation text dynamically', () => {
      const { rerender } = render(<ProgressDisplay progress={mockProgress} />);

      expect(screen.getByText('Converting article: Test Article')).toBeInTheDocument();

      const updatedProgress: MigrationProgress = {
        ...mockProgress,
        currentOperation: 'Uploading to SharePoint: Another Article',
      };

      rerender(<ProgressDisplay progress={updatedProgress} />);

      expect(screen.getByText('Uploading to SharePoint: Another Article')).toBeInTheDocument();
    });

    it('updates error list when new errors are added', () => {
      const { rerender } = render(<ProgressDisplay progress={mockProgress} />);

      expect(screen.getByText(/1 Error Occurred/)).toBeInTheDocument();

      const updatedProgress: MigrationProgress = {
        ...mockProgress,
        errors: [
          ...mockProgress.errors,
          {
            articleId: '2',
            articleTitle: 'Another Failed Article',
            errorType: 'conversion',
            message: 'Conversion failed',
            timestamp: new Date(),
            retryable: true,
          },
        ],
        failedUploads: 6,
      };

      rerender(<ProgressDisplay progress={updatedProgress} />);

      expect(screen.getByText(/2 Errors Occurred/)).toBeInTheDocument();
    });

    it('displays estimated completion time when available', () => {
      const futureTime = new Date(Date.now() + 120000); // 2 minutes from now
      const progressWithEstimate: MigrationProgress = {
        ...mockProgress,
        estimatedCompletion: futureTime,
      };

      render(<ProgressDisplay progress={progressWithEstimate} />);

      expect(screen.getByText(/remaining/)).toBeInTheDocument();
    });

    it('handles missing estimated completion time gracefully', () => {
      const progressWithoutEstimate: MigrationProgress = {
        ...mockProgress,
        estimatedCompletion: undefined,
      };

      render(<ProgressDisplay progress={progressWithoutEstimate} />);

      expect(screen.getByText('Calculating...')).toBeInTheDocument();
    });

    it('shows "Almost done" when estimated time is in the past', () => {
      const pastTime = new Date(Date.now() - 1000);
      const progressWithPastEstimate: MigrationProgress = {
        ...mockProgress,
        estimatedCompletion: pastTime,
      };

      render(<ProgressDisplay progress={progressWithPastEstimate} />);

      expect(screen.getByText('Almost done...')).toBeInTheDocument();
    });

    it('formats duration correctly for different time ranges', () => {
      // Test seconds
      const recentStart = new Date(Date.now() - 30000); // 30 seconds ago
      const progressRecent: MigrationProgress = {
        ...mockProgress,
        startTime: recentStart,
      };

      const { rerender } = render(<ProgressDisplay progress={progressRecent} />);
      expect(screen.getByText(/30s/)).toBeInTheDocument();

      // Test minutes
      const minutesStart = new Date(Date.now() - 150000); // 2.5 minutes ago
      const progressMinutes: MigrationProgress = {
        ...mockProgress,
        startTime: minutesStart,
      };

      rerender(<ProgressDisplay progress={progressMinutes} />);
      expect(screen.getByText(/2m/)).toBeInTheDocument();

      // Test hours
      const hoursStart = new Date(Date.now() - 7200000); // 2 hours ago
      const progressHours: MigrationProgress = {
        ...mockProgress,
        startTime: hoursStart,
      };

      rerender(<ProgressDisplay progress={progressHours} />);
      expect(screen.getByText(/2h/)).toBeInTheDocument();
    });

    it('recalculates percentage when total or processed changes', () => {
      const { rerender } = render(<ProgressDisplay progress={mockProgress} />);

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toHaveAttribute('aria-valuenow', '50'); // 50/100 = 50%

      const updatedProgress: MigrationProgress = {
        ...mockProgress,
        processedArticles: 25,
        totalArticles: 50,
      };

      rerender(<ProgressDisplay progress={updatedProgress} />);

      expect(progressBar).toHaveAttribute('aria-valuenow', '50'); // 25/50 = 50%
    });
  });

  // Additional tests for error handling UI (Requirement 5.4, 5.5)
  describe('Error Handling UI', () => {
    it('hides error section when no errors exist', () => {
      const progressNoErrors: MigrationProgress = {
        ...mockProgress,
        errors: [],
        failedUploads: 0,
      };

      render(<ProgressDisplay progress={progressNoErrors} />);

      expect(screen.queryByText(/Error Occurred/)).not.toBeInTheDocument();
    });

    it('displays plural "Errors" for multiple errors', () => {
      const progressMultipleErrors: MigrationProgress = {
        ...mockProgress,
        errors: [
          {
            articleId: '1',
            articleTitle: 'Article 1',
            errorType: 'fetch',
            message: 'Error 1',
            timestamp: new Date(),
            retryable: true,
          },
          {
            articleId: '2',
            articleTitle: 'Article 2',
            errorType: 'upload',
            message: 'Error 2',
            timestamp: new Date(),
            retryable: true,
          },
        ],
        failedUploads: 2,
      };

      render(<ProgressDisplay progress={progressMultipleErrors} />);

      expect(screen.getByText(/2 Errors Occurred/)).toBeInTheDocument();
    });

    it('displays singular "Error" for single error', () => {
      render(<ProgressDisplay progress={mockProgress} />);

      expect(screen.getByText(/1 Error Occurred/)).toBeInTheDocument();
    });

    it('hides retry all button when no retryable errors exist', () => {
      const progressNonRetryable: MigrationProgress = {
        ...mockProgress,
        errors: [
          {
            articleId: '1',
            articleTitle: 'Article 1',
            errorType: 'validation',
            message: 'Validation error',
            timestamp: new Date(),
            retryable: false,
          },
        ],
      };

      const mockRetry = jest.fn();
      render(<ProgressDisplay progress={progressNonRetryable} onRetry={mockRetry} />);

      expect(screen.queryByText(/Retry All/)).not.toBeInTheDocument();
    });

    it('passes retry handler to ErrorList component', () => {
      const mockRetry = jest.fn();
      render(<ProgressDisplay progress={mockProgress} onRetry={mockRetry} />);

      // Verify ErrorList has retry functionality by checking for retry button
      expect(screen.getByText(/Retry All/)).toBeInTheDocument();
    });

    it('handles retry all button click correctly', () => {
      const mockRetry = jest.fn();
      const progressMultipleRetryable: MigrationProgress = {
        ...mockProgress,
        errors: [
          {
            articleId: '1',
            articleTitle: 'Article 1',
            errorType: 'fetch',
            message: 'Error 1',
            timestamp: new Date(),
            retryable: true,
          },
          {
            articleId: '2',
            articleTitle: 'Article 2',
            errorType: 'upload',
            message: 'Error 2',
            timestamp: new Date(),
            retryable: true,
          },
        ],
      };

      render(<ProgressDisplay progress={progressMultipleRetryable} onRetry={mockRetry} />);

      const retryAllButton = screen.getByText(/Retry All \(2\)/);
      fireEvent.click(retryAllButton);

      expect(mockRetry).toHaveBeenCalledWith(['1', '2']);
    });
  });

  // Additional tests for completion state (Requirement 5.3)
  describe('Completion State', () => {
    it('hides current operation status when complete', () => {
      render(<ProgressDisplay progress={mockProgress} isComplete={true} />);

      expect(screen.queryByText('Converting article: Test Article')).not.toBeInTheDocument();
    });

    it('shows migration summary when complete', () => {
      render(<ProgressDisplay progress={mockProgress} isComplete={true} />);

      expect(screen.getByText(/Migration completed/)).toBeInTheDocument();
    });

    it('displays final statistics correctly when complete', () => {
      const { container } = render(<ProgressDisplay progress={mockProgress} isComplete={true} />);

      // Check the stat cards specifically
      const statCards = container.querySelectorAll('.stat-card');
      expect(statCards).toHaveLength(4);
      
      // Verify the values are displayed in the stats section
      const successStat = container.querySelector('.stat-card.stat-success .stat-value');
      const failedStat = container.querySelector('.stat-card.stat-error .stat-value');
      
      expect(successStat).toHaveTextContent('45');
      expect(failedStat).toHaveTextContent('5');
    });
  });

  // Additional tests for cancel functionality
  describe('Cancel Functionality', () => {
    it('shows cancel button during active migration', () => {
      const mockCancel = jest.fn();
      render(<ProgressDisplay progress={mockProgress} onCancel={mockCancel} isComplete={false} />);

      expect(screen.getByText('Cancel Migration')).toBeInTheDocument();
    });

    it('hides cancel button when migration is complete', () => {
      const mockCancel = jest.fn();
      render(<ProgressDisplay progress={mockProgress} onCancel={mockCancel} isComplete={true} />);

      expect(screen.queryByText('Cancel Migration')).not.toBeInTheDocument();
    });

    it('does not show cancel button when onCancel is not provided', () => {
      render(<ProgressDisplay progress={mockProgress} isComplete={false} />);

      expect(screen.queryByText('Cancel Migration')).not.toBeInTheDocument();
    });
  });
});
