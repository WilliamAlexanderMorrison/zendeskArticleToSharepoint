/**
 * Property-Based Tests for Selection State Persistence
 * 
 * Property 4: Selection State Persistence
 * For any user session, selection states should remain unchanged throughout 
 * the session until migration completion, regardless of other UI operations performed
 * 
 * Validates: Requirements 2.5
 */

import { renderHook, act } from '@testing-library/react';
import * as fc from 'fast-check';
import { useSelection } from './useSelection';
import { ArticleNode } from '../types';

describe('Property 4: Selection State Persistence', () => {
  // Helper to assign unique IDs and parent relationships
  const assignUniqueIds = (nodes: ArticleNode[], counter = { value: 0 }, parentId?: string): ArticleNode[] => {
    return nodes.map(node => {
      const id = `node-${counter.value}`;
      counter.value++;
      
      return {
        ...node,
        id,
        parentId,
        children: assignUniqueIds(node.children, counter, id),
      };
    });
  };

  // Arbitrary generator for article metadata
  const metadataArbitrary = fc.record({
    createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') }),
    updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') }),
    author: fc.string({ minLength: 3, maxLength: 10 }),
    locale: fc.constantFrom('en-US', 'es-ES', 'fr-FR'),
    url: fc.webUrl(),
  });

  // Arbitrary generator for article nodes with controlled depth
  const articleNodeArbitrary = (depth: number = 0, maxDepth: number = 3): fc.Arbitrary<ArticleNode> => {
    const baseNode = fc.record({
      id: fc.constant('temp-id'),
      title: fc.string({ minLength: 5, maxLength: 20 }),
      type: fc.constantFrom('category' as const, 'section' as const, 'article' as const),
      metadata: metadataArbitrary,
      selected: fc.constant(false),
      expanded: fc.constant(false),
      parentId: fc.constant(undefined as string | undefined),
    });

    if (depth >= maxDepth) {
      return baseNode.map(node => ({
        ...node,
        type: 'article' as const,
        children: [],
      }));
    }

    return baseNode.chain(node => {
      const maxChildren = node.type === 'category' ? 3 : node.type === 'section' ? 4 : 0;
      
      if (maxChildren === 0) {
        return fc.constant({
          ...node,
          children: [],
        });
      }

      return fc.array(
        articleNodeArbitrary(depth + 1, maxDepth),
        { minLength: 1, maxLength: maxChildren }
      ).map(children => ({
        ...node,
        children,
      }));
    });
  };

  // Generator for article hierarchies
  const articleHierarchyArbitrary = fc.array(
    articleNodeArbitrary(0, 2),
    { minLength: 1, maxLength: 3 }
  ).map(nodes => assignUniqueIds(nodes));

  /**
   * Helper to collect all node IDs from the hierarchy
   */
  const getAllNodeIds = (nodes: ArticleNode[]): string[] => {
    const ids: string[] = [];
    const traverse = (node: ArticleNode) => {
      ids.push(node.id);
      node.children.forEach(traverse);
    };
    nodes.forEach(traverse);
    return ids;
  };

  beforeEach(() => {
    // Clear session storage before each test
    sessionStorage.clear();
  });

  afterEach(() => {
    // Clean up session storage after each test
    sessionStorage.clear();
  });

  it('should persist selection state across hook re-renders', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.array(fc.nat(), { minLength: 1, maxLength: 5 }),
        (articles, selectionIndices) => {
          const allNodeIds = getAllNodeIds(articles);
          if (allNodeIds.length === 0) return true;

          const persistKey = `test-persist-${Math.random()}`;

          // First render: select some articles
          const { result: result1, unmount } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          const selectedIds = selectionIndices
            .map(idx => allNodeIds[idx % allNodeIds.length])
            .slice(0, Math.min(3, allNodeIds.length));

          act(() => {
            selectedIds.forEach(id => result1.current.selectArticle(id));
          });

          const snapshot1 = new Set(result1.current.selectedIds);

          // Unmount the hook
          unmount();

          // Second render: should restore selection from session storage
          const { result: result2 } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          const snapshot2 = new Set(result2.current.selectedIds);

          // Verify selection state is identical
          if (snapshot1.size !== snapshot2.size) {
            return false;
          }

          for (const id of snapshot1) {
            if (!snapshot2.has(id)) {
              return false;
            }
          }

          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should maintain selection state after component re-renders without unmounting', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.array(fc.nat(), { minLength: 1, maxLength: 5 }),
        (articles, selectionIndices) => {
          const allNodeIds = getAllNodeIds(articles);
          if (allNodeIds.length === 0) return true;

          const { result, rerender } = renderHook(() => 
            useSelection({ articles, persistKey: `test-${Math.random()}` })
          );

          const selectedIds = selectionIndices
            .map(idx => allNodeIds[idx % allNodeIds.length])
            .slice(0, Math.min(3, allNodeIds.length));

          act(() => {
            selectedIds.forEach(id => result.current.selectArticle(id));
          });

          const snapshot1 = new Set(result.current.selectedIds);

          // Force re-render
          rerender();

          const snapshot2 = new Set(result.current.selectedIds);

          // Verify selection state is unchanged
          if (snapshot1.size !== snapshot2.size) {
            return false;
          }

          for (const id of snapshot1) {
            if (!snapshot2.has(id)) {
              return false;
            }
          }

          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should persist selection state across multiple selection operations', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.array(fc.record({
          action: fc.constantFrom('select', 'deselect', 'toggle'),
          nodeIndex: fc.nat()
        }), { minLength: 1, maxLength: 10 }),
        (articles, operations) => {
          const allNodeIds = getAllNodeIds(articles);
          if (allNodeIds.length === 0) return true;

          const persistKey = `test-multi-${Math.random()}`;

          const { result, unmount } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          // Perform operations
          act(() => {
            operations.forEach(op => {
              const nodeId = allNodeIds[op.nodeIndex % allNodeIds.length];
              if (op.action === 'select') {
                result.current.selectArticle(nodeId);
              } else if (op.action === 'deselect') {
                result.current.deselectArticle(nodeId);
              } else {
                result.current.toggleArticle(nodeId);
              }
            });
          });

          const snapshot1 = new Set(result.current.selectedIds);

          unmount();

          // Re-render and verify persistence
          const { result: result2 } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          const snapshot2 = new Set(result2.current.selectedIds);

          if (snapshot1.size !== snapshot2.size) {
            return false;
          }

          for (const id of snapshot1) {
            if (!snapshot2.has(id)) {
              return false;
            }
          }

          return true;
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should maintain separate persistence for different persist keys', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.nat(),
        fc.nat(),
        (articles, idx1, idx2) => {
          const allNodeIds = getAllNodeIds(articles);
          if (allNodeIds.length < 2) return true;

          const persistKey1 = `test-key1-${Math.random()}`;
          const persistKey2 = `test-key2-${Math.random()}`;

          // First hook with first persist key
          const { result: result1, unmount: unmount1 } = renderHook(() => 
            useSelection({ articles, persistKey: persistKey1 })
          );

          const nodeId1 = allNodeIds[idx1 % allNodeIds.length];
          act(() => {
            result1.current.selectArticle(nodeId1);
          });

          const snapshot1 = new Set(result1.current.selectedIds);
          unmount1();

          // Second hook with second persist key
          const { result: result2, unmount: unmount2 } = renderHook(() => 
            useSelection({ articles, persistKey: persistKey2 })
          );

          const nodeId2 = allNodeIds[idx2 % allNodeIds.length];
          if (nodeId2 !== nodeId1) {
            act(() => {
              result2.current.selectArticle(nodeId2);
            });
          }

          const snapshot2 = new Set(result2.current.selectedIds);
          unmount2();

          // Re-render both and verify they maintain separate states
          const { result: result1b } = renderHook(() => 
            useSelection({ articles, persistKey: persistKey1 })
          );

          const { result: result2b } = renderHook(() => 
            useSelection({ articles, persistKey: persistKey2 })
          );

          const snapshot1b = new Set(result1b.current.selectedIds);
          const snapshot2b = new Set(result2b.current.selectedIds);

          // Verify first key's state is preserved
          if (snapshot1.size !== snapshot1b.size) {
            return false;
          }
          for (const id of snapshot1) {
            if (!snapshot1b.has(id)) {
              return false;
            }
          }

          // Verify second key's state is preserved
          if (snapshot2.size !== snapshot2b.size) {
            return false;
          }
          for (const id of snapshot2) {
            if (!snapshot2b.has(id)) {
              return false;
            }
          }

          return true;
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should not persist when persistKey is null', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.array(fc.nat(), { minLength: 1, maxLength: 3 }),
        (articles, selectionIndices) => {
          const allNodeIds = getAllNodeIds(articles);
          if (allNodeIds.length === 0) return true;

          const { result, unmount } = renderHook(() => 
            useSelection({ articles, persistKey: null })
          );

          const selectedIds = selectionIndices
            .map(idx => allNodeIds[idx % allNodeIds.length])
            .slice(0, Math.min(2, allNodeIds.length));

          act(() => {
            selectedIds.forEach(id => result.current.selectArticle(id));
          });

          unmount();

          // Re-render without persistence should start fresh
          const { result: result2 } = renderHook(() => 
            useSelection({ articles, persistKey: null })
          );

          // Should have no selection (empty state)
          return result2.current.selectedIds.size === 0;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should persist selection state through bulk operations', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.constantFrom('selectAll', 'deselectAll'),
        (articles, bulkOperation) => {
          const allNodeIds = getAllNodeIds(articles);
          if (allNodeIds.length === 0) return true;

          const persistKey = `test-bulk-${Math.random()}`;

          const { result, unmount } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          act(() => {
            if (bulkOperation === 'selectAll') {
              result.current.selectAll();
            } else {
              result.current.deselectAll();
            }
          });

          const snapshot1 = new Set(result.current.selectedIds);

          unmount();

          // Re-render and verify persistence
          const { result: result2 } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          const snapshot2 = new Set(result2.current.selectedIds);

          if (snapshot1.size !== snapshot2.size) {
            return false;
          }

          for (const id of snapshot1) {
            if (!snapshot2.has(id)) {
              return false;
            }
          }

          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should handle corrupted session storage gracefully', () => {
    // Mock console.error to suppress expected error messages during this test
    const originalConsoleError = console.error;
    console.error = jest.fn();

    try {
      fc.assert(
        fc.property(
          articleHierarchyArbitrary,
          fc.string({ minLength: 1, maxLength: 50 }),
          (articles, corruptedData) => {
            const persistKey = `test-corrupt-${Math.random()}`;

            // Manually corrupt session storage
            sessionStorage.setItem(persistKey, corruptedData);

            const { result } = renderHook(() => 
              useSelection({ articles, persistKey })
            );

            // Should initialize with empty selection despite corrupted data
            return result.current.selectedIds.size === 0;
          }
        ),
        { numRuns: 50 }
      );
    } finally {
      // Restore console.error
      console.error = originalConsoleError;
    }
  });

  it('should persist selection state with cascading selections', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.nat(),
        (articles, parentIndex) => {
          const allNodeIds = getAllNodeIds(articles);
          if (allNodeIds.length === 0) return true;

          const persistKey = `test-cascade-${Math.random()}`;

          const { result, unmount } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          const parentId = allNodeIds[parentIndex % allNodeIds.length];

          act(() => {
            result.current.selectArticle(parentId);
          });

          const snapshot1 = new Set(result.current.selectedIds);

          unmount();

          // Re-render and verify all cascaded selections are persisted
          const { result: result2 } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          const snapshot2 = new Set(result2.current.selectedIds);

          if (snapshot1.size !== snapshot2.size) {
            return false;
          }

          for (const id of snapshot1) {
            if (!snapshot2.has(id)) {
              return false;
            }
          }

          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should maintain selection state invariants after persistence', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.array(fc.nat(), { minLength: 1, maxLength: 5 }),
        (articles, selectionIndices) => {
          const allNodeIds = getAllNodeIds(articles);
          if (allNodeIds.length === 0) return true;

          const persistKey = `test-invariant-${Math.random()}`;

          const { result, unmount } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          const selectedIds = selectionIndices
            .map(idx => allNodeIds[idx % allNodeIds.length])
            .slice(0, Math.min(3, allNodeIds.length));

          act(() => {
            selectedIds.forEach(id => result.current.selectArticle(id));
          });

          const totalSelected1 = result.current.totalSelected;
          const partiallySelected1 = new Set(result.current.partiallySelectedIds);

          unmount();

          // Re-render and verify invariants are maintained
          const { result: result2 } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          const totalSelected2 = result2.current.totalSelected;
          const partiallySelected2 = new Set(result2.current.partiallySelectedIds);

          // Total selected count should be the same
          if (totalSelected1 !== totalSelected2) {
            return false;
          }

          // Partially selected nodes should be the same
          if (partiallySelected1.size !== partiallySelected2.size) {
            return false;
          }

          for (const id of partiallySelected1) {
            if (!partiallySelected2.has(id)) {
              return false;
            }
          }

          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should persist empty selection state', () => {
    fc.assert(
      fc.property(articleHierarchyArbitrary, (articles) => {
        const persistKey = `test-empty-${Math.random()}`;

        const { result, unmount } = renderHook(() => 
          useSelection({ articles, persistKey })
        );

        // Don't select anything
        expect(result.current.selectedIds.size).toBe(0);

        unmount();

        // Re-render and verify empty state is persisted
        const { result: result2 } = renderHook(() => 
          useSelection({ articles, persistKey })
        );

        return result2.current.selectedIds.size === 0;
      }),
      { numRuns: 50 }
    );
  });

  it('should update persisted state on every selection change', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.array(fc.nat(), { minLength: 2, maxLength: 5 }),
        (articles, selectionIndices) => {
          const allNodeIds = getAllNodeIds(articles);
          if (allNodeIds.length < 2) return true;

          const persistKey = `test-update-${Math.random()}`;

          const { result } = renderHook(() => 
            useSelection({ articles, persistKey })
          );

          // Select articles one by one and verify persistence after each
          for (let i = 0; i < Math.min(selectionIndices.length, 3); i++) {
            const nodeId = allNodeIds[selectionIndices[i] % allNodeIds.length];

            act(() => {
              result.current.selectArticle(nodeId);
            });

            // Check session storage was updated
            const stored = sessionStorage.getItem(persistKey);
            if (!stored) {
              return false;
            }

            const parsed = JSON.parse(stored);
            if (!Array.isArray(parsed)) {
              return false;
            }

            // Verify the stored state matches current state
            const storedSet = new Set(parsed);
            if (storedSet.size !== result.current.selectedIds.size) {
              return false;
            }

            for (const id of result.current.selectedIds) {
              if (!storedSet.has(id)) {
                return false;
              }
            }
          }

          return true;
        }
      ),
      { numRuns: 50 }
    );
  });
});
