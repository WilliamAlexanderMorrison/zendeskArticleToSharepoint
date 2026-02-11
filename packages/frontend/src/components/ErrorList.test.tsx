/**
 * Unit tests for ErrorList component
 * Tests Requirements 5.4, 5.5
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ErrorList } from './ErrorList';
import { MigrationError } from '../types';

describe('ErrorList', () => {
  const mockErrors: MigrationError[] = [
    {
      articleId: '1',
      articleTitle: 'Article 1',
      errorType: 'fetch',
      message: 'Failed to fetch article',
      timestamp: new Date(),
      retryable: true,
    },
    {
      articleId: '2',
      articleTitle: 'Article 2',
      errorType: 'upload',
      message: 'Upload failed',
      timestamp: new Date(),
      retryable: true,
    },
    {
      articleId: '3',
      articleTitle: 'Article 3',
      errorType: 'validation',
      message: 'Validation error',
      timestamp: new Date(),
      retryable: false,
    },
  ];

  it('renders all errors', () => {
    render(<ErrorList errors={mockErrors} />);

    expect(screen.getByText('Article 1')).toBeInTheDocument();
    expect(screen.getByText('Article 2')).toBeInTheDocument();
    expect(screen.getByText('Article 3')).toBeInTheDocument();
  });

  it('displays error messages', () => {
    render(<ErrorList errors={mockErrors} />);

    expect(screen.getByText('Failed to fetch article')).toBeInTheDocument();
    expect(screen.getByText('Upload failed')).toBeInTheDocument();
    expect(screen.getByText('Validation error')).toBeInTheDocument();
  });

  it('shows retry controls when onRetry is provided', () => {
    const mockRetry = jest.fn();
    render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

    expect(screen.getByText('Select All')).toBeInTheDocument();
    expect(screen.getByText('Deselect All')).toBeInTheDocument();
    expect(screen.getByText(/Retry Selected \(0\)/)).toBeInTheDocument();
  });

  it('allows selecting individual errors', () => {
    const mockRetry = jest.fn();
    render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);

    expect(screen.getByText(/Retry Selected \(1\)/)).toBeInTheDocument();
  });

  it('select all button selects only retryable errors', () => {
    const mockRetry = jest.fn();
    render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

    const selectAllButton = screen.getByText('Select All');
    fireEvent.click(selectAllButton);

    // Should select 2 retryable errors (not the non-retryable one)
    expect(screen.getByText(/Retry Selected \(2\)/)).toBeInTheDocument();
  });

  it('deselect all button clears selection', () => {
    const mockRetry = jest.fn();
    render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

    const selectAllButton = screen.getByText('Select All');
    fireEvent.click(selectAllButton);
    expect(screen.getByText(/Retry Selected \(2\)/)).toBeInTheDocument();

    const deselectAllButton = screen.getByText('Deselect All');
    fireEvent.click(deselectAllButton);
    expect(screen.getByText(/Retry Selected \(0\)/)).toBeInTheDocument();
  });

  it('calls onRetry with selected article IDs', () => {
    const mockRetry = jest.fn();
    render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);

    const retryButton = screen.getByText(/Retry Selected \(2\)/);
    fireEvent.click(retryButton);

    expect(mockRetry).toHaveBeenCalledWith(['1', '2']);
  });

  it('expands error details when expand button is clicked', () => {
    render(<ErrorList errors={mockErrors} />);

    const expandButtons = screen.getAllByLabelText('Expand details');
    fireEvent.click(expandButtons[0]);

    expect(screen.getByText('Suggested Action:')).toBeInTheDocument();
  });

  it('displays actionable guidance for different error types', () => {
    render(<ErrorList errors={mockErrors} />);

    const expandButtons = screen.getAllByLabelText('Expand details');
    
    // Fetch error
    fireEvent.click(expandButtons[0]);
    expect(screen.getByText(/Check your network connection/)).toBeInTheDocument();
  });

  it('shows retry button for individual retryable errors', () => {
    const mockRetry = jest.fn();
    render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

    const expandButtons = screen.getAllByLabelText('Expand details');
    fireEvent.click(expandButtons[0]);

    const retryButton = screen.getByText('Retry This Article');
    fireEvent.click(retryButton);

    expect(mockRetry).toHaveBeenCalledWith(['1']);
  });

  it('displays retryable badge for retryable errors', () => {
    render(<ErrorList errors={mockErrors} />);

    const retryableBadges = screen.getAllByText('Retryable');
    expect(retryableBadges).toHaveLength(2); // Only 2 retryable errors
  });

  it('shows technical details when available', () => {
    const errorWithDetails: MigrationError[] = [
      {
        articleId: '1',
        articleTitle: 'Article 1',
        errorType: 'fetch',
        message: 'Failed',
        timestamp: new Date(),
        retryable: true,
        details: { statusCode: 404, reason: 'Not found' },
      },
    ];

    render(<ErrorList errors={errorWithDetails} />);

    const expandButton = screen.getByLabelText('Expand details');
    fireEvent.click(expandButton);

    expect(screen.getByText('Technical Details:')).toBeInTheDocument();
    expect(screen.getByText(/"statusCode": 404/)).toBeInTheDocument();
  });

  // Additional tests for error message display and formatting (Requirement 5.4)
  describe('Error Message Display and Formatting', () => {
    it('formats error messages with proper styling for different error types', () => {
      render(<ErrorList errors={mockErrors} />);

      // Check that error type badges are displayed
      expect(screen.getByText('Fetch Error')).toBeInTheDocument();
      expect(screen.getByText('Upload Error')).toBeInTheDocument();
      expect(screen.getByText('Validation Error')).toBeInTheDocument();
    });

    it('displays error icons for different error types', () => {
      const { container } = render(<ErrorList errors={mockErrors} />);

      const errorIcons = container.querySelectorAll('.error-icon');
      expect(errorIcons).toHaveLength(3);
    });

    it('formats timestamps in readable format', () => {
      const specificTime = new Date('2024-01-15T10:30:00');
      const errorWithTime: MigrationError[] = [
        {
          articleId: '1',
          articleTitle: 'Test Article',
          errorType: 'fetch',
          message: 'Test error',
          timestamp: specificTime,
          retryable: true,
        },
      ];

      const { container } = render(<ErrorList errors={errorWithTime} />);

      // Check that timestamp is formatted (exact format depends on locale)
      const timestamps = container.querySelectorAll('.error-timestamp');
      expect(timestamps[0]).toHaveTextContent(/\d{1,2}:\d{2}/); // Should contain time format
    });

    it('displays error messages with proper truncation for long messages', () => {
      const longMessage = 'This is a very long error message that should be displayed properly without breaking the layout or causing overflow issues in the UI component';
      const errorWithLongMessage: MigrationError[] = [
        {
          articleId: '1',
          articleTitle: 'Test Article',
          errorType: 'fetch',
          message: longMessage,
          timestamp: new Date(),
          retryable: true,
        },
      ];

      render(<ErrorList errors={errorWithLongMessage} />);

      expect(screen.getByText(longMessage)).toBeInTheDocument();
    });

    it('applies correct CSS classes for retryable vs non-retryable errors', () => {
      const { container } = render(<ErrorList errors={mockErrors} />);

      const errorItems = container.querySelectorAll('.error-item');
      const retryableItems = container.querySelectorAll('.error-item.retryable');
      const nonRetryableItems = container.querySelectorAll('.error-item.non-retryable');

      expect(errorItems).toHaveLength(3);
      expect(retryableItems).toHaveLength(2);
      expect(nonRetryableItems).toHaveLength(1);
    });
  });

  // Additional tests for retry functionality (Requirement 5.5)
  describe('Retry Functionality', () => {
    it('disables retry button when no errors are selected', () => {
      const mockRetry = jest.fn();
      render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

      const retryButton = screen.getByText(/Retry Selected \(0\)/);
      expect(retryButton).toBeDisabled();
    });

    it('enables retry button when errors are selected', () => {
      const mockRetry = jest.fn();
      render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

      const checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(checkboxes[0]);

      const retryButton = screen.getByText(/Retry Selected \(1\)/);
      expect(retryButton).not.toBeDisabled();
    });

    it('clears selection after successful retry', () => {
      const mockRetry = jest.fn();
      render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

      const checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(checkboxes[0]);

      const retryButton = screen.getByText(/Retry Selected \(1\)/);
      fireEvent.click(retryButton);

      expect(screen.getByText(/Retry Selected \(0\)/)).toBeInTheDocument();
    });

    it('does not show retry controls when onRetry is not provided', () => {
      render(<ErrorList errors={mockErrors} />);

      expect(screen.queryByText('Select All')).not.toBeInTheDocument();
      expect(screen.queryByText(/Retry Selected/)).not.toBeInTheDocument();
    });

    it('does not show checkboxes for non-retryable errors', () => {
      const mockRetry = jest.fn();
      render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

      const checkboxes = screen.getAllByRole('checkbox');
      // Should only have 2 checkboxes for the 2 retryable errors
      expect(checkboxes).toHaveLength(2);
    });

    it('updates retry button count dynamically as selection changes', () => {
      const mockRetry = jest.fn();
      render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

      const checkboxes = screen.getAllByRole('checkbox');
      
      fireEvent.click(checkboxes[0]);
      expect(screen.getByText(/Retry Selected \(1\)/)).toBeInTheDocument();

      fireEvent.click(checkboxes[1]);
      expect(screen.getByText(/Retry Selected \(2\)/)).toBeInTheDocument();

      fireEvent.click(checkboxes[0]);
      expect(screen.getByText(/Retry Selected \(1\)/)).toBeInTheDocument();
    });

    it('handles retry for individual error from expanded details', () => {
      const mockRetry = jest.fn();
      render(<ErrorList errors={mockErrors} onRetry={mockRetry} />);

      const expandButtons = screen.getAllByLabelText('Expand details');
      fireEvent.click(expandButtons[0]);

      const individualRetryButton = screen.getByText('Retry This Article');
      fireEvent.click(individualRetryButton);

      expect(mockRetry).toHaveBeenCalledWith(['1']);
      expect(mockRetry).toHaveBeenCalledTimes(1);
    });
  });

  // Additional tests for actionable guidance (Requirement 5.4)
  describe('Actionable Guidance', () => {
    it('provides specific guidance for fetch errors', () => {
      const fetchError: MigrationError[] = [
        {
          articleId: '1',
          articleTitle: 'Test',
          errorType: 'fetch',
          message: 'Failed to fetch',
          timestamp: new Date(),
          retryable: true,
        },
      ];

      render(<ErrorList errors={fetchError} />);

      const expandButton = screen.getByLabelText('Expand details');
      fireEvent.click(expandButton);

      expect(screen.getByText(/Check your network connection and Zendesk API credentials/)).toBeInTheDocument();
    });

    it('provides specific guidance for conversion errors', () => {
      const conversionError: MigrationError[] = [
        {
          articleId: '1',
          articleTitle: 'Test',
          errorType: 'conversion',
          message: 'Conversion failed',
          timestamp: new Date(),
          retryable: true,
        },
      ];

      render(<ErrorList errors={conversionError} />);

      const expandButton = screen.getByLabelText('Expand details');
      fireEvent.click(expandButton);

      expect(screen.getByText(/may contain unsupported HTML elements/)).toBeInTheDocument();
    });

    it('provides specific guidance for upload errors', () => {
      const uploadError: MigrationError[] = [
        {
          articleId: '1',
          articleTitle: 'Test',
          errorType: 'upload',
          message: 'Upload failed',
          timestamp: new Date(),
          retryable: true,
        },
      ];

      render(<ErrorList errors={uploadError} />);

      const expandButton = screen.getByLabelText('Expand details');
      fireEvent.click(expandButton);

      expect(screen.getByText(/Verify SharePoint permissions and storage quota/)).toBeInTheDocument();
    });

    it('provides specific guidance for validation errors', () => {
      const validationError: MigrationError[] = [
        {
          articleId: '1',
          articleTitle: 'Test',
          errorType: 'validation',
          message: 'Validation failed',
          timestamp: new Date(),
          retryable: false,
        },
      ];

      render(<ErrorList errors={validationError} />);

      const expandButton = screen.getByLabelText('Expand details');
      fireEvent.click(expandButton);

      expect(screen.getByText(/failed validation checks/)).toBeInTheDocument();
    });
  });
});
