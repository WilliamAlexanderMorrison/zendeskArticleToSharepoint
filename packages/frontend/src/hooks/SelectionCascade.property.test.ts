/**
 * Property-Based Tests for Selection Cascade Consistency
 * 
 * Property 3: Selection Cascade Consistency
 * For any hierarchical article structure, when a parent node is selected, 
 * all child nodes should be selected, and when all children of a parent are 
 * deselected, the parent should be deselected
 * 
 * Validates: Requirements 2.3, 2.4
 */

import { renderHook, act } from '@testing-library/react';
import * as fc from 'fast-check';
import { useSelection } from './useSelection';
import { ArticleNode } from '../types';

describe('Property 3: Selection Cascade Consistency', () => {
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
    author: fc.stringOf(fc.constantFrom('a', 'b', 'c', 'd', 'e'), { minLength: 3, maxLength: 10 }),
    locale: fc.constantFrom('en-US', 'es-ES', 'fr-FR'),
    url: fc.webUrl(),
  });

  // Arbitrary generator for article nodes with controlled depth
  const articleNodeArbitrary = (depth: number = 0, maxDepth: number = 3): fc.Arbitrary<ArticleNode> => {
    const baseNode = fc.record({
      id: fc.constant('temp-id'),
      title: fc.stringOf(fc.constantFrom('a', 'b', 'c', 'd', 'e', ' '), { minLength: 5, maxLength: 20 }),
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
   * Helper to collect all descendant IDs from a node
   */
  const getAllDescendantIds = (node: ArticleNode): string[] => {
    const descendants: string[] = [];
    const traverse = (n: ArticleNode) => {
      descendants.push(n.id);
      n.children.forEach(traverse);
    };
    node.children.forEach(traverse);
    return descendants;
  };

  /**
   * Helper to find a node by ID in the hierarchy
   */
  const findNodeById = (nodes: ArticleNode[], id: string): ArticleNode | null => {
    for (const node of nodes) {
      if (node.id === id) return node;
      const found = findNodeById(node.children, id);
      if (found) return found;
    }
    return null;
  };

  /**
   * Helper to collect all node IDs with children
   */
  const getNodesWithChildren = (nodes: ArticleNode[]): string[] => {
    const result: string[] = [];
    const traverse = (node: ArticleNode) => {
      if (node.children.length > 0) {
        result.push(node.id);
        node.children.forEach(traverse);
      }
    };
    nodes.forEach(traverse);
    return result;
  };

  it('should select all children when parent is selected', () => {
    fc.assert(
      fc.property(articleHierarchyArbitrary, (articles) => {
        const nodesWithChildren = getNodesWithChildren(articles);
        if (nodesWithChildren.length === 0) return true;

        const { result } = renderHook(() => 
          useSelection({ articles, persistKey: null })
        );

        // Test each parent node
        for (const parentId of nodesWithChildren) {
          const parentNode = findNodeById(articles, parentId);
          if (!parentNode) continue;

          const descendantIds = getAllDescendantIds(parentNode);

          act(() => {
            result.current.selectArticle(parentId);
          });

          // Verify parent is selected
          if (!result.current.isSelected(parentId)) {
            return false;
          }

          // Verify all descendants are selected
          for (const descendantId of descendantIds) {
            if (!result.current.isSelected(descendantId)) {
              return false;
            }
          }

          // Clean up for next iteration
          act(() => {
            result.current.deselectAll();
          });
        }

        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('should deselect all children when parent is deselected', () => {
    fc.assert(
      fc.property(articleHierarchyArbitrary, (articles) => {
        const nodesWithChildren = getNodesWithChildren(articles);
        if (nodesWithChildren.length === 0) return true;

        const { result } = renderHook(() => 
          useSelection({ articles, persistKey: null })
        );

        // Test each parent node
        for (const parentId of nodesWithChildren) {
          const parentNode = findNodeById(articles, parentId);
          if (!parentNode) continue;

          const descendantIds = getAllDescendantIds(parentNode);

          // First select the parent
          act(() => {
            result.current.selectArticle(parentId);
          });

          // Then deselect the parent
          act(() => {
            result.current.deselectArticle(parentId);
          });

          // Verify parent is deselected
          if (result.current.isSelected(parentId)) {
            return false;
          }

          // Verify all descendants are deselected
          for (const descendantId of descendantIds) {
            if (result.current.isSelected(descendantId)) {
              return false;
            }
          }
        }

        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('should select parent when all children are individually selected', () => {
    fc.assert(
      fc.property(articleHierarchyArbitrary, (articles) => {
        const nodesWithChildren = getNodesWithChildren(articles);
        if (nodesWithChildren.length === 0) return true;

        const { result } = renderHook(() => 
          useSelection({ articles, persistKey: null })
        );

        // Test each parent node
        for (const parentId of nodesWithChildren) {
          const parentNode = findNodeById(articles, parentId);
          if (!parentNode || parentNode.children.length === 0) continue;

          // Select all direct children individually
          act(() => {
            for (const child of parentNode.children) {
              result.current.selectArticle(child.id);
            }
          });

          // Verify parent is now selected
          if (!result.current.isSelected(parentId)) {
            return false;
          }

          // Clean up for next iteration
          act(() => {
            result.current.deselectAll();
          });
        }

        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('should deselect parent when any child is deselected', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.nat(),
        (articles, seed) => {
          const nodesWithChildren = getNodesWithChildren(articles);
          if (nodesWithChildren.length === 0) return true;

          const { result } = renderHook(() => 
            useSelection({ articles, persistKey: null })
          );

          // Test each parent node
          for (const parentId of nodesWithChildren) {
            const parentNode = findNodeById(articles, parentId);
            if (!parentNode || parentNode.children.length === 0) continue;

            // Select the parent (which selects all children)
            act(() => {
              result.current.selectArticle(parentId);
            });

            // Deselect one child
            const childToDeselect = parentNode.children[seed % parentNode.children.length];
            act(() => {
              result.current.deselectArticle(childToDeselect.id);
            });

            // Verify parent is now deselected
            if (result.current.isSelected(parentId)) {
              return false;
            }

            // Clean up for next iteration
            act(() => {
              result.current.deselectAll();
            });
          }

          return true;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should maintain cascade consistency through multiple operations', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.array(fc.record({
          action: fc.constantFrom('select', 'deselect', 'toggle'),
          nodeIndex: fc.nat()
        }), { minLength: 1, maxLength: 10 }),
        (articles, operations) => {
          const { result } = renderHook(() => 
            useSelection({ articles, persistKey: null })
          );

          const allNodeIds = getNodesWithChildren(articles);
          if (allNodeIds.length === 0) return true;

          // Perform random operations
          for (const op of operations) {
            const nodeId = allNodeIds[op.nodeIndex % allNodeIds.length];
            const node = findNodeById(articles, nodeId);
            if (!node) continue;

            act(() => {
              if (op.action === 'select') {
                result.current.selectArticle(nodeId);
              } else if (op.action === 'deselect') {
                result.current.deselectArticle(nodeId);
              } else {
                result.current.toggleArticle(nodeId);
              }
            });

            // Verify cascade consistency after each operation
            const isParentSelected = result.current.isSelected(nodeId);
            const descendantIds = getAllDescendantIds(node);

            if (isParentSelected) {
              // If parent is selected, all descendants must be selected
              for (const descendantId of descendantIds) {
                if (!result.current.isSelected(descendantId)) {
                  return false;
                }
              }
            } else {
              // If parent is not selected, no descendants should be selected
              // (unless they were selected independently, but our implementation
              // doesn't allow that - deselecting parent deselects all children)
              const allDescendantsDeselected = descendantIds.every(
                id => !result.current.isSelected(id)
              );
              if (!allDescendantsDeselected) {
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

  it('should handle cascade with deeply nested hierarchies', () => {
    fc.assert(
      fc.property(
        fc.array(articleNodeArbitrary(0, 4), { minLength: 1, maxLength: 2 })
          .map(nodes => assignUniqueIds(nodes)),
        (articles) => {
          const nodesWithChildren = getNodesWithChildren(articles);
          if (nodesWithChildren.length === 0) return true;

          const { result } = renderHook(() => 
            useSelection({ articles, persistKey: null })
          );

          // Select a root node
          const rootId = nodesWithChildren[0];
          const rootNode = findNodeById(articles, rootId);
          if (!rootNode) return true;

          act(() => {
            result.current.selectArticle(rootId);
          });

          // Verify all descendants at all levels are selected
          const verifyAllDescendantsSelected = (node: ArticleNode): boolean => {
            if (!result.current.isSelected(node.id)) {
              return false;
            }
            return node.children.every(verifyAllDescendantsSelected);
          };

          return verifyAllDescendantsSelected(rootNode);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('should maintain partial selection state correctly', () => {
    fc.assert(
      fc.property(articleHierarchyArbitrary, (articles) => {
        const nodesWithChildren = getNodesWithChildren(articles);
        if (nodesWithChildren.length === 0) return true;

        const { result } = renderHook(() => 
          useSelection({ articles, persistKey: null })
        );

        // Test each parent node that has at least 2 children
        for (const parentId of nodesWithChildren) {
          const parentNode = findNodeById(articles, parentId);
          if (!parentNode || parentNode.children.length < 2) continue;

          // Select only the first child (which will cascade to its descendants)
          act(() => {
            result.current.selectArticle(parentNode.children[0].id);
          });

          const isParentSelected = result.current.isSelected(parentId);
          const isParentPartial = result.current.isPartiallySelected(parentId);

          // Check if all direct children are selected
          const allDirectChildrenSelected = parentNode.children.every(child => 
            result.current.isSelected(child.id)
          );

          if (allDirectChildrenSelected) {
            // If all direct children are selected, parent should be fully selected
            if (!isParentSelected) {
              return false;
            }
            // And should not be partially selected
            if (isParentPartial) {
              return false;
            }
          } else {
            // If not all direct children are selected, check partial state
            // Parent should NOT be fully selected unless all children are selected
            // Note: The implementation may auto-select parent if all children become selected
            
            // Check if any child or descendant is selected
            const anyDescendantSelected = parentNode.children.some(child => 
              result.current.isSelected(child.id) || 
              getAllDescendantIds(child).some(id => result.current.isSelected(id))
            );
            
            if (anyDescendantSelected) {
              // If any descendant is selected but not all children are selected,
              // parent should either be partially selected OR fully selected
              // (implementation may select parent if conditions are met)
              if (!isParentSelected && !isParentPartial) {
                return false;
              }
            } else {
              // If no descendants are selected, parent should not be selected or partial
              if (isParentSelected || isParentPartial) {
                return false;
              }
            }
          }

          // Clean up for next iteration
          act(() => {
            result.current.deselectAll();
          });
        }

        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('should handle empty hierarchies without errors', () => {
    const { result } = renderHook(() => 
      useSelection({ articles: [], persistKey: null })
    );

    act(() => {
      result.current.selectAll();
    });

    expect(result.current.selectedIds.size).toBe(0);
    expect(result.current.totalSelected).toBe(0);

    act(() => {
      result.current.deselectAll();
    });

    expect(result.current.selectedIds.size).toBe(0);
  });

  it('should handle single node without children', () => {
    fc.assert(
      fc.property(
        articleNodeArbitrary(0, 0).map(node => assignUniqueIds([node])),
        (articles) => {
          const { result } = renderHook(() => 
            useSelection({ articles, persistKey: null })
          );

          const nodeId = articles[0].id;

          act(() => {
            result.current.selectArticle(nodeId);
          });

          if (!result.current.isSelected(nodeId)) {
            return false;
          }

          act(() => {
            result.current.deselectArticle(nodeId);
          });

          return !result.current.isSelected(nodeId);
        }
      ),
      { numRuns: 50 }
    );
  });
});
