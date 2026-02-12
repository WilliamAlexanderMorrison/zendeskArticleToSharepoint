/**
 * Property-Based Tests for Export Controls Integration
 * 
 * Tests the interaction between ExportToggle and DirectorySelector components
 * to validate correctness properties related to visibility and state management.
 */

import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import * as fc from 'fast-check';
import { ExportToggle } from './ExportToggle';
import { DirectorySelector } from './DirectorySelector';

// Test wrapper component that integrates ExportToggle and DirectorySelector
const ExportControlsWrapper: React.FC = () => {
  const [exportEnabled, setExportEnabled] = useState(false);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  return (
    <div>
      <ExportToggle
        enabled={exportEnabled}
        onChange={setExportEnabled}
      />
      {exportEnabled && (
        <DirectorySelector
          selectedPath={selectedPath}
          onPathSelected={setSelectedPath}
          onValidationError={setValidationError}
        />
      )}
    </div>
  );
};

describe('Property-Based Tests: Export Controls Integration', () => {
  /**
   * Property 1: Toggle State Controls Directory Selector Visibility
   * 
   * Feature: local-file-export
   * Property 1: For any Export_Toggle state (checked or unchecked), 
   * the Directory_Selector component should be visible if and only if 
   * the toggle is checked
   * 
   * Validates: Requirements 1.2, 1.3
   */
  describe('Property 1: Toggle State Controls Directory Selector Visibility', () => {
    it('should show DirectorySelector if and only if toggle is checked', () => {
      fc.assert(
        fc.property(
          fc.array(fc.boolean(), { minLength: 1, maxLength: 20 }),
          (toggleStates) => {
            const { container, unmount } = render(<ExportControlsWrapper />);

            // Apply each toggle state in sequence
            for (const shouldBeEnabled of toggleStates) {
              const toggleInput = screen.getByLabelText('Enable local file export');
              
              // Set the toggle to the desired state
              if (toggleInput instanceof HTMLInputElement) {
                if (toggleInput.checked !== shouldBeEnabled) {
                  fireEvent.click(toggleInput);
                }
              }

              // Verify DirectorySelector visibility matches toggle state
              const directorySelectorLabel = container.querySelector('.directory-selector-label');
              
              if (shouldBeEnabled) {
                // When toggle is checked, DirectorySelector should be visible
                expect(directorySelectorLabel).toBeInTheDocument();
              } else {
                // When toggle is unchecked, DirectorySelector should not be visible
                expect(directorySelectorLabel).not.toBeInTheDocument();
              }
            }

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should maintain visibility consistency across multiple toggle changes', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 50 }),
          (numToggles) => {
            const { container, unmount } = render(<ExportControlsWrapper />);
            
            let expectedState = false;

            // Toggle the switch multiple times
            for (let i = 0; i < numToggles; i++) {
              const toggleInput = screen.getByLabelText('Enable local file export');
              fireEvent.click(toggleInput);
              expectedState = !expectedState;

              // Verify visibility after each toggle
              const directorySelectorLabel = container.querySelector('.directory-selector-label');
              
              if (expectedState) {
                expect(directorySelectorLabel).toBeInTheDocument();
              } else {
                expect(directorySelectorLabel).not.toBeInTheDocument();
              }
            }

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should show DirectorySelector immediately when toggle is enabled', () => {
      fc.assert(
        fc.property(
          fc.constant(true),
          () => {
            const { container, unmount } = render(<ExportControlsWrapper />);
            
            // Initially, DirectorySelector should not be visible
            let directorySelectorLabel = container.querySelector('.directory-selector-label');
            expect(directorySelectorLabel).not.toBeInTheDocument();

            // Enable the toggle
            const toggleInput = screen.getByLabelText('Enable local file export');
            fireEvent.click(toggleInput);

            // DirectorySelector should now be visible
            directorySelectorLabel = container.querySelector('.directory-selector-label');
            expect(directorySelectorLabel).toBeInTheDocument();

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should hide DirectorySelector immediately when toggle is disabled', () => {
      fc.assert(
        fc.property(
          fc.constant(true),
          () => {
            const { container, unmount } = render(<ExportControlsWrapper />);
            
            // Enable the toggle first
            const toggleInput = screen.getByLabelText('Enable local file export');
            fireEvent.click(toggleInput);

            // DirectorySelector should be visible
            let directorySelectorLabel = container.querySelector('.directory-selector-label');
            expect(directorySelectorLabel).toBeInTheDocument();

            // Disable the toggle
            fireEvent.click(toggleInput);

            // DirectorySelector should now be hidden
            directorySelectorLabel = container.querySelector('.directory-selector-label');
            expect(directorySelectorLabel).not.toBeInTheDocument();

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should enforce bidirectional implication: visible iff enabled', () => {
      fc.assert(
        fc.property(
          fc.boolean(),
          (initialState) => {
            const { container, unmount } = render(<ExportControlsWrapper />);
            
            // Set initial state
            const toggleInput = screen.getByLabelText('Enable local file export');
            if (initialState) {
              fireEvent.click(toggleInput);
            }

            // Check the bidirectional implication
            const directorySelectorLabel = container.querySelector('.directory-selector-label');
            const isVisible = directorySelectorLabel !== null;
            const isEnabled = (toggleInput as HTMLInputElement).checked;

            // Visible if and only if enabled
            expect(isVisible).toBe(isEnabled);

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });
  });
});

