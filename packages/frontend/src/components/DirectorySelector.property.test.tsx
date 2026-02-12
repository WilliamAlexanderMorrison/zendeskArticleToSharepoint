/**
 * Property-Based Tests for DirectorySelector Component
 * 
 * Tests correctness properties related to path display, persistence,
 * and validation behavior.
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import * as fc from 'fast-check';
import { DirectorySelector } from './DirectorySelector';

// Mock fetch globally
global.fetch = jest.fn();

describe('Property-Based Tests: DirectorySelector', () => {
  const mockOnPathSelected = jest.fn();
  const mockOnValidationError = jest.fn();

  // Arbitrary for generating valid-looking paths
  const pathArbitrary = fc.oneof(
    // Unix-style paths
    fc.array(fc.stringMatching(/^[a-zA-Z0-9_-]+$/), { minLength: 1, maxLength: 5 })
      .map(parts => '/' + parts.join('/')),
    // Windows-style paths
    fc.tuple(
      fc.constantFrom('C', 'D', 'E'),
      fc.array(fc.stringMatching(/^[a-zA-Z0-9_-]+$/), { minLength: 1, maxLength: 5 })
    ).map(([drive, parts]) => `${drive}:\\${parts.join('\\')}`)
  );

  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockClear();
  });

  /**
   * Property 4: Selected Path Display Consistency
   * 
   * Feature: local-file-export
   * Property 4: For any valid directory path selected by the user, 
   * the displayed Export_Path in the UI should exactly match the selected path
   * 
   * Validates: Requirements 2.2
   */
  describe('Property 4: Selected Path Display Consistency', () => {
    it('should display the exact path that was selected', () => {
      fc.assert(
        fc.property(
          pathArbitrary,
          (selectedPath) => {
            // Mock successful validation
            (global.fetch as jest.Mock).mockResolvedValueOnce({
              ok: true,
              json: async () => ({
                success: true,
                data: { valid: true, errors: [], warnings: [] },
              }),
            });

            const { unmount } = render(
              <DirectorySelector
                selectedPath={selectedPath}
                onPathSelected={mockOnPathSelected}
                onValidationError={mockOnValidationError}
              />
            );

            // The input should display the exact selected path
            const input = screen.getByLabelText('Directory path') as HTMLInputElement;
            expect(input.value).toBe(selectedPath);

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should maintain path consistency after validation', async () => {
      fc.assert(
        fc.asyncProperty(
          pathArbitrary,
          async (testPath) => {
            // Mock successful validation
            (global.fetch as jest.Mock).mockResolvedValueOnce({
              ok: true,
              json: async () => ({
                success: true,
                data: { valid: true, errors: [], warnings: [] },
              }),
            });

            const { unmount } = render(
              <DirectorySelector
                selectedPath={null}
                onPathSelected={mockOnPathSelected}
                onValidationError={mockOnValidationError}
              />
            );

            // Enter the path
            const input = screen.getByLabelText('Directory path') as HTMLInputElement;
            fireEvent.change(input, { target: { value: testPath } });

            // Validate the path
            const button = screen.getByLabelText('Validate directory');
            fireEvent.click(button);

            // Wait for validation to complete
            await waitFor(() => {
              expect(global.fetch).toHaveBeenCalled();
            });

            // The input should still display the exact path
            expect(input.value).toBe(testPath);

            // The selected path display should show the exact path
            await waitFor(() => {
              const selectedDisplay = screen.queryByText(new RegExp(testPath.replace(/\\/g, '\\\\')));
              if (selectedDisplay) {
                expect(selectedDisplay.textContent).toContain(testPath);
              }
            });

            unmount();
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should preserve path exactly as entered by user', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          (userInput) => {
            const { unmount } = render(
              <DirectorySelector
                selectedPath={null}
                onPathSelected={mockOnPathSelected}
                onValidationError={mockOnValidationError}
              />
            );

            // User enters a path
            const input = screen.getByLabelText('Directory path') as HTMLInputElement;
            fireEvent.change(input, { target: { value: userInput } });

            // The input should display exactly what the user entered
            expect(input.value).toBe(userInput);

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should not modify or transform the displayed path', () => {
      fc.assert(
        fc.property(
          pathArbitrary,
          (path) => {
            const { unmount } = render(
              <DirectorySelector
                selectedPath={path}
                onPathSelected={mockOnPathSelected}
                onValidationError={mockOnValidationError}
              />
            );

            const input = screen.getByLabelText('Directory path') as HTMLInputElement;
            
            // The displayed path should be identical to the selected path
            // No transformations, normalizations, or modifications
            expect(input.value).toBe(path);

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle special characters in paths without modification', () => {
      fc.assert(
        fc.property(
          fc.stringMatching(/^[a-zA-Z0-9_\-\/\\ .:]+$/),
          (pathWithSpecialChars) => {
            if (pathWithSpecialChars.length === 0) return true;

            const { unmount } = render(
              <DirectorySelector
                selectedPath={pathWithSpecialChars}
                onPathSelected={mockOnPathSelected}
                onValidationError={mockOnValidationError}
              />
            );

            const input = screen.getByLabelText('Directory path') as HTMLInputElement;
            
            // Path with special characters should be displayed exactly as provided
            expect(input.value).toBe(pathWithSpecialChars);

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  /**
   * Property 6: Export Path Persistence
   * 
   * Feature: local-file-export
   * Property 6: For any valid directory selection during a session, 
   * the Export_Path should persist and remain unchanged across all UI 
   * operations until a new directory is selected or the session ends
   * 
   * Validates: Requirements 2.5
   */
  describe('Property 6: Export Path Persistence', () => {
    // Arbitrary for generating sequences of UI operations
    const uiOperationArbitrary = fc.constantFrom(
      'rerender',
      'focus-input',
      'blur-input',
      'hover-button',
      'click-elsewhere'
    );

    it('should persist selected path across UI operations', async () => {
      fc.assert(
        fc.asyncProperty(
          pathArbitrary,
          fc.array(uiOperationArbitrary, { minLength: 1, maxLength: 10 }),
          async (selectedPath, operations) => {
            // Mock successful validation
            (global.fetch as jest.Mock).mockResolvedValue({
              ok: true,
              json: async () => ({
                success: true,
                data: { valid: true, errors: [], warnings: [] },
              }),
            });

            const { unmount, rerender } = render(
              <DirectorySelector
                selectedPath={null}
                onPathSelected={mockOnPathSelected}
                onValidationError={mockOnValidationError}
              />
            );

            // Select and validate a path
            const input = screen.getByLabelText('Directory path') as HTMLInputElement;
            fireEvent.change(input, { target: { value: selectedPath } });
            
            const button = screen.getByLabelText('Validate directory');
            fireEvent.click(button);

            await waitFor(() => {
              expect(global.fetch).toHaveBeenCalled();
            });

            // Perform various UI operations
            for (const operation of operations) {
              switch (operation) {
                case 'rerender':
                  rerender(
                    <DirectorySelector
                      selectedPath={selectedPath}
                      onPathSelected={mockOnPathSelected}
                      onValidationError={mockOnValidationError}
                    />
                  );
                  break;
                case 'focus-input':
                  fireEvent.focus(input);
                  break;
                case 'blur-input':
                  fireEvent.blur(input);
                  break;
                case 'hover-button':
                  fireEvent.mouseEnter(button);
                  fireEvent.mouseLeave(button);
                  break;
                case 'click-elsewhere':
                  // Simulate clicking outside the component
                  fireEvent.click(document.body);
                  break;
              }

              // After each operation, the path should still be the same
              expect(input.value).toBe(selectedPath);
            }

            unmount();
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should maintain path until explicitly changed by user', async () => {
      fc.assert(
        fc.asyncProperty(
          pathArbitrary,
          pathArbitrary,
          async (firstPath, secondPath) => {
            // Skip if paths are the same
            if (firstPath === secondPath) return true;

            // Mock successful validation
            (global.fetch as jest.Mock).mockResolvedValue({
              ok: true,
              json: async () => ({
                success: true,
                data: { valid: true, errors: [], warnings: [] },
              }),
            });

            const { unmount } = render(
              <DirectorySelector
                selectedPath={null}
                onPathSelected={mockOnPathSelected}
                onValidationError={mockOnValidationError}
              />
            );

            const input = screen.getByLabelText('Directory path') as HTMLInputElement;
            const button = screen.getByLabelText('Validate directory');

            // Select first path
            fireEvent.change(input, { target: { value: firstPath } });
            fireEvent.click(button);

            await waitFor(() => {
              expect(input.value).toBe(firstPath);
            });

            // Perform some operations - path should persist
            fireEvent.focus(input);
            fireEvent.blur(input);
            expect(input.value).toBe(firstPath);

            // Now explicitly change to second path
            fireEvent.change(input, { target: { value: secondPath } });
            
            // Path should now be the second path
            expect(input.value).toBe(secondPath);

            unmount();
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should not lose path on validation failure', async () => {
      fc.assert(
        fc.asyncProperty(
          pathArbitrary,
          async (testPath) => {
            // Mock validation failure
            (global.fetch as jest.Mock).mockResolvedValueOnce({
              ok: true,
              json: async () => ({
                success: true,
                data: { valid: false, errors: ['Directory does not exist'], warnings: [] },
              }),
            });

            const { unmount } = render(
              <DirectorySelector
                selectedPath={null}
                onPathSelected={mockOnPathSelected}
                onValidationError={mockOnValidationError}
              />
            );

            const input = screen.getByLabelText('Directory path') as HTMLInputElement;
            fireEvent.change(input, { target: { value: testPath } });

            const button = screen.getByLabelText('Validate directory');
            fireEvent.click(button);

            // Wait for validation to complete
            await waitFor(() => {
              expect(global.fetch).toHaveBeenCalled();
            });

            // Even though validation failed, the path should still be in the input
            expect(input.value).toBe(testPath);

            unmount();
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should persist path across multiple validation attempts', async () => {
      fc.assert(
        fc.asyncProperty(
          pathArbitrary,
          fc.integer({ min: 1, max: 5 }),
          async (testPath, numValidations) => {
            // Mock successful validation
            (global.fetch as jest.Mock).mockResolvedValue({
              ok: true,
              json: async () => ({
                success: true,
                data: { valid: true, errors: [], warnings: [] },
              }),
            });

            const { unmount } = render(
              <DirectorySelector
                selectedPath={null}
                onPathSelected={mockOnPathSelected}
                onValidationError={mockOnValidationError}
              />
            );

            const input = screen.getByLabelText('Directory path') as HTMLInputElement;
            fireEvent.change(input, { target: { value: testPath } });

            const button = screen.getByLabelText('Validate directory');

            // Validate multiple times
            for (let i = 0; i < numValidations; i++) {
              fireEvent.click(button);
              
              await waitFor(() => {
                expect(global.fetch).toHaveBeenCalled();
              });

              // Path should persist after each validation
              expect(input.value).toBe(testPath);
            }

            unmount();
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should preserve path when component receives new props', () => {
      fc.assert(
        fc.property(
          pathArbitrary,
          fc.boolean(),
          (selectedPath, disabledState) => {
            const { unmount, rerender } = render(
              <DirectorySelector
                selectedPath={selectedPath}
                onPathSelected={mockOnPathSelected}
                onValidationError={mockOnValidationError}
              />
            );

            const input = screen.getByLabelText('Directory path') as HTMLInputElement;
            expect(input.value).toBe(selectedPath);

            // Rerender with different props (but same path)
            rerender(
              <DirectorySelector
                selectedPath={selectedPath}
                onPathSelected={jest.fn()} // Different callback
                onValidationError={jest.fn()} // Different callback
              />
            );

            // Path should still be preserved
            expect(input.value).toBe(selectedPath);

            unmount();
          }
        ),
        { numRuns: 20 }
      );
    });
  });
});

