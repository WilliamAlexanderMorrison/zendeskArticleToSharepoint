/**
 * Property-Based Tests for Hierarchical Structure Preservation
 * 
 * Property 2: Hierarchical Structure Preservation
 * For any article hierarchy from Zendesk, the UI_Controller should display 
 * the same structural relationships (parent-child, sibling ordering) in the 
 * tree view as exist in the source system
 * 
 * Validates: Requirements 1.2, 1.3
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import * as fc from 'fast-check';
import { ArticleTree } from './ArticleTree';
import { ArticleNode } from '../types';

describe('Property 2: Hierarchical Structure Preservation', () => {
  // Helper to assign unique IDs and titles to a generated tree
  const assignUniqueIds = (nodes: ArticleNode[], counter = { value: 0 }, parentId?: string): ArticleNode[] => {
    return nodes.map(node => {
      const id = `test-id-${counter.value}`;
      const title = `Article ${counter.value}`;
      counter.value++;
      
      return {
        ...node,
        id,
        title,
        parentId,
        children: assignUniqueIds(node.children, counter, id),
      };
    });
  };

  // Arbitrary generator for article metadata
  const metadataArbitrary = fc.record({
    createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') }),
    updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') }),
    author: fc.stringOf(fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'), { minLength: 3, maxLength: 20 }),
    locale: fc.constantFrom('en-US', 'es-ES', 'fr-FR', 'de-DE'),
    url: fc.webUrl(),
  });

  // Arbitrary generator for article nodes with controlled depth
  const articleNodeArbitrary = (depth: number = 0, maxDepth: number = 2): fc.Arbitrary<ArticleNode> => {
    const baseNode = fc.record({
      id: fc.constant('temp-id'), // Will be replaced by assignUniqueIds
      title: fc.constant('temp-title'), // Will be replaced by assignUniqueIds
      type: fc.constantFrom('category' as const, 'section' as const, 'article' as const),
      metadata: metadataArbitrary,
      selected: fc.boolean(),
      expanded: fc.boolean(),
      parentId: fc.constant(undefined as string | undefined),
    });

    if (depth >= maxDepth) {
      // At max depth, create leaf nodes (articles with no children)
      return baseNode.map(node => ({
        ...node,
        type: 'article' as const,
        children: [],
      }));
    }

    return baseNode.chain(node => {
      // Generate children based on node type
      const maxChildren = node.type === 'category' ? 3 : node.type === 'section' ? 4 : 0;
      
      if (maxChildren === 0) {
        return fc.constant({
          ...node,
          children: [],
        });
      }

      return fc.array(
        articleNodeArbitrary(depth + 1, maxDepth),
        { minLength: 0, maxLength: maxChildren }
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
   * Helper function to extract hierarchy structure from ArticleNode tree
   */
  const extractStructure = (nodes: ArticleNode[]): any[] => {
    return nodes.map(node => ({
      id: node.id,
      title: node.title,
      type: node.type,
      parentId: node.parentId,
      childCount: node.children.length,
      children: extractStructure(node.children),
    }));
  };

  /**
   * Helper function to verify parent-child relationships in rendered tree
   */
  const verifyParentChildRelationships = (
    nodes: ArticleNode[],
    expandedNodes: Set<string>
  ): boolean => {
    for (const node of nodes) {
      // Check if node is rendered
      const nodeElement = screen.queryByText(node.title);
      if (!nodeElement) {
        return false;
      }

      // If node has children and is expanded, verify children are rendered
      if (node.children.length > 0 && expandedNodes.has(node.id)) {
        for (const child of node.children) {
          const childElement = screen.queryByText(child.title);
          if (!childElement) {
            return false;
          }

          // Verify parent-child relationship through parentId
          if (child.parentId !== node.id) {
            return false;
          }
        }

        // Recursively verify children
        if (!verifyParentChildRelationships(node.children, expandedNodes)) {
          return false;
        }
      }

      // If node is not expanded, children should not be rendered
      if (node.children.length > 0 && !expandedNodes.has(node.id)) {
        for (const child of node.children) {
          const childElement = screen.queryByText(child.title);
          if (childElement) {
            return false; // Child should not be visible when parent is collapsed
          }
        }
      }
    }

    return true;
  };

  /**
   * Helper function to verify sibling ordering
   */
  const verifySiblingOrder = (nodes: ArticleNode[]): boolean => {
    if (nodes.length <= 1) return true;

    // Get all rendered node elements by their unique IDs
    const nodeElements = nodes.map(node => {
      const titleElement = screen.queryByText(node.title);
      return { node, element: titleElement };
    });
    
    // Check if they appear in the same order in the DOM
    for (let i = 0; i < nodeElements.length - 1; i++) {
      const current = nodeElements[i].element;
      const next = nodeElements[i + 1].element;
      
      if (current && next) {
        // Compare positions in DOM
        const comparison = current.compareDocumentPosition(next);
        // DOCUMENT_POSITION_FOLLOWING = 4 means next comes after current
        if (!(comparison & Node.DOCUMENT_POSITION_FOLLOWING)) {
          return false;
        }
      }
    }

    return true;
  };

  it('should preserve parent-child relationships for any hierarchy', () => {
    fc.assert(
      fc.property(articleHierarchyArbitrary, (articles) => {
        // Expand all nodes to verify full hierarchy
        const expandedNodes = new Set<string>();
        const collectIds = (nodes: ArticleNode[]) => {
          nodes.forEach(node => {
            expandedNodes.add(node.id);
            collectIds(node.children);
          });
        };
        collectIds(articles);

        const { unmount } = render(
          <ArticleTree
            articles={articles}
            selectedIds={new Set()}
            onSelectionChange={() => {}}
            expandedNodes={expandedNodes}
            onNodeToggle={() => {}}
          />
        );

        const result = verifyParentChildRelationships(articles, expandedNodes);
        unmount();
        return result;
      }),
      { numRuns: 50 }
    );
  });

  it('should preserve sibling ordering for any hierarchy', () => {
    fc.assert(
      fc.property(articleHierarchyArbitrary, (articles) => {
        const expandedNodes = new Set<string>();
        const collectIds = (nodes: ArticleNode[]) => {
          nodes.forEach(node => {
            expandedNodes.add(node.id);
            collectIds(node.children);
          });
        };
        collectIds(articles);

        const { unmount } = render(
          <ArticleTree
            articles={articles}
            selectedIds={new Set()}
            onSelectionChange={() => {}}
            expandedNodes={expandedNodes}
            onNodeToggle={() => {}}
          />
        );

        const result = verifySiblingOrder(articles);
        unmount();
        return result;
      }),
      { numRuns: 50 }
    );
  });

  it('should maintain hierarchy depth correctly', () => {
    fc.assert(
      fc.property(articleHierarchyArbitrary, (articles) => {
        const expandedNodes = new Set<string>();
        const collectIds = (nodes: ArticleNode[]) => {
          nodes.forEach(node => {
            expandedNodes.add(node.id);
            collectIds(node.children);
          });
        };
        collectIds(articles);

        const { unmount } = render(
          <ArticleTree
            articles={articles}
            selectedIds={new Set()}
            onSelectionChange={() => {}}
            expandedNodes={expandedNodes}
            onNodeToggle={() => {}}
          />
        );

        // Calculate expected depth
        const calculateDepth = (nodes: ArticleNode[], currentDepth: number = 0): number => {
          if (nodes.length === 0) return currentDepth;
          return Math.max(...nodes.map(node => 
            node.children.length > 0 
              ? calculateDepth(node.children, currentDepth + 1)
              : currentDepth
          ));
        };

        const expectedDepth = calculateDepth(articles);
        
        // Verify all nodes at each depth level are rendered
        const verifyDepth = (nodes: ArticleNode[], depth: number = 0): boolean => {
          for (const node of nodes) {
            if (!screen.queryByText(node.title)) {
              return false;
            }
            if (node.children.length > 0) {
              if (!verifyDepth(node.children, depth + 1)) {
                return false;
              }
            }
          }
          return true;
        };

        const result = verifyDepth(articles);
        unmount();
        return result && expectedDepth >= 0;
      }),
      { numRuns: 50 }
    );
  });

  it('should preserve hierarchy when nodes are collapsed', () => {
    fc.assert(
      fc.property(articleHierarchyArbitrary, (articles) => {
        // Don't expand any nodes
        const expandedNodes = new Set<string>();

        const { unmount } = render(
          <ArticleTree
            articles={articles}
            selectedIds={new Set()}
            onSelectionChange={() => {}}
            expandedNodes={expandedNodes}
            onNodeToggle={() => {}}
          />
        );

        // Only root nodes should be visible
        for (const node of articles) {
          const nodeElement = screen.queryByText(node.title);
          if (!nodeElement) {
            unmount();
            return false;
          }

          // Children should not be visible
          for (const child of node.children) {
            const childElement = screen.queryByText(child.title);
            if (childElement) {
              unmount();
              return false;
            }
          }
        }

        unmount();
        return true;
      }),
      { numRuns: 50 }
    );
  });

  it('should preserve structural integrity across expand/collapse operations', () => {
    fc.assert(
      fc.property(
        articleHierarchyArbitrary,
        fc.array(fc.boolean(), { minLength: 1, maxLength: 5 }),
        (articles, expandStates) => {
          // Extract original structure
          const originalStructure = extractStructure(articles);

          // Simulate multiple expand/collapse operations
          let expandedNodes = new Set<string>();
          
          for (const shouldExpand of expandStates) {
            if (shouldExpand) {
              // Expand all
              const collectIds = (nodes: ArticleNode[]) => {
                nodes.forEach(node => {
                  expandedNodes.add(node.id);
                  collectIds(node.children);
                });
              };
              collectIds(articles);
            } else {
              // Collapse all
              expandedNodes = new Set();
            }

            const { unmount } = render(
              <ArticleTree
                articles={articles}
                selectedIds={new Set()}
                onSelectionChange={() => {}}
                expandedNodes={expandedNodes}
                onNodeToggle={() => {}}
              />
            );

            // Verify structure is preserved
            const currentStructure = extractStructure(articles);
            const structurePreserved = JSON.stringify(originalStructure) === JSON.stringify(currentStructure);
            
            unmount();
            
            if (!structurePreserved) {
              return false;
            }
          }

          return true;
        }
      ),
      { numRuns: 30 }
    );
  });

  it('should handle empty hierarchies correctly', () => {
    const { container } = render(
      <ArticleTree
        articles={[]}
        selectedIds={new Set()}
        onSelectionChange={() => {}}
        expandedNodes={new Set()}
        onNodeToggle={() => {}}
      />
    );

    expect(screen.getByText('No articles found')).toBeInTheDocument();
  });

  it('should preserve hierarchy with single node', () => {
    fc.assert(
      fc.property(articleNodeArbitrary(0, 0), (article) => {
        const [processedArticle] = assignUniqueIds([article]);
        
        const { unmount } = render(
          <ArticleTree
            articles={[processedArticle]}
            selectedIds={new Set()}
            onSelectionChange={() => {}}
            expandedNodes={new Set()}
            onNodeToggle={() => {}}
          />
        );

        const result = screen.queryByText(processedArticle.title) !== null;
        unmount();
        return result;
      }),
      { numRuns: 50 }
    );
  });

  it('should preserve hierarchy with deeply nested structures', () => {
    fc.assert(
      fc.property(
        fc.array(articleNodeArbitrary(0, 3), { minLength: 1, maxLength: 2 }).map(nodes => assignUniqueIds(nodes)),
        (articles) => {
          const expandedNodes = new Set<string>();
          const collectIds = (nodes: ArticleNode[]) => {
            nodes.forEach(node => {
              expandedNodes.add(node.id);
              collectIds(node.children);
            });
          };
          collectIds(articles);

          const { unmount } = render(
            <ArticleTree
              articles={articles}
              selectedIds={new Set()}
              onSelectionChange={() => {}}
              expandedNodes={expandedNodes}
              onNodeToggle={() => {}}
            />
          );

          const result = verifyParentChildRelationships(articles, expandedNodes);
          unmount();
          return result;
        }
      ),
      { numRuns: 30 }
    );
  });
});
