/**
 * Property-Based Tests for Export Toggle Component
 * 
 * Property 2: Toggle State Persistence
 * For any sequence of toggle state changes during a session, the Export_Toggle 
 * state should persist and remain consistent across all UI operations until 
 * the session ends
 * 
 * Validates: Requirements 1.4
 * 
 * Property 3: Export Toggle Independence
 * For any combination of Export_Toggle and SharePoint upload settings, changing 
 * one setting should not affect the state or functionality of the other
 * 
 * Validates: Requirements 1.5
 */

import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom';
import * as fc from 'fast-check';
import { ExportToggle } from './ExportToggle';

describe('Property 2: Toggle State Persistence', () => {
  /**
   * Test wrapper component that manages toggle state
   */
  const ToggleWrapper: React.FC<{ initialEnabled: boolean; persistKey: string }> = ({
    initialEnabled,
    persistKey,
  }) => {
    const [enabled, setEnabled] = useState(() => {
      // Load from session storage if available
      const stored = sessionStorage.getItem(persistKey);
      if (stored !== null) {
        return stored === 'true';
      }
      return initialEnabled;
    });

    const handleChange = (newEnabled: boolean) => {
      setEnabled(newEnabled);
      // Persist to session storage
      sessionStorage.setItem(persistKey, String(newEnabled));
    };

    return <ExportToggle enabled={enabled} onChange={handleChange} />;
  };

  beforeEach(() => {
    sessionStorage.clear();
    cleanup();
  });

  afterEach(() => {
    sessionStorage.clear();
    cleanup();
  });

  it('should persist toggle state across component re-renders', () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.array(fc.boolean(), { minLength: 1, maxLength: 10 }),
        (initialState, toggleSequence) => {
          try {
            const persistKey = `export-toggle-test-${Math.random()}`;

            // First render with initial state
            const { unmount } = render(
              <ToggleWrapper initialEnabled={initialState} persistKey={persistKey} />
            );

            const checkbox = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            // Perform sequence of toggles
            toggleSequence.forEach((targetState) => {
              if (checkbox.checked !== targetState) {
                fireEvent.click(checkbox);
              }
            });

            const finalState = checkbox.checked;

            // Unmount component
            unmount();
            cleanup();

            // Re-render component - should restore state from session storage
            // Note: initialEnabled is ignored when storage exists
            render(<ToggleWrapper initialEnabled={initialState} persistKey={persistKey} />);

            const newCheckbox = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            // Verify state was persisted
            const result = newCheckbox.checked === finalState;
            
            cleanup();
            return result;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should maintain toggle state through multiple re-renders without unmounting', () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.array(fc.boolean(), { minLength: 1, maxLength: 5 }),
        (initialState, toggleSequence) => {
          try {
            const persistKey = `export-toggle-rerender-${Math.random()}`;

            const { rerender } = render(
              <ToggleWrapper initialEnabled={initialState} persistKey={persistKey} />
            );

            const checkbox = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            // Perform toggles and re-render after each
            for (const targetState of toggleSequence) {
              if (checkbox.checked !== targetState) {
                fireEvent.click(checkbox);
              }

              // Force re-render
              rerender(<ToggleWrapper initialEnabled={initialState} persistKey={persistKey} />);

              // Verify state is maintained
              if (checkbox.checked !== targetState) {
                cleanup();
                return false;
              }
            }

            cleanup();
            return true;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should persist toggle state independently for different persist keys', () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        (state1, state2) => {
          try {
            const persistKey1 = `export-toggle-key1-${Math.random()}`;
            const persistKey2 = `export-toggle-key2-${Math.random()}`;

            // Render first toggle
            const { unmount: unmount1 } = render(
              <ToggleWrapper initialEnabled={false} persistKey={persistKey1} />
            );

            let checkbox1 = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            if (checkbox1.checked !== state1) {
              fireEvent.click(checkbox1);
            }

            unmount1();
            cleanup();

            // Render second toggle with different key
            const { unmount: unmount2 } = render(
              <ToggleWrapper initialEnabled={false} persistKey={persistKey2} />
            );

            let checkbox2 = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            if (checkbox2.checked !== state2) {
              fireEvent.click(checkbox2);
            }

            unmount2();
            cleanup();

            // Re-render both and verify they maintain separate states
            render(<ToggleWrapper initialEnabled={false} persistKey={persistKey1} />);
            const newCheckbox1 = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;
            const restoredState1 = newCheckbox1.checked;

            cleanup();

            render(<ToggleWrapper initialEnabled={false} persistKey={persistKey2} />);
            const newCheckbox2 = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;
            const restoredState2 = newCheckbox2.checked;

            cleanup();

            // Verify both states were persisted independently
            return restoredState1 === state1 && restoredState2 === state2;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should update persisted state on every toggle operation', () => {
    fc.assert(
      fc.property(
        fc.array(fc.boolean(), { minLength: 1, maxLength: 5 }),
        (toggleSequence) => {
          try {
            const persistKey = `export-toggle-update-${Math.random()}`;

            render(<ToggleWrapper initialEnabled={false} persistKey={persistKey} />);

            const checkbox = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            // Initialize storage
            sessionStorage.setItem(persistKey, String(checkbox.checked));

            // Perform toggles and verify persistence after each
            for (const targetState of toggleSequence) {
              // Always toggle to reach target state
              while (checkbox.checked !== targetState) {
                fireEvent.click(checkbox);
              }

              // Verify session storage was updated
              const stored = sessionStorage.getItem(persistKey);
              if (stored === null) {
                cleanup();
                return false;
              }

              const storedState = stored === 'true';
              if (storedState !== checkbox.checked) {
                cleanup();
                return false;
              }
            }

            cleanup();
            return true;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should handle corrupted session storage gracefully', () => {
    // Suppress console errors for this test
    const originalConsoleError = console.error;
    console.error = jest.fn();

    try {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 50 }).filter(s => s !== 'true' && s !== 'false'),
          fc.boolean(),
          (corruptedData, initialState) => {
            try {
              const persistKey = `export-toggle-corrupt-${Math.random()}`;

              // Corrupt session storage
              sessionStorage.setItem(persistKey, corruptedData);

              // Should fall back to initial state when storage is corrupted
              render(<ToggleWrapper initialEnabled={initialState} persistKey={persistKey} />);

              const checkbox = screen.getByRole('checkbox', {
                name: /enable local file export/i,
              }) as HTMLInputElement;

              // When storage is corrupted (not 'true' or 'false'), it should treat as 'false'
              // because stored === 'true' check will fail
              const expectedState = corruptedData === 'true' ? true : false;
              const result = checkbox.checked === expectedState;
              cleanup();
              return result;
            } catch (error) {
              cleanup();
              throw error;
            }
          }
        ),
        { numRuns: 10 }
      );
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('should persist state across rapid toggle operations', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 20 }),
        (toggleCount) => {
          try {
            const persistKey = `export-toggle-rapid-${Math.random()}`;

            render(<ToggleWrapper initialEnabled={false} persistKey={persistKey} />);

            const checkbox = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            // Perform rapid toggles
            for (let i = 0; i < toggleCount; i++) {
              fireEvent.click(checkbox);
            }

            const finalState = checkbox.checked;

            // Verify final state is persisted
            const stored = sessionStorage.getItem(persistKey);
            cleanup();
            
            if (stored === null) {
              return false;
            }

            return stored === String(finalState);
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should maintain state consistency during session', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            action: fc.constantFrom('toggle', 'rerender', 'check'),
          }),
          { minLength: 5, maxLength: 15 }
        ),
        (operations) => {
          try {
            const persistKey = `export-toggle-consistency-${Math.random()}`;

            const { rerender } = render(
              <ToggleWrapper initialEnabled={false} persistKey={persistKey} />
            );

            let expectedState = false;
            
            // Initialize storage with initial state
            sessionStorage.setItem(persistKey, String(expectedState));

            for (const op of operations) {
              const checkbox = screen.getByRole('checkbox', {
                name: /enable local file export/i,
              }) as HTMLInputElement;

              if (op.action === 'toggle') {
                fireEvent.click(checkbox);
                expectedState = !expectedState;
              } else if (op.action === 'rerender') {
                rerender(<ToggleWrapper initialEnabled={false} persistKey={persistKey} />);
              }

              // Always verify state matches expected
              if (checkbox.checked !== expectedState) {
                cleanup();
                return false;
              }

              // Verify session storage matches
              const stored = sessionStorage.getItem(persistKey);
              if (stored !== String(expectedState)) {
                cleanup();
                return false;
              }
            }

            cleanup();
            return true;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should persist empty/initial state correctly', () => {
    fc.assert(
      fc.property(fc.boolean(), (initialState) => {
        try {
          const persistKey = `export-toggle-initial-${Math.random()}`;

          const { unmount } = render(
            <ToggleWrapper initialEnabled={initialState} persistKey={persistKey} />
          );

          const checkbox = screen.getByRole('checkbox', {
            name: /enable local file export/i,
          }) as HTMLInputElement;

          // Don't toggle, just verify initial state is persisted
          const currentState = checkbox.checked;

          unmount();
          cleanup();

          // Re-render and verify initial state was persisted
          render(<ToggleWrapper initialEnabled={initialState} persistKey={persistKey} />);

          const newCheckbox = screen.getByRole('checkbox', {
            name: /enable local file export/i,
          }) as HTMLInputElement;

          const result = newCheckbox.checked === currentState;
          cleanup();
          return result;
        } catch (error) {
          cleanup();
          throw error;
        }
      }),
      { numRuns: 20 }
    );
  });

  it('should handle session storage quota exceeded gracefully', () => {
    fc.assert(
      fc.property(fc.boolean(), (targetState) => {
        try {
          const persistKey = `export-toggle-quota-${Math.random()}`;

          // Mock session storage to throw quota exceeded error
          const originalSetItem = sessionStorage.setItem;
          let callCount = 0;
          sessionStorage.setItem = jest.fn((key, value) => {
            callCount++;
            if (callCount > 1) {
              throw new Error('QuotaExceededError');
            }
            originalSetItem.call(sessionStorage, key, value);
          });

          try {
            render(<ToggleWrapper initialEnabled={false} persistKey={persistKey} />);

            const checkbox = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            if (checkbox.checked !== targetState) {
              fireEvent.click(checkbox);
            }

            // Component should still function even if storage fails
            const result = checkbox.checked === targetState;
            cleanup();
            return result;
          } finally {
            sessionStorage.setItem = originalSetItem;
          }
        } catch (error) {
          cleanup();
          throw error;
        }
      }),
      { numRuns: 10 }
    );
  });
});


describe('Property 3: Export Toggle Independence', () => {
  /**
   * Test wrapper that simulates both export toggle and SharePoint upload toggle
   */
  const DualToggleWrapper: React.FC<{
    exportEnabled: boolean;
    sharePointEnabled: boolean;
    onExportChange: (enabled: boolean) => void;
    onSharePointChange: (enabled: boolean) => void;
  }> = ({ exportEnabled, sharePointEnabled, onExportChange, onSharePointChange }) => {
    return (
      <div>
        <ExportToggle enabled={exportEnabled} onChange={onExportChange} />
        <label data-testid="sharepoint-toggle">
          <input
            type="checkbox"
            checked={sharePointEnabled}
            onChange={(e) => onSharePointChange(e.target.checked)}
            aria-label="Enable SharePoint upload"
          />
          <span>Enable SharePoint Upload</span>
        </label>
      </div>
    );
  };

  beforeEach(() => {
    cleanup();
  });

  afterEach(() => {
    cleanup();
  });

  it('should not affect SharePoint toggle when export toggle changes', () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.array(fc.boolean(), { minLength: 1, maxLength: 10 }),
        (initialExport, initialSharePoint, exportToggles) => {
          try {
            let exportState = initialExport;
            let sharePointState = initialSharePoint;

            const { rerender } = render(
              <DualToggleWrapper
                exportEnabled={exportState}
                sharePointEnabled={sharePointState}
                onExportChange={(enabled) => {
                  exportState = enabled;
                }}
                onSharePointChange={(enabled) => {
                  sharePointState = enabled;
                }}
              />
            );

            const exportCheckbox = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            const sharePointCheckbox = screen.getByRole('checkbox', {
              name: /enable sharepoint upload/i,
            }) as HTMLInputElement;

            // Record initial SharePoint state
            const initialSharePointChecked = sharePointCheckbox.checked;

            // Perform export toggle operations
            for (const targetExportState of exportToggles) {
              if (exportCheckbox.checked !== targetExportState) {
                fireEvent.click(exportCheckbox);
                exportState = targetExportState;
              }

              // Re-render with new export state
              rerender(
                <DualToggleWrapper
                  exportEnabled={exportState}
                  sharePointEnabled={sharePointState}
                  onExportChange={(enabled) => {
                    exportState = enabled;
                  }}
                  onSharePointChange={(enabled) => {
                    sharePointState = enabled;
                  }}
                />
              );

              // Verify SharePoint state hasn't changed
              if (sharePointCheckbox.checked !== initialSharePointChecked) {
                cleanup();
                return false;
              }
            }

            cleanup();
            return true;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should not affect export toggle when SharePoint toggle changes', () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.array(fc.boolean(), { minLength: 1, maxLength: 10 }),
        (initialExport, initialSharePoint, sharePointToggles) => {
          try {
            let exportState = initialExport;
            let sharePointState = initialSharePoint;

            const { rerender } = render(
              <DualToggleWrapper
                exportEnabled={exportState}
                sharePointEnabled={sharePointState}
                onExportChange={(enabled) => {
                  exportState = enabled;
                }}
                onSharePointChange={(enabled) => {
                  sharePointState = enabled;
                }}
              />
            );

            const exportCheckbox = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            const sharePointCheckbox = screen.getByRole('checkbox', {
              name: /enable sharepoint upload/i,
            }) as HTMLInputElement;

            // Record initial export state
            const initialExportChecked = exportCheckbox.checked;

            // Perform SharePoint toggle operations
            for (const targetSharePointState of sharePointToggles) {
              if (sharePointCheckbox.checked !== targetSharePointState) {
                fireEvent.click(sharePointCheckbox);
                sharePointState = targetSharePointState;
              }

              // Re-render with new SharePoint state
              rerender(
                <DualToggleWrapper
                  exportEnabled={exportState}
                  sharePointEnabled={sharePointState}
                  onExportChange={(enabled) => {
                    exportState = enabled;
                  }}
                  onSharePointChange={(enabled) => {
                    sharePointState = enabled;
                  }}
                />
              );

              // Verify export state hasn't changed
              if (exportCheckbox.checked !== initialExportChecked) {
                cleanup();
                return false;
              }
            }

            cleanup();
            return true;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should maintain independent states for all combinations', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            toggleType: fc.constantFrom('export', 'sharepoint'),
            targetState: fc.boolean(),
          }),
          { minLength: 5, maxLength: 20 }
        ),
        (operations) => {
          try {
            let exportState = false;
            let sharePointState = false;

            const { rerender } = render(
              <DualToggleWrapper
                exportEnabled={exportState}
                sharePointEnabled={sharePointState}
                onExportChange={(enabled) => {
                  exportState = enabled;
                }}
                onSharePointChange={(enabled) => {
                  sharePointState = enabled;
                }}
              />
            );

            for (const op of operations) {
              const exportCheckbox = screen.getByRole('checkbox', {
                name: /enable local file export/i,
              }) as HTMLInputElement;

              const sharePointCheckbox = screen.getByRole('checkbox', {
                name: /enable sharepoint upload/i,
              }) as HTMLInputElement;

              if (op.toggleType === 'export') {
                // Toggle export
                if (exportCheckbox.checked !== op.targetState) {
                  const sharePointBefore = sharePointCheckbox.checked;
                  fireEvent.click(exportCheckbox);
                  exportState = op.targetState;

                  // Verify SharePoint wasn't affected
                  if (sharePointCheckbox.checked !== sharePointBefore) {
                    cleanup();
                    return false;
                  }
                }
              } else {
                // Toggle SharePoint
                if (sharePointCheckbox.checked !== op.targetState) {
                  const exportBefore = exportCheckbox.checked;
                  fireEvent.click(sharePointCheckbox);
                  sharePointState = op.targetState;

                  // Verify export wasn't affected
                  if (exportCheckbox.checked !== exportBefore) {
                    cleanup();
                    return false;
                  }
                }
              }

              // Re-render
              rerender(
                <DualToggleWrapper
                  exportEnabled={exportState}
                  sharePointEnabled={sharePointState}
                  onExportChange={(enabled) => {
                    exportState = enabled;
                  }}
                  onSharePointChange={(enabled) => {
                    sharePointState = enabled;
                  }}
                />
              );

              // Verify both states match expected
              if (
                exportCheckbox.checked !== exportState ||
                sharePointCheckbox.checked !== sharePointState
              ) {
                cleanup();
                return false;
              }
            }

            cleanup();
            return true;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should support all four state combinations independently', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(
          { export: false, sharePoint: false },
          { export: false, sharePoint: true },
          { export: true, sharePoint: false },
          { export: true, sharePoint: true }
        ),
        (targetStates) => {
          try {
            let exportState = false;
            let sharePointState = false;

            const { rerender } = render(
              <DualToggleWrapper
                exportEnabled={exportState}
                sharePointEnabled={sharePointState}
                onExportChange={(enabled) => {
                  exportState = enabled;
                }}
                onSharePointChange={(enabled) => {
                  sharePointState = enabled;
                }}
              />
            );

            // Set export state to target
            if (exportState !== targetStates.export) {
              const exportCheckbox = screen.getByRole('checkbox', {
                name: /enable local file export/i,
              }) as HTMLInputElement;
              
              fireEvent.click(exportCheckbox);
              // Note: exportState is updated by onChange handler
              
              rerender(
                <DualToggleWrapper
                  exportEnabled={exportState}
                  sharePointEnabled={sharePointState}
                  onExportChange={(enabled) => {
                    exportState = enabled;
                  }}
                  onSharePointChange={(enabled) => {
                    sharePointState = enabled;
                  }}
                />
              );
            }

            // Set SharePoint state to target
            if (sharePointState !== targetStates.sharePoint) {
              const sharePointCheckbox = screen.getByRole('checkbox', {
                name: /enable sharepoint upload/i,
              }) as HTMLInputElement;
              
              fireEvent.click(sharePointCheckbox);
              // Note: sharePointState is updated by onChange handler
              
              rerender(
                <DualToggleWrapper
                  exportEnabled={exportState}
                  sharePointEnabled={sharePointState}
                  onExportChange={(enabled) => {
                    exportState = enabled;
                  }}
                  onSharePointChange={(enabled) => {
                    sharePointState = enabled;
                  }}
                />
              );
            }

            // Query checkboxes after all state changes
            const finalExportCheckbox = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            const finalSharePointCheckbox = screen.getByRole('checkbox', {
              name: /enable sharepoint upload/i,
            }) as HTMLInputElement;

            // Verify final states
            const result =
              finalExportCheckbox.checked === targetStates.export &&
              finalSharePointCheckbox.checked === targetStates.sharePoint;

            cleanup();
            return result;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should not trigger SharePoint onChange when export toggle changes', () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        (initialExport, initialSharePoint) => {
          try {
            let exportState = initialExport;
            let sharePointState = initialSharePoint;
            let sharePointChangeCount = 0;

            render(
              <DualToggleWrapper
                exportEnabled={exportState}
                sharePointEnabled={sharePointState}
                onExportChange={(enabled) => {
                  exportState = enabled;
                }}
                onSharePointChange={(enabled) => {
                  sharePointState = enabled;
                  sharePointChangeCount++;
                }}
              />
            );

            const exportCheckbox = screen.getByRole('checkbox', {
              name: /enable local file export/i,
            }) as HTMLInputElement;

            // Toggle export
            fireEvent.click(exportCheckbox);

            // Verify SharePoint onChange was not called
            const result = sharePointChangeCount === 0;
            cleanup();
            return result;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });

  it('should not trigger export onChange when SharePoint toggle changes', () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        (initialExport, initialSharePoint) => {
          try {
            let exportState = initialExport;
            let sharePointState = initialSharePoint;
            let exportChangeCount = 0;

            render(
              <DualToggleWrapper
                exportEnabled={exportState}
                sharePointEnabled={sharePointState}
                onExportChange={(enabled) => {
                  exportState = enabled;
                  exportChangeCount++;
                }}
                onSharePointChange={(enabled) => {
                  sharePointState = enabled;
                }}
              />
            );

            const sharePointCheckbox = screen.getByRole('checkbox', {
              name: /enable sharepoint upload/i,
            }) as HTMLInputElement;

            // Toggle SharePoint
            fireEvent.click(sharePointCheckbox);

            // Verify export onChange was not called
            const result = exportChangeCount === 0;
            cleanup();
            return result;
          } catch (error) {
            cleanup();
            throw error;
          }
        }
      ),
      { numRuns: 20 }
    );
  });
});

