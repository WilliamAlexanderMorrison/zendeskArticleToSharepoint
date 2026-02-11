/**
 * Unit tests for SharePointUploaderService
 * Tests file upload, batch processing, integrity verification, and error handling
 */

import { SharePointUploaderService } from './SharePointUploaderService';
import { SharePointAuthProvider } from '../auth/providers/SharePointAuthProvider';
import { HierarchyManagerService } from '../hierarchy/HierarchyManagerService';
import { CredentialStore } from '../auth/CredentialStore';
import { FileMetadata, FolderStructure, MigrationError } from '../../types';
import axios from 'axios';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock config
jest.mock('../../config', () => ({
  appConfig: {
    sharepoint: {
      tenantId: 'test-tenant',
      clientId: 'test-client',
      clientSecret: 'test-secret',
      siteUrl: 'https://test.sharepoint.com/sites/testsite',
      libraryName: 'Documents',
      batchSize: 5,
      concurrency: 2
    }
  }
}));

describe('SharePointUploaderService', () => {
  let uploaderService: SharePointUploaderService;
  let authProvider: SharePointAuthProvider;
  let hierarchyManager: HierarchyManagerService;
  let credentialStore: CredentialStore;
  let mockAxiosInstance: any;

  beforeEach(async () => {
    jest.clearAllMocks();

    // Create mock axios instance
    mockAxiosInstance = {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      delete: jest.fn()
    };

    // Setup credential store
    credentialStore = new CredentialStore();
    await credentialStore.storeSharePointCredentials({
      tenantId: 'test-tenant',
      clientId: 'test-client',
      clientSecret: 'test-secret',
      siteUrl: 'https://test.sharepoint.com/sites/testsite',
      libraryName: 'Documents'
    });

    // Setup auth provider
    authProvider = new SharePointAuthProvider(credentialStore);
    jest.spyOn(authProvider, 'createAuthenticatedClient').mockResolvedValue(mockAxiosInstance);

    // Setup hierarchy manager
    hierarchyManager = new HierarchyManagerService();

    // Create uploader service
    uploaderService = new SharePointUploaderService(authProvider, hierarchyManager);
  });

  afterEach(() => {
    uploaderService.clearState();
  });

  // Helper to initialize the service with mocks
  const initializeService = async () => {
    mockAxiosInstance.get
      .mockResolvedValueOnce({ status: 200, data: { id: 'site-123' } })
      .mockResolvedValueOnce({
        status: 200,
        data: { value: [{ id: 'drive-456', name: 'Documents' }] }
      });
    await uploaderService['ensureInitialized']();
  };

  describe('uploadFile', () => {
    it('should successfully upload a file to SharePoint', async () => {
      // Mock site ID retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: { id: 'site-123' }
      });

      // Mock drive ID retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: {
          value: [
            { id: 'drive-456', name: 'Documents' }
          ]
        }
      });

      // Mock folder check (doesn't exist)
      mockAxiosInstance.get.mockRejectedValueOnce({
        response: { status: 404 }
      });

      // Mock folder creation
      mockAxiosInstance.post.mockResolvedValueOnce({
        status: 201,
        data: { id: 'folder-789', name: 'Category' }
      });

      // Mock file upload
      mockAxiosInstance.put.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'file-123',
          name: 'test.md',
          webUrl: 'https://sharepoint.com/test.md',
          size: 100,
          file: { hashes: {} }
        }
      });

      // Mock verification - file metadata retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'file-123',
          file: { hashes: {} }
        }
      });

      // Mock verification - file content download
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: 'Test content'
      });

      const metadata: FileMetadata = {
        originalPath: 'test.md',
        destinationPath: 'Category/test.md',
        size: 100,
        checksum: '',
        contentType: 'text/markdown'
      };

      const result = await uploaderService.uploadFile(
        'Category/test.md',
        'Test content',
        metadata
      );

      expect(result.success).toBe(true);
      expect(result.fileUrl).toBe('https://sharepoint.com/test.md');
      expect(result.checksum).toBeDefined();
      expect(mockAxiosInstance.put).toHaveBeenCalledWith(
        expect.stringContaining('/content'),
        'Test content',
        expect.objectContaining({
          headers: { 'Content-Type': 'text/markdown' }
        })
      );
    });

    it('should handle upload failures gracefully', async () => {
      // Mock site ID retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: { id: 'site-123' }
      });

      // Mock drive ID retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: {
          value: [{ id: 'drive-456', name: 'Documents' }]
        }
      });

      // Mock upload failure
      mockAxiosInstance.put.mockRejectedValue(new Error('Network error'));

      const metadata: FileMetadata = {
        originalPath: 'test.md',
        destinationPath: 'test.md',
        size: 100,
        checksum: '',
        contentType: 'text/markdown'
      };

      const result = await uploaderService.uploadFile(
        'test.md',
        'Test content',
        metadata,
        { maxRetries: 1 }
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Network error');
    });

    it('should skip integrity verification when disabled', async () => {
      // Mock site ID retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: { id: 'site-123' }
      });

      // Mock drive ID retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: {
          value: [{ id: 'drive-456', name: 'Documents' }]
        }
      });

      // Mock file upload
      mockAxiosInstance.put.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'file-123',
          webUrl: 'https://sharepoint.com/test.md',
          file: { hashes: {} }
        }
      });

      const metadata: FileMetadata = {
        originalPath: 'test.md',
        destinationPath: 'test.md',
        size: 100,
        checksum: '',
        contentType: 'text/markdown'
      };

      const result = await uploaderService.uploadFile(
        'test.md',
        'Test content',
        metadata,
        { verifyIntegrity: false }
      );

      expect(result.success).toBe(true);
      // Verification download should not be called
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(2); // Only site and drive
    });

    it('should retry failed uploads with exponential backoff', async () => {
      // Mock site ID retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: { id: 'site-123' }
      });

      // Mock drive ID retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: {
          value: [{ id: 'drive-456', name: 'Documents' }]
        }
      });

      // Create a proper axios-like error
      const axiosError: any = new Error('Service Unavailable');
      axiosError.response = { status: 503 };
      axiosError.isAxiosError = true;
      
      // Mock axios.isAxiosError
      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      // Mock upload failure then success
      mockAxiosInstance.put
        .mockRejectedValueOnce(axiosError)
        .mockResolvedValueOnce({
          status: 200,
          data: {
            id: 'file-123',
            webUrl: 'https://sharepoint.com/test.md',
            file: { hashes: {} }
          }
        });

      // Mock verification - file metadata retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'file-123',
          file: { hashes: {} }
        }
      });

      // Mock verification - file content download
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: 'Test content'
      });

      const metadata: FileMetadata = {
        originalPath: 'test.md',
        destinationPath: 'test.md',
        size: 100,
        checksum: '',
        contentType: 'text/markdown'
      };

      const result = await uploaderService.uploadFile(
        'test.md',
        'Test content',
        metadata,
        { maxRetries: 3 }
      );

      expect(result.success).toBe(true);
      expect(mockAxiosInstance.put).toHaveBeenCalledTimes(2);
    }, 15000);
  });

  describe('uploadBatch', () => {
    it('should upload multiple files in batches with concurrency control', async () => {
      const files = [
        {
          filePath: 'file1.md',
          content: 'Content 0',
          metadata: {
            originalPath: 'file1.md',
            destinationPath: 'file1.md',
            size: 100,
            checksum: '',
            contentType: 'text/markdown'
          }
        },
        {
          filePath: 'file2.md',
          content: 'Content 1',
          metadata: {
            originalPath: 'file2.md',
            destinationPath: 'file2.md',
            size: 100,
            checksum: '',
            contentType: 'text/markdown'
          }
        },
        {
          filePath: 'file3.md',
          content: 'Content 2',
          metadata: {
            originalPath: 'file3.md',
            destinationPath: 'file3.md',
            size: 100,
            checksum: '',
            contentType: 'text/markdown'
          }
        }
      ];

      // Pre-initialize the service
      await initializeService();

      // Mock uploads for each file
      for (let i = 0; i < 3; i++) {
        mockAxiosInstance.put.mockResolvedValueOnce({
          status: 200,
          data: {
            id: `file-${i}`,
            webUrl: `https://sharepoint.com/file${i}.md`,
            file: { hashes: {} }
          }
        });
      }

      const result = await uploaderService.uploadBatch(files, { verifyIntegrity: false });

      expect(result.successful).toBe(3);
      expect(result.failed).toBe(0);
      expect(result.results).toHaveLength(3);
    });

    it('should continue processing after individual file failures', async () => {
      const files = [
        {
          filePath: 'file1.md',
          content: 'Content 1',
          metadata: {
            originalPath: 'file1.md',
            destinationPath: 'file1.md',
            size: 100,
            checksum: '',
            contentType: 'text/markdown'
          }
        },
        {
          filePath: 'file2.md',
          content: 'Content 2',
          metadata: {
            originalPath: 'file2.md',
            destinationPath: 'file2.md',
            size: 100,
            checksum: '',
            contentType: 'text/markdown'
          }
        }
      ];

      // Pre-initialize the service
      await initializeService();

      // Mock first upload failure, second success
      mockAxiosInstance.put
        .mockRejectedValueOnce(new Error('Upload failed'))
        .mockResolvedValueOnce({
          status: 200,
          data: {
            id: 'file-2',
            webUrl: 'https://sharepoint.com/file2.md',
            file: { hashes: {} }
          }
        });

      const result = await uploaderService.uploadBatch(files, {
        maxRetries: 1,
        verifyIntegrity: false
      });

      expect(result.successful).toBe(1);
      expect(result.failed).toBe(1);
      expect(result.results).toHaveLength(2);
    });
  });

  describe('createFolderStructure', () => {
    it('should create nested folder structure in SharePoint', async () => {
      // Pre-initialize the service
      await initializeService();

      // Mock folder checks (all don't exist)
      // Check for Category1, then Category1/Section1, then Category1/Section1 again during creation
      mockAxiosInstance.get
        .mockRejectedValueOnce({ response: { status: 404 } })
        .mockRejectedValueOnce({ response: { status: 404 } })
        .mockRejectedValueOnce({ response: { status: 404 } });

      // Mock folder creations
      mockAxiosInstance.post
        .mockResolvedValueOnce({
          status: 201,
          data: { id: 'folder-1', name: 'Category1' }
        })
        .mockResolvedValueOnce({
          status: 201,
          data: { id: 'folder-2', name: 'Section1' }
        });

      const hierarchy: FolderStructure = {
        path: 'Category1',
        name: 'Category1',
        children: [
          {
            path: 'Section1',
            name: 'Section1',
            children: []
          }
        ]
      };

      await uploaderService.createFolderStructure(hierarchy);

      // Should create both folders
      expect(mockAxiosInstance.post).toHaveBeenCalled();
      expect(mockAxiosInstance.post).toHaveBeenCalledWith(
        expect.stringContaining('/children'),
        expect.objectContaining({ name: 'Category1' })
      );
    });

    it('should handle existing folders gracefully', async () => {
      // Pre-initialize the service
      await initializeService();

      // Mock folder already exists
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: { id: 'existing-folder' }
      });

      const hierarchy: FolderStructure = {
        path: 'ExistingCategory',
        name: 'ExistingCategory',
        children: []
      };

      await uploaderService.createFolderStructure(hierarchy);

      // Should not attempt to create folder
      expect(mockAxiosInstance.post).not.toHaveBeenCalled();
    });
  });

  describe('verifyUpload', () => {
    it('should verify file integrity using checksums', async () => {
      // Mock initialization
      mockAxiosInstance.get
        .mockResolvedValueOnce({ status: 200, data: { id: 'site-123' } })
        .mockResolvedValueOnce({
          status: 200,
          data: { value: [{ id: 'drive-456', name: 'Documents' }] }
        });

      const content = 'Test content for verification';
      const crypto = require('crypto');
      const expectedChecksum = crypto
        .createHash('sha256')
        .update(content, 'utf8')
        .digest('hex');

      // Mock file metadata retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'file-123',
          file: { hashes: {} }
        }
      });

      // Mock file content download
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: content
      });

      const result = await uploaderService.verifyUpload('test.md', expectedChecksum);

      expect(result).toBe(true);
    });

    it('should return false when checksums do not match', async () => {
      // Mock initialization
      mockAxiosInstance.get
        .mockResolvedValueOnce({ status: 200, data: { id: 'site-123' } })
        .mockResolvedValueOnce({
          status: 200,
          data: { value: [{ id: 'drive-456', name: 'Documents' }] }
        });

      // Mock file metadata retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: { id: 'file-123', file: { hashes: {} } }
      });

      // Mock file content download with different content
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: 'Different content'
      });

      const result = await uploaderService.verifyUpload('test.md', 'wrong-checksum');

      expect(result).toBe(false);
    });

    it('should return false when file is not found', async () => {
      // Mock initialization
      mockAxiosInstance.get
        .mockResolvedValueOnce({ status: 200, data: { id: 'site-123' } })
        .mockResolvedValueOnce({
          status: 200,
          data: { value: [{ id: 'drive-456', name: 'Documents' }] }
        });

      // Mock file not found
      mockAxiosInstance.get.mockRejectedValueOnce({
        response: { status: 404 }
      });

      const result = await uploaderService.verifyUpload('nonexistent.md', 'checksum');

      expect(result).toBe(false);
    });
  });

  describe('error handling', () => {
    it('should not retry non-retryable errors', async () => {
      // Mock initialization
      mockAxiosInstance.get
        .mockResolvedValueOnce({ status: 200, data: { id: 'site-123' } })
        .mockResolvedValueOnce({
          status: 200,
          data: { value: [{ id: 'drive-456', name: 'Documents' }] }
        });

      // Mock 400 error (not retryable)
      mockAxiosInstance.put.mockRejectedValue({
        response: { status: 400 },
        isAxiosError: true
      });

      const metadata: FileMetadata = {
        originalPath: 'test.md',
        destinationPath: 'test.md',
        size: 100,
        checksum: '',
        contentType: 'text/markdown'
      };

      const result = await uploaderService.uploadFile(
        'test.md',
        'Test content',
        metadata,
        { maxRetries: 3 }
      );

      expect(result.success).toBe(false);
      // Should only try once (no retries for 400 errors)
      expect(mockAxiosInstance.put).toHaveBeenCalledTimes(1);
    });

    it('should handle rate limiting with retries', async () => {
      // Mock initialization
      mockAxiosInstance.get
        .mockResolvedValueOnce({ status: 200, data: { id: 'site-123' } })
        .mockResolvedValueOnce({
          status: 200,
          data: { value: [{ id: 'drive-456', name: 'Documents' }] }
        });

      // Create a proper axios-like error
      const axiosError: any = new Error('Too Many Requests');
      axiosError.response = { status: 429 };
      axiosError.isAxiosError = true;
      
      // Mock axios.isAxiosError
      jest.spyOn(axios, 'isAxiosError').mockReturnValue(true);

      // Mock 429 rate limit then success
      mockAxiosInstance.put
        .mockRejectedValueOnce(axiosError)
        .mockResolvedValueOnce({
          status: 200,
          data: {
            id: 'file-123',
            webUrl: 'https://sharepoint.com/test.md',
            file: { hashes: {} }
          }
        });

      // Mock verification - file metadata retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: {
          id: 'file-123',
          file: { hashes: {} }
        }
      });

      // Mock verification - file content download
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: 'Test content'
      });

      const metadata: FileMetadata = {
        originalPath: 'test.md',
        destinationPath: 'test.md',
        size: 100,
        checksum: '',
        contentType: 'text/markdown'
      };

      const result = await uploaderService.uploadFile(
        'test.md',
        'Test content',
        metadata
      );

      expect(result.success).toBe(true);
      expect(mockAxiosInstance.put).toHaveBeenCalledTimes(2);
    }, 15000);
  });

  describe('initialization', () => {
    it('should throw error when site URL is invalid', async () => {
      const invalidCredStore = new CredentialStore();
      await invalidCredStore.storeSharePointCredentials({
        tenantId: 'test-tenant',
        clientId: 'test-client',
        clientSecret: 'test-secret',
        siteUrl: 'invalid-url',
        libraryName: 'Documents'
      });

      const invalidAuthProvider = new SharePointAuthProvider(invalidCredStore);
      jest.spyOn(invalidAuthProvider, 'createAuthenticatedClient').mockResolvedValue(mockAxiosInstance);

      const invalidUploader = new SharePointUploaderService(invalidAuthProvider);

      mockAxiosInstance.get.mockRejectedValue(new Error('Invalid URL'));

      const metadata: FileMetadata = {
        originalPath: 'test.md',
        destinationPath: 'test.md',
        size: 100,
        checksum: '',
        contentType: 'text/markdown'
      };

      const result = await invalidUploader.uploadFile('test.md', 'content', metadata);

      expect(result.success).toBe(false);
    });

    it('should throw error when document library is not found', async () => {
      // Mock site ID retrieval
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: { id: 'site-123' }
      });

      // Mock drive retrieval with wrong library name
      mockAxiosInstance.get.mockResolvedValueOnce({
        status: 200,
        data: {
          value: [{ id: 'drive-456', name: 'WrongLibrary' }]
        }
      });

      const metadata: FileMetadata = {
        originalPath: 'test.md',
        destinationPath: 'test.md',
        size: 100,
        checksum: '',
        contentType: 'text/markdown'
      };

      const result = await uploaderService.uploadFile('test.md', 'content', metadata);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('getStats', () => {
    it('should return upload configuration statistics', () => {
      const stats = uploaderService.getStats();

      expect(stats.concurrency).toBe(2);
      expect(stats.batchSize).toBe(5);
      expect(stats.maxRetries).toBe(3);
    });
  });
});
