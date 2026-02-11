/**
 * Hierarchical Tree Component for Article Display
 * 
 * Displays Zendesk articles in a tree structure with:
 * - Recursive rendering of categories, sections, and articles
 * - Visual indentation reflecting hierarchy depth
 * - Checkbox selection with parent-child relationship handling
 * - Expand/collapse functionality for tree nodes
 * 
 * Validates: Requirements 1.2, 1.3, 2.1, 2.2
 */

import React from 'react';
import { TreeProps, TreeNodeProps, ArticleNode } from '../types';
import './ArticleTree.css';

/**
 * Main tree component that renders the article hierarchy
 */
export const ArticleTree: React.FC<TreeProps> = ({
  articles,
  selectedIds,
  onSelectionChange,
  expandedNodes,
  onNodeToggle,
  loading = false,
}) => {
  if (loading) {
    return (
      <div className="article-tree-loading">
        <div className="loading-spinner" />
        <p>Loading articles...</p>
      </div>
    );
  }

  if (!articles || articles.length === 0) {
    return (
      <div className="article-tree-empty">
        <p>No articles found</p>
      </div>
    );
  }

  return (
    <div className="article-tree" role="tree">
      {articles.map((article) => (
        <TreeNode
          key={article.id}
          node={article}
          level={0}
          selectedIds={selectedIds}
          expandedNodes={expandedNodes}
          onSelectionChange={onSelectionChange}
          onNodeToggle={onNodeToggle}
        />
      ))}
    </div>
  );
};

/**
 * Individual tree node component with recursive rendering
 */
const TreeNode: React.FC<TreeNodeProps> = ({
  node,
  level,
  selectedIds,
  expandedNodes,
  onSelectionChange,
  onNodeToggle,
}) => {
  const hasChildren = node.children && node.children.length > 0;
  const isExpanded = expandedNodes.has(node.id);
  const isSelected = selectedIds.has(node.id);
  
  // Calculate if node is partially selected (some but not all children selected)
  const isPartiallySelected = hasChildren && !isSelected && 
    node.children.some(child => selectedIds.has(child.id) || 
      (child.children && child.children.some(c => selectedIds.has(c.id))));

  // Get icon based on node type
  const getNodeIcon = () => {
    switch (node.type) {
      case 'category':
        return '📁';
      case 'section':
        return '📂';
      case 'article':
        return '📄';
      default:
        return '📄';
    }
  };

  // Get CSS class for node type
  const getNodeClass = () => {
    const classes = ['tree-node', `tree-node-${node.type}`];
    if (isSelected) classes.push('tree-node-selected');
    if (isPartiallySelected) classes.push('tree-node-partial');
    return classes.join(' ');
  };

  // Handle checkbox change
  const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    onSelectionChange(node.id, e.target.checked);
  };

  // Handle expand/collapse toggle
  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasChildren) {
      onNodeToggle(node.id);
    }
  };

  // Calculate indentation based on level
  const indentStyle = {
    paddingLeft: `${level * 24}px`,
  };

  return (
    <div className={getNodeClass()} role="treeitem" aria-expanded={hasChildren ? isExpanded : undefined}>
      <div className="tree-node-content" style={indentStyle}>
        {/* Expand/collapse button */}
        {hasChildren && (
          <button
            className="tree-node-toggle"
            onClick={handleToggle}
            aria-label={isExpanded ? 'Collapse' : 'Expand'}
            type="button"
          >
            <span className={`toggle-icon ${isExpanded ? 'expanded' : 'collapsed'}`}>
              {isExpanded ? '▼' : '▶'}
            </span>
          </button>
        )}
        
        {/* Spacer for nodes without children */}
        {!hasChildren && <span className="tree-node-spacer" />}

        {/* Checkbox for selection */}
        <label className="tree-node-checkbox-label">
          <input
            type="checkbox"
            className="tree-node-checkbox"
            checked={isSelected}
            ref={(input) => {
              if (input) {
                input.indeterminate = isPartiallySelected;
              }
            }}
            onChange={handleCheckboxChange}
            aria-label={`Select ${node.title}`}
          />
        </label>

        {/* Node icon */}
        <span className="tree-node-icon" aria-hidden="true">
          {getNodeIcon()}
        </span>

        {/* Node title */}
        <span className="tree-node-title" title={node.title}>
          {node.title}
        </span>

        {/* Node metadata */}
        {node.type === 'article' && (
          <span className="tree-node-meta">
            <span className="tree-node-author">{node.metadata.author}</span>
            <span className="tree-node-date">
              {new Date(node.metadata.updatedAt).toLocaleDateString()}
            </span>
          </span>
        )}
      </div>

      {/* Render children recursively */}
      {hasChildren && isExpanded && (
        <div className="tree-node-children" role="group">
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              level={level + 1}
              selectedIds={selectedIds}
              expandedNodes={expandedNodes}
              onSelectionChange={onSelectionChange}
              onNodeToggle={onNodeToggle}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default ArticleTree;
