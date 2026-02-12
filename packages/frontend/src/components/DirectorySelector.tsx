/**
 * Directory Selector Component
 * 
 * UI component that allows users to enter the local export destination directory path.
 * Provides path input, validation, and error display functionality.
 * 
 * Note: This is a web application with a Node.js backend. The backend needs an absolute
 * file system path to write files. Browser security prevents us from using native file
 * pickers that would provide this information, so users must enter the path manually.
 * 
 * Validates: Requirements 2.1, 2.2, 2.6
 */

import React, { useState } from 'react';
import './DirectorySelector.css';

export interface DirectorySelectorProps {
  selectedPath: string | null;
  onPathSelected: (path: string) => void;
  onValidationError: (error: string) => void;
}

export const DirectorySelector: React.FC<DirectorySelectorProps> = ({
  selectedPath,
  onPathSelected,
  onValidationError,
}) => {
  const [inputPath, setInputPath] = useState(selectedPath || '');
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isValid, setIsValid] = useState(false);

  // Detect OS for better placeholder examples
  const isWindows = navigator.platform.toLowerCase().includes('win');
  const isMac = navigator.platform.toLowerCase().includes('mac');

  const getPlaceholderExample = () => {
    if (isWindows) {
      return 'C:\\Users\\YourName\\Downloads\\ZendeskExport';
    } else if (isMac) {
      return '/Users/YourName/Downloads/ZendeskExport';
    } else {
      return '/home/username/Downloads/ZendeskExport';
    }
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newPath = event.target.value;
    setInputPath(newPath);
    setValidationError(null);
    setIsValid(false);
  };

  const validateDirectory = async (path: string) => {
    if (!path.trim()) {
      const error = 'Please enter a directory path';
      setValidationError(error);
      onValidationError(error);
      return;
    }

    setIsValidating(true);
    setValidationError(null);

    try {
      // Call backend validation API
      const response = await fetch('/api/export/validate-directory', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ path }),
      });

      const result = await response.json();

      if (response.ok && result.success && result.data.valid) {
        setIsValid(true);
        setValidationError(null);
        onPathSelected(path);
      } else {
        const error = result.data?.errors?.[0] || result.error || 'Invalid directory path';
        setIsValid(false);
        setValidationError(error);
        onValidationError(error);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to validate directory';
      setValidationError(errorMessage);
      onValidationError(errorMessage);
      setIsValid(false);
    } finally {
      setIsValidating(false);
    }
  };

  const handleValidate = () => {
    validateDirectory(inputPath);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      validateDirectory(inputPath);
    }
  };

  const handlePasteExample = () => {
    const example = getPlaceholderExample();
    setInputPath(example);
    setValidationError(null);
    setIsValid(false);
  };

  return (
    <div className="directory-selector">
      <label className="directory-selector-label">
        Export Directory Path
      </label>
      <p className="directory-selector-description">
        Enter the full absolute path where exported files will be saved. 
        The directory must exist and be writable.
      </p>
      
      <div className="directory-selector-examples">
        <strong>Examples:</strong>
        <ul>
          {isWindows && (
            <>
              <li><code>C:\Users\YourName\Downloads\ZendeskExport</code></li>
              <li><code>D:\Exports\Zendesk</code></li>
            </>
          )}
          {isMac && (
            <>
              <li><code>/Users/YourName/Downloads/ZendeskExport</code></li>
              <li><code>/Users/YourName/Desktop/Exports</code></li>
            </>
          )}
          {!isWindows && !isMac && (
            <>
              <li><code>/home/username/Downloads/ZendeskExport</code></li>
              <li><code>/home/username/exports</code></li>
            </>
          )}
        </ul>
        <button 
          className="directory-selector-example-btn"
          onClick={handlePasteExample}
          type="button"
        >
          Use Example Path
        </button>
      </div>
      
      <div className="directory-selector-input-group">
        <input
          type="text"
          className={`directory-selector-input ${validationError ? 'error' : ''} ${isValid ? 'valid' : ''}`}
          value={inputPath}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={getPlaceholderExample()}
          aria-label="Directory path"
          aria-invalid={!!validationError}
          aria-describedby={validationError ? 'directory-error' : undefined}
          spellCheck={false}
        />
        
        <button
          className="directory-selector-button"
          onClick={handleValidate}
          disabled={isValidating || !inputPath.trim()}
          aria-label="Validate directory"
        >
          {isValidating ? 'Validating...' : 'Validate'}
        </button>
      </div>

      {validationError && (
        <div className="directory-selector-error" id="directory-error" role="alert">
          <span className="error-icon">⚠</span>
          <span className="error-message">{validationError}</span>
        </div>
      )}

      {isValid && !validationError && (
        <div className="directory-selector-success" role="status">
          <span className="success-icon">✓</span>
          <span className="success-message">Directory is valid and writable</span>
        </div>
      )}

      {selectedPath && isValid && (
        <div className="directory-selector-selected">
          <strong>Selected Path:</strong> {selectedPath}
        </div>
      )}
      
      <div className="directory-selector-info">
        <strong>Important:</strong> Due to browser security restrictions, you must enter the full path manually. 
        Make sure the directory exists before validating.
      </div>
    </div>
  );
};

export default DirectorySelector;
