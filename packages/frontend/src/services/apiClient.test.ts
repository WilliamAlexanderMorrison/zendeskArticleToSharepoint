/**
 * API Client Tests
 * Tests for the API client service
 */

import { ApiClient } from './apiClient';

describe('ApiClient', () => {
  let apiClient: ApiClient;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    // Mock fetch
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    
    apiClient = new ApiClient('http://localhost:3000/api');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('fetchArticles', () => {
    it('should fetch articles successfully', async () => {
      const mockResponse = {
        success: true,
        data: {
          knowledgeBaseName: 'Quinn',
          totalArticles: 2,
          categories: [
            {
              id: 'cat-1',
              title: 'Category 1',
              type: 'category',
              children: [],
              metadata: {
                createdAt: '2023-01-01T00:00:00Z',
                updatedAt: '2023-01-02T00:00:00Z',
                author: 'Test Author',
                locale: 'en-us',
                url: 'https://test.zendesk.com',
              },
              selected: false,
              expanded: false,
            },
          ],
          lastUpdated: '2023-01-01T00:00:00Z',
        },
      };

      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const result = await apiClient.fetchArticles('Quinn');

      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/articles?knowledgeBase=Quinn'
      );
      expect(result.knowledgeBaseName).toBe('Quinn');
      expect(result.totalArticles).toBe(2);
      expect(result.categories).toHaveLength(1);
    });

    it('should throw error on failed fetch', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        statusText: 'Internal Server Error',
      });

      await expect(apiClient.fetchArticles('Quinn')).rejects.toThrow(
        'Failed to fetch articles: Internal Server Error'
      );
    });
  });

  describe('startMigration', () => {
    it('should start migration successfully', async () => {
      const mockResponse = {
        success: true,
        data: {
          migrationId: 'migration-123',
          status: 'started',
          totalArticles: 5,
        },
      };

      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const config = {
        selectedArticles: ['article-1', 'article-2'],
        sharePointUpload: { enabled: true },
        localExport: { enabled: true, path: '/export/path' },
        options: {
          verifyIntegrity: true,
          maxRetries: 3,
        },
      };

      const result = await apiClient.startMigration(config);

      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/migration/start',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
        })
      );
      expect(result.migrationId).toBe('migration-123');
      expect(result.status).toBe('started');
    });
  });

  describe('getMigrationStatus', () => {
    it('should get migration status successfully', async () => {
      const mockResponse = {
        success: true,
        data: {
          totalArticles: 10,
          processedArticles: 5,
          successfulUploads: 4,
          failedUploads: 1,
          currentOperation: 'processing',
          errors: [],
          startTime: '2023-01-01T00:00:00Z',
        },
      };

      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const result = await apiClient.getMigrationStatus('migration-123');

      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/migration/migration-123/status'
      );
      expect(result.totalArticles).toBe(10);
      expect(result.processedArticles).toBe(5);
    });
  });

  describe('cancelMigration', () => {
    it('should cancel migration successfully', async () => {
      const mockResponse = {
        success: true,
        message: 'Migration cancelled',
      };

      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      await apiClient.cancelMigration('migration-123');

      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/migration/migration-123/cancel',
        expect.objectContaining({
          method: 'POST',
        })
      );
    });
  });
});
