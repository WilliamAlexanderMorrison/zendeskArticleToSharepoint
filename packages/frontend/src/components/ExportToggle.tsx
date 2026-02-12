/**
 * Export Toggle Component
 * 
 * UI control to enable/disable local file export functionality.
 * Provides a checkbox/toggle switch for users to opt-in to local export.
 * 
 * Validates: Requirements 1.1, 1.4
 */

import React from 'react';
import './ExportToggle.css';

export interface ExportToggleProps {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  disabled?: boolean;
}

export const ExportToggle: React.FC<ExportToggleProps> = ({
  enabled,
  onChange,
  disabled = false,
}) => {
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onChange(event.target.checked);
  };

  return (
    <div className="export-toggle">
      <label className={`export-toggle-label ${disabled ? 'disabled' : ''}`}>
        <input
          type="checkbox"
          className="export-toggle-input"
          checked={enabled}
          onChange={handleChange}
          disabled={disabled}
          aria-label="Enable local file export"
        />
        <span className="export-toggle-text">
          Enable Local File Export
        </span>
      </label>
      <p className="export-toggle-description">
        Export migrated articles to your local file system in addition to SharePoint upload
      </p>
    </div>
  );
};

export default ExportToggle;
