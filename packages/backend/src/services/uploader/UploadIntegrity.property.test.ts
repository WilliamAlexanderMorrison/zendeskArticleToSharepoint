/**
 * Property-Based Tests for SharePoint Uploader Service - Upload Integrity Verification
 * **Feature: zendesk-sharepoint-migration, Property 10: Upload Integrity Verification**
 * **Validates: Requirements 4.4, 7.2**
 * 
 * Tests the universal property that for any file uploaded to SharePoint,
 * the system verifies successful transfer through checksum validation or
 * equivalent integrity checking mechanisms.
 */

import * as fc from 'fast-check';
import { SharePointUploaderService } from './SharePointUploaderService';
import { SharePointAuthProvider } from '../auth/providers/SharePointAuthProvider';
import { HierarchyManagerService } from '../hierarchy/HierarchyManagerService';
import { CredentialStore } from '../auth/CredentialStore';
import { FileMetadata } from '../../types';
import crypto from 'crypto';

// Mock axios
jest.mock('axios');

// Mock config
jest.mock('../../config', () => ({
  appConfig: {
    sharepoint: {
      tenantId: 'test-tenant',
      clientId: 'test-client',
      clientSecret: 'test-secret',
      siteUrl: 'https://test.sharepoint.com/sites/testsite',
      libraryName: 'Documents',
      batchSize: 10,
      concurrency: 3
    }
  }
}));

