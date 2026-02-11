/**
 * Unit tests for ProgressBar component
 * Tests Requirements 5.1, 5.2
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ProgressBar } from './ProgressBar';

describe('ProgressBar', () => {
  it('renders progress bar with correct percentage', () => {
    render(<ProgressBar current={50} total={100} percentage={50} />);

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getAllByText('50%')).toHaveLength(2); // One in label, one in bar
  });

  it('displays current and total counts', () => {
    render(<ProgressBar current={25} total={100} percentage={25} />);

    expect(screen.getByText('25 of 100 articles')).toBeInTheDocument();
  });

  it('clamps percentage to 0-100 range', () => {
    const { rerender } = render(<ProgressBar current={0} total={100} percentage={-10} />);
    let progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '0');

    rerender(<ProgressBar current={100} total={100} percentage={150} />);
    progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '100');
  });

  it('applies correct status class', () => {
    const { rerender } = render(
      <ProgressBar current={50} total={100} percentage={50} status="in-progress" />
    );
    let progressBar = screen.getByRole('progressbar');
    expect(progressBar.parentElement).toHaveClass('in-progress');

    rerender(<ProgressBar current={100} total={100} percentage={100} status="complete" />);
    progressBar = screen.getByRole('progressbar');
    expect(progressBar.parentElement).toHaveClass('complete');

    rerender(<ProgressBar current={50} total={100} percentage={50} status="error" />);
    progressBar = screen.getByRole('progressbar');
    expect(progressBar.parentElement).toHaveClass('error');
  });

  it('hides label when showLabel is false', () => {
    render(<ProgressBar current={50} total={100} percentage={50} showLabel={false} />);

    expect(screen.queryByText('50 of 100 articles')).not.toBeInTheDocument();
  });

  it('has proper accessibility attributes', () => {
    render(<ProgressBar current={75} total={100} percentage={75} />);

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveAttribute('aria-valuenow', '75');
    expect(progressBar).toHaveAttribute('aria-valuemin', '0');
    expect(progressBar).toHaveAttribute('aria-valuemax', '100');
    expect(progressBar).toHaveAttribute('aria-label', 'Migration progress: 75%');
  });

  it('shows percentage text inside bar when percentage > 10', () => {
    render(<ProgressBar current={50} total={100} percentage={50} />);

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).toHaveTextContent('50%');
  });

  it('hides percentage text inside bar when percentage <= 10', () => {
    render(<ProgressBar current={5} total={100} percentage={5} />);

    const progressBar = screen.getByRole('progressbar');
    expect(progressBar).not.toHaveTextContent('5%');
  });
});
