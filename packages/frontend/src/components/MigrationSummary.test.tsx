/**
 * Unit tests for MigrationSummary component
 * Tests Requirement 5.3
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MigrationSummary } from './MigrationSummary';
import { MigrationError } from '../types';

describe('MigrationSummary', () => {
  const mockErrors: MigrationError[] = [
    {
      articleId: '1',
      articleTitle: 'Failed Article',
      errorType: 'upload',
      message: 'Upload failed',
      timestamp: new Date(),
      retryable: true,
    },
  ];

  it('displays success status when all articles succeed', () => {
    render(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={100}
        failedUploads={0}
        duration={60000}
        errors={[]}
      />
    );

    expect(screen.getByText('Migration completed successfully!')).toBeInTheDocument();
    expect(screen.getByText('✅')).toBeInTheDocument();
  });

  it('displays partial status when some articles fail', () => {
    render(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={95}
        failedUploads={5}
        duration={60000}
        errors={mockErrors}
      />
    );

    expect(screen.getByText('Migration completed with some errors')).toBeInTheDocument();
    expect(screen.getByText('⚠️')).toBeInTheDocument();
  });

  it('displays failure status when all articles fail', () => {
    render(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={0}
        failedUploads={100}
        duration={60000}
        errors={mockErrors}
      />
    );

    expect(screen.getByText('Migration failed')).toBeInTheDocument();
    expect(screen.getByText('❌')).toBeInTheDocument();
  });

  it('displays total articles count', () => {
    render(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={95}
        failedUploads={5}
        duration={60000}
        errors={[]}
      />
    );

    expect(screen.getByText('100')).toBeInTheDocument();
  });

  it('displays successful and failed counts', () => {
    render(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={95}
        failedUploads={5}
        duration={60000}
        errors={[]}
      />
    );

    expect(screen.getByText('95')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('formats duration correctly', () => {
    const { rerender } = render(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={100}
        failedUploads={0}
        duration={5000} // 5 seconds
        errors={[]}
      />
    );
    expect(screen.getByText('5s')).toBeInTheDocument();

    rerender(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={100}
        failedUploads={0}
        duration={125000} // 2 minutes 5 seconds
        errors={[]}
      />
    );
    expect(screen.getByText('2m 5s')).toBeInTheDocument();

    rerender(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={100}
        failedUploads={0}
        duration={3665000} // 1 hour 1 minute 5 seconds
        errors={[]}
      />
    );
    expect(screen.getByText('1h 1m 5s')).toBeInTheDocument();
  });

  it('calculates and displays success rate', () => {
    render(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={75}
        failedUploads={25}
        duration={60000}
        errors={[]}
      />
    );

    expect(screen.getByText('75%')).toBeInTheDocument();
  });

  it('handles zero total articles gracefully', () => {
    render(
      <MigrationSummary
        totalArticles={0}
        successfulUploads={0}
        failedUploads={0}
        duration={0}
        errors={[]}
      />
    );

    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('displays error breakdown when errors exist', () => {
    const multipleErrors: MigrationError[] = [
      {
        articleId: '1',
        articleTitle: 'Article 1',
        errorType: 'fetch',
        message: 'Fetch failed',
        timestamp: new Date(),
        retryable: true,
      },
      {
        articleId: '2',
        articleTitle: 'Article 2',
        errorType: 'fetch',
        message: 'Fetch failed',
        timestamp: new Date(),
        retryable: true,
      },
      {
        articleId: '3',
        articleTitle: 'Article 3',
        errorType: 'upload',
        message: 'Upload failed',
        timestamp: new Date(),
        retryable: true,
      },
    ];

    render(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={97}
        failedUploads={3}
        duration={60000}
        errors={multipleErrors}
      />
    );

    expect(screen.getByText('Error Breakdown:')).toBeInTheDocument();
    expect(screen.getByText('Fetch:')).toBeInTheDocument();
    expect(screen.getByText('Upload:')).toBeInTheDocument();
  });

  it('displays appropriate message for each status', () => {
    const { rerender } = render(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={100}
        failedUploads={0}
        duration={60000}
        errors={[]}
      />
    );
    expect(
      screen.getByText('All articles have been successfully migrated to SharePoint.')
    ).toBeInTheDocument();

    rerender(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={95}
        failedUploads={5}
        duration={60000}
        errors={mockErrors}
      />
    );
    expect(
      screen.getByText(/Some articles failed to migrate/)
    ).toBeInTheDocument();

    rerender(
      <MigrationSummary
        totalArticles={100}
        successfulUploads={0}
        failedUploads={100}
        duration={60000}
        errors={mockErrors}
      />
    );
    expect(
      screen.getByText(/No articles were successfully migrated/)
    ).toBeInTheDocument();
  });
});
