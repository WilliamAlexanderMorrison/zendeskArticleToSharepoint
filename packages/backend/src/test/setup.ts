/**
 * Jest setup file for backend tests
 * Configures testing environment and global test utilities
 */

import { jest } from '@jest/globals';

// Set up environment variables for testing
process.env.NODE_ENV = 'test';
process.env.PORT = '3001';
process.env.ZENDESK_SUBDOMAIN = 'test-subdomain';
process.env.ZENDESK_EMAIL = 'test@example.com';
process.env.ZENDESK_API_TOKEN = 'test-token';
process.env.SHAREPOINT_TENANT_ID = 'test-tenant-id';
process.env.SHAREPOINT_CLIENT_ID = 'test-client-id';
process.env.SHAREPOINT_CLIENT_SECRET = 'test-client-secret';
process.env.SHAREPOINT_SITE_URL = 'https://test.sharepoint.com/sites/test';
process.env.SHAREPOINT_LIBRARY_NAME = 'Documents';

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
};

// Declare global types for TypeScript
declare global {
  var testUtils: {
    createMockArticle: (overrides?: any) => any;
    createMockHierarchy: (overrides?: any) => any;
    createMockProgress: (overrides?: any) => any;
  };
}