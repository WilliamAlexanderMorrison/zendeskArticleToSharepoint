/**
 * Selection Manager Component
 * 
 * Provides UI controls for managing article selection:
 * - Select all / Deselect all buttons
 * - Selection counter
 * - Bulk operations
 * 
 * Validates: Requirements 2.3, 2.4, 2.5
 */

import React from 'react';
import { ArticleHierarchy } from '../types';
import { useSelection } from '../hooks/useSelection';
import { ArticleTree } from './ArticleTree';
import './SelectionManager.css';

interface SelectionManagerProps {
  hierarchy: ArticleHierarchy;
  onSelectionChange?: (selectedIds: Set<string>) => void;
  initialSelection?: Set<string>;
  persistKey?: string;
}

export const SelectionManager: React.FC<SelectionManagerProps> = ({
  hierarchy,
  onSelectionChange,
  initialSelection,
  persistKey = 'article-selection',
}) => {
  const {
    selectedIds,
    selectAll,
    deselectAll,
    toggleArticle,
    totalSelected,
  } = useSelection({
    articles: hierarchy.categories,
    initialSelection,
    persistKey,
  });

  // Track expanded nodes
  const [expandedNodes, setExpandedNodes] = React.useState<Set<string>>(new Set());

  // Notify parent of selection changes
  React.useEffect(() => {
    if (onSelectionChange) {
      onSelectionChange(selectedIds);
    }
  }, [selectedIds, onSelectionChange]);

  const handleNodeToggle = (id: string) => {
    setExpandedNodes(prev => {
      const newExpanded = new Set(prev);
      if (newExpanded.has(id)) {
        newExpanded.delete(id);
      } else {
        newExpanded.add(id);
      }
      return newExpanded;
    });
  };

  const handleExpandAll = () => {
    const allIds = new Set<string>();
    const traverse = (node: any) => {
      if (node.children && node.children.length > 0) {
        allIds.add(node.id);
        node.children.forEach(traverse);
      }
    };
    hierarchy.categories.forEach(traverse);
    setExpandedNodes(allIds);
  };

  const handleCollapseAll = () => {
    setExpandedNodes(new Set());
  };

  return (
    <div className="selection-manager">
      <div className="selection-manager-header">
        <div className="selection-info">
          <h3>Select Articles to Migrate</h3>
          <p className="selection-count">
            {totalSelected} of {hierarchy.totalArticles} articles selected
          </p>
        </div>

        <div className="selection-actions">
          <button
            className="btn btn-secondary"
            onClick={handleExpandAll}
            type="button"
          >
            Expand All
          </button>
          <button
            className="btn btn-secondary"
            onClick={handleCollapseAll}
            type="button"
          >
            Collapse All
          </button>
          <button
            className="btn btn-primary"
            onClick={selectAll}
            type="button"
            disabled={totalSelected === hierarchy.totalArticles}
          >
            Select All
          </button>
          <button
            className="btn btn-secondary"
            onClick={deselectAll}
            type="button"
            disabled={totalSelected === 0}
          >
            Deselect All
          </button>
        </div>
      </div>

      <div className="selection-manager-tree">
        <ArticleTree
          articles={hierarchy.categories}
          selectedIds={selectedIds}
          onSelectionChange={toggleArticle}
          expandedNodes={expandedNodes}
          onNodeToggle={handleNodeToggle}
        />
      </div>

      {totalSelected > 0 && (
        <div className="selection-manager-footer">
          <p>
            Ready to migrate {totalSelected} article{totalSelected !== 1 ? 's' : ''}
          </p>
        </div>
      )}
    </div>
  );
};

export default SelectionManager;
