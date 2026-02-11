/**
 * Unit tests for ArticleTree component
 * Tests rendering, selection, and expand/collapse functionality
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ArticleTree } from './ArticleTree';
import { ArticleNode } from '../types';

describe('ArticleTree', () => {
  const mockArticles: ArticleNode[] = [
    {
      id: '1',
      title: 'Category 1',
      type: 'category',
      children: [
        {
          id: '2',
          title: 'Section 1',
          type: 'section',
          children: [
            {
              id: '3',
              title: 'Article 1',
              type: 'article',
              children: [],
              metadata: {
                createdAt: new Date('2024-01-01'),
                updatedAt: new Date('2024-01-15'),
                author: 'John Doe',
                locale: 'en-US',
                url: 'https://example.com/article1',
              },
              selected: false,
              expanded: false,
            },
          ],
          metadata: {
            createdAt: new Date('2024-01-01'),
            updatedAt: new Date('2024-01-10'),
            author: 'Admin',
            locale: 'en-US',
            url: 'https://example.com/section1',
          },
          selected: false,
          expanded: false,
        },
      ],
      metadata: {
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-05'),
        author: 'Admin',
        locale: 'en-US',
        url: 'https://example.com/category1',
      },
      selected: false,
      expanded: false,
    },
  ];

  const mockProps = {
    articles: mockArticles,
    selectedIds: new Set<string>(),
    onSelectionChange: jest.fn(),
    expandedNodes: new Set<string>(),
    onNodeToggle: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Rendering', () => {
    it('should render tree with articles', () => {
      render(<ArticleTree {...mockProps} />);
      
      expect(screen.getByText('Category 1')).toBeInTheDocument();
    });

    it('should show loading state', () => {
      render(<ArticleTree {...mockProps} loading={true} />);
      
      expect(screen.getByText('Loading articles...')).toBeInTheDocument();
    });

    it('should show empty state when no articles', () => {
      render(<ArticleTree {...mockProps} articles={[]} />);
      
      expect(screen.getByText('No articles found')).toBeInTheDocument();
    });

    it('should render node icons based on type', () => {
      render(<ArticleTree {...mockProps} />);
      
      // Icons are rendered as text, not img elements
      const icon = screen.getByText('📁');
      expect(icon).toBeInTheDocument();
    });

    it('should apply correct indentation for nested nodes', () => {
      const expandedNodes = new Set(['1', '2']);
      render(<ArticleTree {...mockProps} expandedNodes={expandedNodes} />);
      
      // Check that nested nodes are rendered
      expect(screen.getByText('Section 1')).toBeInTheDocument();
      expect(screen.getByText('Article 1')).toBeInTheDocument();
    });
  });

  describe('Selection', () => {
    it('should call onSelectionChange when checkbox is clicked', () => {
      render(<ArticleTree {...mockProps} />);
      
      const checkbox = screen.getAllByRole('checkbox')[0];
      fireEvent.click(checkbox);
      
      expect(mockProps.onSelectionChange).toHaveBeenCalledWith('1', true);
    });

    it('should show selected state for selected nodes', () => {
      const selectedIds = new Set(['1']);
      render(<ArticleTree {...mockProps} selectedIds={selectedIds} />);
      
      const checkbox = screen.getAllByRole('checkbox')[0];
      expect(checkbox).toBeChecked();
    });

    it('should show indeterminate state for partially selected nodes', () => {
      const expandedNodes = new Set(['1']);
      const selectedIds = new Set(['2']); // Only section selected, not category
      
      render(<ArticleTree {...mockProps} expandedNodes={expandedNodes} selectedIds={selectedIds} />);
      
      const categoryCheckbox = screen.getAllByRole('checkbox')[0];
      expect(categoryCheckbox).toHaveProperty('indeterminate', true);
    });
  });

  describe('Expand/Collapse', () => {
    it('should call onNodeToggle when toggle button is clicked', () => {
      render(<ArticleTree {...mockProps} />);
      
      const toggleButton = screen.getByLabelText('Expand');
      fireEvent.click(toggleButton);
      
      expect(mockProps.onNodeToggle).toHaveBeenCalledWith('1');
    });

    it('should show children when node is expanded', () => {
      const expandedNodes = new Set(['1']);
      render(<ArticleTree {...mockProps} expandedNodes={expandedNodes} />);
      
      expect(screen.getByText('Section 1')).toBeInTheDocument();
    });

    it('should hide children when node is collapsed', () => {
      render(<ArticleTree {...mockProps} />);
      
      expect(screen.queryByText('Section 1')).not.toBeInTheDocument();
    });

    it('should not show toggle button for leaf nodes', () => {
      const expandedNodes = new Set(['1', '2']);
      render(<ArticleTree {...mockProps} expandedNodes={expandedNodes} />);
      
      // Article 1 is a leaf node, should not have toggle button
      const toggleButtons = screen.getAllByRole('button');
      // Should have 2 toggle buttons (category and section), not 3
      expect(toggleButtons.length).toBe(2);
    });
  });

  describe('Metadata Display', () => {
    it('should show author and date for articles', () => {
      const expandedNodes = new Set(['1', '2']);
      render(<ArticleTree {...mockProps} expandedNodes={expandedNodes} />);
      
      expect(screen.getByText('John Doe')).toBeInTheDocument();
      // Date format may vary by locale, just check it exists
      expect(screen.getByText(/\d{1,2}\/\d{1,2}\/\d{4}/)).toBeInTheDocument();
    });

    it('should not show metadata for categories and sections', () => {
      const expandedNodes = new Set(['1']);
      render(<ArticleTree {...mockProps} expandedNodes={expandedNodes} />);
      
      // Admin is the author of section, but metadata should not be shown
      const adminElements = screen.queryAllByText('Admin');
      expect(adminElements.length).toBe(0);
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA roles', () => {
      render(<ArticleTree {...mockProps} />);
      
      expect(screen.getByRole('tree')).toBeInTheDocument();
      expect(screen.getAllByRole('treeitem').length).toBeGreaterThan(0);
    });

    it('should have aria-expanded attribute for expandable nodes', () => {
      render(<ArticleTree {...mockProps} />);
      
      const treeItem = screen.getAllByRole('treeitem')[0];
      expect(treeItem).toHaveAttribute('aria-expanded');
    });

    it('should have aria-label for checkboxes', () => {
      render(<ArticleTree {...mockProps} />);
      
      const checkbox = screen.getByLabelText('Select Category 1');
      expect(checkbox).toBeInTheDocument();
    });

    it('should have aria-label for toggle buttons', () => {
      render(<ArticleTree {...mockProps} />);
      
      const toggleButton = screen.getByLabelText('Expand');
      expect(toggleButton).toBeInTheDocument();
    });
  });

  describe('Keyboard Navigation', () => {
    it('should be keyboard accessible', () => {
      render(<ArticleTree {...mockProps} />);
      
      const checkbox = screen.getAllByRole('checkbox')[0];
      checkbox.focus();
      expect(checkbox).toHaveFocus();
    });
  });

  describe('Multiple Nodes', () => {
    it('should render multiple root nodes', () => {
      const multipleArticles: ArticleNode[] = [
        ...mockArticles,
        {
          id: '4',
          title: 'Category 2',
          type: 'category',
          children: [],
          metadata: {
            createdAt: new Date('2024-01-01'),
            updatedAt: new Date('2024-01-05'),
            author: 'Admin',
            locale: 'en-US',
            url: 'https://example.com/category2',
          },
          selected: false,
          expanded: false,
        },
      ];

      render(<ArticleTree {...mockProps} articles={multipleArticles} />);
      
      expect(screen.getByText('Category 1')).toBeInTheDocument();
      expect(screen.getByText('Category 2')).toBeInTheDocument();
    });
  });
});
