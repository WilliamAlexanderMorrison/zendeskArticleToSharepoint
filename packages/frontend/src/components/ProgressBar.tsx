/**
 * Progress Bar Component
 * 
 * Visual progress bar with percentage display
 * Validates: Requirements 5.1, 5.2
 */

import React from 'react';
import './ProgressBar.css';

export interface ProgressBarProps {
  current: number;
  total: number;
  percentage: number;
  status?: 'in-progress' | 'complete' | 'error';
  showLabel?: boolean;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  current,
  total,
  percentage,
  status = 'in-progress',
  showLabel = true,
}) => {
  const clampedPercentage = Math.min(100, Math.max(0, percentage));

  return (
    <div className="progress-bar-container">
      {showLabel && (
        <div className="progress-bar-label">
          <span className="progress-text">
            {current} of {total} articles
          </span>
          <span className="progress-percentage">{clampedPercentage}%</span>
        </div>
      )}
      <div className={`progress-bar-track ${status}`}>
        <div
          className={`progress-bar-fill ${status}`}
          style={{ width: `${clampedPercentage}%` }}
          role="progressbar"
          aria-valuenow={clampedPercentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Migration progress: ${clampedPercentage}%`}
        >
          {clampedPercentage > 10 && (
            <span className="progress-bar-fill-text">{clampedPercentage}%</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProgressBar;