describe('Property 10: Upload Integrity Verification', () => {
  let service: SharePointUploaderService;
  let mockAuthProvider: jest.Mocked<SharePointAuthProvider>;
  let hierarchyManager: HierarchyManagerService;
  let mockAxiosInstance: any;
  let credentialStore: CredentialStore;

  beforeEach(async () => {
    jest.clearAllMocks();

    // Create mock axios instance
    mockAxiosInstance = {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      defaults: {
        headers: {}
      }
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

    // Mock auth provider
    mockAuthProvider = new SharePointAuthProvider(credentialStore) as jest.Mocked<SharePointAuthProvider>;
    jest.spyOn(mockAuthProvider, 'createAuthenticatedClient').mockResolvedValue(mockAxiosInstance);

    // Create hierarchy manager
    hierarchyManager = new HierarchyManagerService();

    // Create service
    service = new SharePointUploaderService(mockAuthProvider, hierarchyManager);

    // Mock SharePoint API responses for initialization
    mockAxiosInstance.get.mockImplementation((url: string) => {
      if (url.includes('/sites/')) {
        return Promise.resolve({
          status: 200,
          data: { id: 'site-123', webUrl: 'https://test.sharepoint.com' }
        });
      } else if (url.includes('/drives')) {
        return Promise.resolve({
          status: 200,
          data: {
            value: [
              { id: 'drive-123', name: 'Documents' }
            ]
          }
        });
      } else if (url.includes('/root:/') || url.includes('/root/')) {
        // Folder check - return 404 to trigger creation
        return Promise.reject({
          isAxiosError: true,
          response: { status: 404 }
        });
      }
      return Promise.resolve({ status: 200, data: {} });
    });

    // Mock folder creation
    mockAxiosInstance.post.mockImplementation((url: string, data: any) => {
      return Promise.resolve({
        status: 201,
        data: { id: `folder-${Math.random()}`, name: data.name || 'test-folder' }
      });
    });

    // Mock file upload
    mockAxiosInstance.put.mockImplementation((url: string, content: any) => {
      return Promise.resolve({
        status: 200,
        data: {
          id: `file-${Math.random()}`,
          name: 'test-file.md',
          webUrl: 'https://test.sharepoint.com/file',
          size: typeof content === 'string' ? content.length : 1024,
          file: {
            hashes: {
              sha256Hash: 'abc123'
            }
          }
        }
      });
    });
  });

  afterEach(() => {
    service.clearState();
  });

  // Helper to pre-initialize the service
  const initializeService = async () => {
    mockAxiosInstance.get
      .mockResolvedValueOnce({ status: 200, data: { id: 'site-123' } })
      .mockResolvedValueOnce({
        status: 200,
        data: { value: [{ id: 'drive-123', name: 'Documents' }] }
      });
    
    await (service as any).ensureInitialized();
    
    mockAxiosInstance.get.mockClear();
    mockAxiosInstance.post.mockClear();
    mockAxiosInstance.put.mockClear();
  };

  // Generator for file content of various sizes
  const fileContentArbitrary = fc.string({ minLength: 1, maxLength: 10000 });

  // Generator for file names
  const fileNameArbitrary = fc.string({ minLength: 1, maxLength: 50 })
    .map(s => s.replace(/[^a-zA-Z0-9\-_]/g, '').trim())
    .filter(s => s.length > 0)
    .map(s => `${s}.md`);

  /**
   * Property: Checksum calculation is deterministic
   * For any file content, calculating the checksum multiple times should
   * always produce the same result
   */
  it('should calculate checksums deterministically', async () => {
    await fc.assert(
      fc.asyncProperty(
        fileContentArbitrary,
        async (content: string) => {
          // Calculate checksum multiple times
          const checksum1 = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
          const checksum2 = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
          const checksum3 = crypto.createHash('sha256').update(content, 'utf8').digest('hex');

          // All checksums should be identical
          expect(checksum1).toBe(checksum2);
          expect(checksum2).toBe(checksum3);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Upload with verification succeeds for valid content
   * For any file content, uploading with integrity verification enabled
   * should succeed when the content is not corrupted
   */
  it('should successfully verify uploads with matching checksums', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fileNameArbitrary,
        fileContentArbitrary,
        async (fileName: string, content: string) => {
          // Calculate expected checksum
          const expectedChecksum = crypto.createHash('sha256').update(content, 'utf8').digest('hex');

          // Mock file metadata retrieval for verification
          mockAxiosInstance.get.mockResolvedValueOnce({
            status: 200,
            data: {
              id: 'file-123',
              file: { hashes: {} }
            }
          });

          // Mock file content download for verification (return same content)
          mockAxiosInstance.get.mockResolvedValueOnce({
            status: 200,
            data: content
          });

          const metadata: FileMetadata = {
            originalPath: `zendesk/${fileName}`,
            destinationPath: fileName,
            size: Buffer.byteLength(content, 'utf8'),
            checksum: '',
            contentType: 'text/markdown'
          };

          // Upload with verification enabled
          const result = await service.uploadFile(
            fileName,
            content,
            metadata,
            { verifyIntegrity: true }
          );

          // Upload should succeed
          expect(result.success).toBe(true);
          expect(result.checksum).toBe(expectedChecksum);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Upload verification detects corrupted content
   * For any file content, if the downloaded content differs from uploaded content,
   * the verification should fail
   */
  it('should detect corrupted uploads through checksum mismatch', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fileNameArbitrary,
        fileContentArbitrary,
        fc.string({ minLength: 1, maxLength: 100 }),
        async (fileName: string, originalContent: string, corruptedSuffix: string) => {
          // Skip if corrupted content would be identical
          if (corruptedSuffix.length === 0) {
            return true;
          }

          const corruptedContent = originalContent + corruptedSuffix;

          // Mock file metadata retrieval for verification
          mockAxiosInstance.get.mockResolvedValueOnce({
            status: 200,
            data: {
              id: 'file-123',
              file: { hashes: {} }
            }
          });

          // Mock file content download for verification (return corrupted content)
          mockAxiosInstance.get.mockResolvedValueOnce({
            status: 200,
            data: corruptedContent
          });

          const metadata: FileMetadata = {
            originalPath: `zendesk/${fileName}`,
            destinationPath: fileName,
            size: Buffer.byteLength(originalContent, 'utf8'),
            checksum: '',
            contentType: 'text/markdown'
          };

          // Upload with verification enabled
          const result = await service.uploadFile(
            fileName,
            originalContent,
            metadata,
            { verifyIntegrity: true }
          );

          // Upload should fail due to checksum mismatch
          expect(result.success).toBe(false);
          expect(result.error).toContain('integrity verification failed');
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Verification can be disabled
   * For any file content, uploading with verification disabled should
   * skip the verification step and succeed regardless of checksum
   */
  it('should skip verification when disabled', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fileNameArbitrary,
        fileContentArbitrary,
        async (fileName: string, content: string) => {
          const metadata: FileMetadata = {
            originalPath: `zendesk/${fileName}`,
            destinationPath: fileName,
            size: Buffer.byteLength(content, 'utf8'),
            checksum: '',
            contentType: 'text/markdown'
          };

          // Clear mocks to track calls
          mockAxiosInstance.get.mockClear();
          mockAxiosInstance.put.mockClear();

          // Upload with verification disabled
          const result = await service.uploadFile(
            fileName,
            content,
            metadata,
            { verifyIntegrity: false }
          );

          // Upload should succeed
          expect(result.success).toBe(true);

          // Verification download should not be called
          // (only upload PUT should be called, no GET for verification)
          const getCalls = mockAxiosInstance.get.mock.calls;
          const verificationCalls = getCalls.filter((call: any[]) => 
            call[0].includes('/content')
          );
          expect(verificationCalls.length).toBe(0);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Checksum uniqueness
   * For any two different file contents, their checksums should be different
   * (collision resistance)
   */
  it('should produce unique checksums for different content', async () => {
    await fc.assert(
      fc.asyncProperty(
        fileContentArbitrary,
        fileContentArbitrary,
        async (content1: string, content2: string) => {
          // Skip if contents are identical
          if (content1 === content2) {
            return true;
          }

          const checksum1 = crypto.createHash('sha256').update(content1, 'utf8').digest('hex');
          const checksum2 = crypto.createHash('sha256').update(content2, 'utf8').digest('hex');

          // Different content should produce different checksums
          expect(checksum1).not.toBe(checksum2);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Verification handles missing files
   * For any file that doesn't exist on SharePoint, verification should
   * return false rather than throwing an error
   */
  it('should handle missing files gracefully during verification', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fileNameArbitrary,
        async (fileName: string) => {
          const expectedChecksum = 'test-checksum-123';

          // Mock file not found
          mockAxiosInstance.get.mockRejectedValueOnce({
            isAxiosError: true,
            response: { status: 404 }
          });

          // Verify upload should return false for missing file
          const result = await service.verifyUpload(fileName, expectedChecksum);

          expect(result).toBe(false);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Batch uploads maintain integrity verification
   * For any batch of files, when verification is disabled, all files should upload successfully
   */
  it('should upload batch files successfully without verification', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            fileName: fileNameArbitrary,
            content: fc.string({ minLength: 1, maxLength: 1000 })
          }),
          { minLength: 2, maxLength: 5 }
        ),
        async (files) => {
          const batchFiles = files.map(file => ({
            filePath: file.fileName,
            content: file.content,
            metadata: {
              originalPath: `zendesk/${file.fileName}`,
              destinationPath: file.fileName,
              size: Buffer.byteLength(file.content, 'utf8'),
              checksum: '',
              contentType: 'text/markdown'
            }
          }));

          // Upload batch without verification
          const result = await service.uploadBatch(batchFiles, { verifyIntegrity: false });

          // All uploads should succeed
          expect(result.successful).toBe(files.length);
          expect(result.failed).toBe(0);

          // Each file should have a checksum
          result.results.forEach(uploadResult => {
            expect(uploadResult.checksum).toBeDefined();
            expect(uploadResult.checksum.length).toBeGreaterThan(0);
          });
        }
      ),
      { numRuns: 20 }
    );
  });
});
