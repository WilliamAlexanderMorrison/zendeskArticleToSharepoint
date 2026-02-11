/**
 * Jest setup file for frontend tests
 * Configures testing environment and global test utilities
 */

import '@testing-library/jest-dom';
import { jest } from '@jest/globals';

// Set up environment variables for testing
process.env.NODE_ENV = 'test';
process.env.VITE_API_BASE_URL = 'http://localhost:3001';

// Global test timeout
jest.setTimeout(10000);

// Mock console methods to reduce noise in tests
global.console = {
  ...console,
  // Uncomment to suppress console output during tests
  // log: jest.fn(),
  // debug: jest.fn(),
  // info: jest.fn(),
  // warn: jest.fn(),
  // error: jest.fn(),
};

// Mock IntersectionObserver for components that use it
global.IntersectionObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
  root: null,
  rootMargin: '',
  thresholds: [],
  takeRecords: jest.fn(() => []),
})) as any;

// Mock ResizeObserver for components that use it
global.ResizeObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
})) as any;

// Mock WebSocket for real-time updates
global.WebSocket = jest.fn().mockImplementation(() => ({
  send: jest.fn(),
  close: jest.fn(),
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  readyState: 1, // OPEN
  CONNECTING: 0,
  OPEN: 1,
  CLOSING: 2,
  CLOSED: 3,
})) as any;

// Global test utilities
global.testUtils = {
  // Helper to create mock article data
  createMockArticle: (overrides = {}) => ({
    id: 'test-article-1',
    title: 'Test Article',
    type: 'article' as const,
    children: [],
    metadata: {
      createdAt: new Date('2023-01-01'),
      updatedAt: new Date('2023-01-02'),
      author: 'Test Author',
      locale: 'en-us',
      url: 'https://test.zendesk.com/hc/en-us/articles/test-article-1',
    },
    selected: false,
    expanded: false,
    ...overrides,
  }),

  // Helper to create mock hierarchy
  createMockHierarchy: (overrides = {}) => ({
    knowledgeBaseName: 'Quinn',
    totalArticles: 1,
    categories: [],
    flatMap: new Map(),
    lastUpdated: new Date('2023-01-01'),
    ...overrides,
  }),

  // Helper to create mock migration progress
  createMockProgress: (overrides = {}) => ({
    totalArticles: 10,
    processedArticles: 5,
    successfulUploads: 4,
    failedUploads: 1,
    currentOperation: 'Converting article content',
    errors: [],
    startTime: new Date('2023-01-01T10:00:00Z'),
    ...overrides,
  }),

  // Helper to render components with providers
  renderWithProviders: (ui: React.ReactElement, options = {}) => {
    // This will be implemented when we add React Query and other providers
    return ui;
  },
};

// Declare global types for TypeScript
declare global {
  var testUtils: {
    createMockArticle: (overrides?: any) => any;
    createMockHierarchy: (overrides?: any) => any;
    createMockProgress: (overrides?: any) => any;
    renderWithProviders: (ui: React.ReactElement, options?: any) => React.ReactElement;
  };
}