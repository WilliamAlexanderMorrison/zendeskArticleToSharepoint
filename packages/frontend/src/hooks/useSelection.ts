/**
 * Custom hook for managing article selection with cascading logic
 * 
 * Features:
 * - Cascading selection (parent selects all children)
 * - Partial selection indicators for parent nodes
 * - Selection state persistence throughout session
 * - Bulk selection operations
 * 
 * Validates: Requirements 2.3, 2.4, 2.5
 */

import { useState, useCallback, useEffect, useMemo } from 'react';
import { ArticleNode, UseSelectionReturn } from '../types';

interface UseSelectionProps {
  articles: ArticleNode[];
  initialSelection?: Set<string>;
  persistKey?: string | null; // Key for session storage persistence, null to disable
}

/**
 * Custom hook for managing article selection with cascading logic
 */
export function useSelection({
  articles,
  initialSelection = new Set<string>(),
  persistKey = 'article-selection',
}: UseSelectionProps): UseSelectionReturn {
  // Load initial selection from session storage if available
  const loadPersistedSelection = useCallback((): Set<string> => {
    if (persistKey && persistKey !== null && typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem(persistKey);
        if (stored) {
          const parsed = JSON.parse(stored);
          return new Set(parsed);
        }
      } catch (error) {
        console.error('Failed to load persisted selection:', error);
      }
    }
    return initialSelection;
  }, [persistKey, initialSelection]);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(loadPersistedSelection);

  // Persist selection to session storage whenever it changes
  useEffect(() => {
    if (persistKey && persistKey !== null && typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(persistKey, JSON.stringify(Array.from(selectedIds)));
      } catch (error) {
        console.error('Failed to persist selection:', error);
      }
    }
  }, [selectedIds, persistKey]);

  // Build a flat map of all nodes for quick lookups
  const nodeMap = useMemo(() => {
    const map = new Map<string, ArticleNode>();
    
    const traverse = (node: ArticleNode) => {
      map.set(node.id, node);
      node.children.forEach(traverse);
    };
    
    articles.forEach(traverse);
    return map;
  }, [articles]);

  // Get all descendant IDs for a node
  const getDescendantIds = useCallback((nodeId: string): string[] => {
    const node = nodeMap.get(nodeId);
    if (!node || !node.children || node.children.length === 0) {
      return [];
    }

    const descendants: string[] = [];
    const traverse = (n: ArticleNode) => {
      descendants.push(n.id);
      n.children.forEach(traverse);
    };

    node.children.forEach(traverse);
    return descendants;
  }, [nodeMap]);

  // Get all ancestor IDs for a node
  const getAncestorIds = useCallback((nodeId: string): string[] => {
    const ancestors: string[] = [];
    let currentNode = nodeMap.get(nodeId);

    while (currentNode?.parentId) {
      ancestors.push(currentNode.parentId);
      currentNode = nodeMap.get(currentNode.parentId);
    }

    return ancestors;
  }, [nodeMap]);

  // Check if all children of a node are selected
  const areAllChildrenSelected = useCallback((nodeId: string, selection: Set<string>): boolean => {
    const node = nodeMap.get(nodeId);
    if (!node || !node.children || node.children.length === 0) {
      return false;
    }

    return node.children.every(child => {
      const isChildSelected = selection.has(child.id);
      const areChildDescendantsSelected = child.children.length > 0 
        ? areAllChildrenSelected(child.id, selection)
        : true;
      return isChildSelected || areChildDescendantsSelected;
    });
  }, [nodeMap]);

  // Calculate partially selected nodes (some but not all children selected)
  const partiallySelectedIds = useMemo(() => {
    const partial = new Set<string>();

    nodeMap.forEach((node, nodeId) => {
      if (node.children && node.children.length > 0 && !selectedIds.has(nodeId)) {
        const hasSelectedChildren = node.children.some(child => 
          selectedIds.has(child.id) || 
          (child.children.length > 0 && getDescendantIds(child.id).some(id => selectedIds.has(id)))
        );
        const allChildrenSelected = node.children.every(child => 
          selectedIds.has(child.id) && 
          (child.children.length === 0 || getDescendantIds(child.id).every(id => selectedIds.has(id)))
        );
        
        if (hasSelectedChildren && !allChildrenSelected) {
          partial.add(nodeId);
        }
      }
    });

    return partial;
  }, [selectedIds, nodeMap, getDescendantIds]);

  // Select an article and all its descendants
  const selectArticle = useCallback((id: string) => {
    setSelectedIds(prev => {
      const newSelection = new Set(prev);
      newSelection.add(id);
      
      // Add all descendants
      const descendants = getDescendantIds(id);
      descendants.forEach(descId => newSelection.add(descId));

      // Check if we should select ancestors
      const ancestors = getAncestorIds(id);
      ancestors.forEach(ancestorId => {
        if (areAllChildrenSelected(ancestorId, newSelection)) {
          newSelection.add(ancestorId);
        }
      });

      return newSelection;
    });
  }, [getDescendantIds, getAncestorIds, areAllChildrenSelected]);

  // Deselect an article and all its descendants
  const deselectArticle = useCallback((id: string) => {
    setSelectedIds(prev => {
      const newSelection = new Set(prev);
      newSelection.delete(id);
      
      // Remove all descendants
      const descendants = getDescendantIds(id);
      descendants.forEach(descId => newSelection.delete(descId));

      // Remove ancestors if they were selected
      const ancestors = getAncestorIds(id);
      ancestors.forEach(ancestorId => newSelection.delete(ancestorId));

      return newSelection;
    });
  }, [getDescendantIds, getAncestorIds]);

  // Toggle article selection
  const toggleArticle = useCallback((id: string) => {
    if (selectedIds.has(id)) {
      deselectArticle(id);
    } else {
      selectArticle(id);
    }
  }, [selectedIds, selectArticle, deselectArticle]);

  // Select all articles
  const selectAll = useCallback(() => {
    const allIds = new Set<string>();
    nodeMap.forEach((_, id) => allIds.add(id));
    setSelectedIds(allIds);
  }, [nodeMap]);

  // Deselect all articles
  const deselectAll = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  // Check if an article is selected
  const isSelected = useCallback((id: string): boolean => {
    return selectedIds.has(id);
  }, [selectedIds]);

  // Check if an article is partially selected
  const isPartiallySelected = useCallback((id: string): boolean => {
    return partiallySelectedIds.has(id);
  }, [partiallySelectedIds]);

  // Count total selected articles (leaf nodes only)
  const totalSelected = useMemo(() => {
    let count = 0;
    selectedIds.forEach(id => {
      const node = nodeMap.get(id);
      if (node && (!node.children || node.children.length === 0)) {
        count++;
      }
    });
    return count;
  }, [selectedIds, nodeMap]);

  return {
    selectedIds,
    partiallySelectedIds,
    selectArticle,
    deselectArticle,
    toggleArticle,
    selectAll,
    deselectAll,
    isSelected,
    isPartiallySelected,
    totalSelected,
  };
}

export default useSelection;
