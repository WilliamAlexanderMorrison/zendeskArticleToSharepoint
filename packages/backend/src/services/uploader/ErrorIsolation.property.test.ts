/**
 * Property-Based Tests for SharePoint Uploader Service - Error Isolation During Batch Operations
 * **Feature: zendesk-sharepoint-migration, Property 11: Error Isolation During Batch Operations**
 * **Validates: Requirements 4.5, 5.4**
 * 
 * Tests the universal property that for any batch migration operation,
 * if individual articles fail to process or upload, the system continues
 * processing remaining articles and maintains accurate success/failure tracking.
 */

import * as fc from 'fast-check';
import { SharePointUploaderService } from './SharePointUploaderService';
import { SharePointAuthProvider } from '../auth/providers/SharePointAuthProvider';
import { HierarchyManagerService } from '../hierarchy/HierarchyManagerService';
import { CredentialStore } from '../auth/CredentialStore';
import { FileMetadata } from '../../types';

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

describe('Property 11: Error Isolation During Batch Operations', () => {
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

  // Generator for unique file names with index
  const createFileNameArbitrary = (index: number) => 
    fc.string({ minLength: 1, maxLength: 20 })
      .map(s => s.replace(/[^a-zA-Z0-9\-_]/g, '').trim())
      .filter(s => s.length > 0)
      .map(s => `file-${index}-${s}.md`);

  // Generator for file content
  const fileContentArbitrary = fc.string({ minLength: 1, maxLength: 1000 });

  /**
   * Property: Failed uploads don't prevent subsequent uploads
   * For any batch of files where some fail, the system should continue
   * processing all remaining files
   */
  it('should continue processing after individual upload failures', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 5, max: 10 }),
        fc.array(fc.boolean(), { minLength: 5, maxLength: 10 }),
        async (fileCount, shouldFailFlags) => {
          // Create unique files with indexed names
          const files = Array.from({ length: fileCount }, (_, i) => ({
            fileName: `file-${i}-test.md`,
            content: `content-${i}`,
            shouldFail: shouldFailFlags[i % shouldFailFlags.length]
          }));

          // Ensure we have at least one success and one failure
          const hasFailure = files.some(f => f.shouldFail);
          const hasSuccess = files.some(f => !f.shouldFail);
          
          if (!hasFailure || !hasSuccess) {
            return true; // Skip this test case
          }

          // Create a map for quick lookup
          const fileMap = new Map(files.map(f => [f.fileName, f]));

          // Mock upload responses based on shouldFail flag
          mockAxiosInstance.put.mockImplementation((url: string) => {
            const fileName = url.match(/file-\d+-test\.md/)?.[0];
            const file = fileName ? fileMap.get(fileName) : undefined;
            
            if (file?.shouldFail) {
              return Promise.reject({
                isAxiosError: true,
                response: { status: 500, data: { error: 'Upload failed' } }
              });
            }
            
            return Promise.resolve({
              status: 200,
              data: {
                id: `file-${Math.random()}`,
                name: fileName,
                webUrl: `https://test.sharepoint.com/${fileName}`,
                size: 1024,
                file: { hashes: {} }
              }
            });
          });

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

          // Upload batch with verification disabled
          const result = await service.uploadBatch(batchFiles, { 
            verifyIntegrity: false,
            maxRetries: 1 
          });

          // Count expected successes and failures
          const expectedSuccesses = files.filter(f => !f.shouldFail).length;
          const expectedFailures = files.filter(f => f.shouldFail).length;

          // Verify accurate tracking
          expect(result.successful).toBe(expectedSuccesses);
          expect(result.failed).toBe(expectedFailures);
          expect(result.results.length).toBe(files.length);

          // Verify all files were processed
          const successfulResults = result.results.filter(r => r.success);
          const failedResults = result.results.filter(r => !r.success);
          
          expect(successfulResults.length).toBe(expectedSuccesses);
          expect(failedResults.length).toBe(expectedFailures);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Success/failure counts are accurate
   * For any batch operation, the sum of successful and failed uploads
   * should equal the total number of files in the batch
   */
  it('should maintain accurate success/failure counts', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 3, max: 10 }),
        fc.integer({ min: 0, max: 100 }), // Failure percentage
        async (fileCount, failurePercentage) => {
          // Create unique files
          const files = Array.from({ length: fileCount }, (_, i) => ({
            fileName: `file-${i}-test.md`,
            content: `content-${i}`,
            shouldFail: (i * 100 / fileCount) < failurePercentage
          }));

          // Create a map for quick lookup
          const fileMap = new Map(files.map(f => [f.fileName, f]));

          // Mock upload responses
          mockAxiosInstance.put.mockImplementation((url: string) => {
            const fileName = url.match(/file-\d+-test\.md/)?.[0];
            const file = fileName ? fileMap.get(fileName) : undefined;
            
            if (file?.shouldFail) {
              return Promise.reject({
                isAxiosError: true,
                response: { status: 503, data: { error: 'Service unavailable' } }
              });
            }
            
            return Promise.resolve({
              status: 200,
              data: {
                id: `file-${Math.random()}`,
                name: fileName,
                webUrl: `https://test.sharepoint.com/${fileName}`,
                size: 1024,
                file: { hashes: {} }
              }
            });
          });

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

          const result = await service.uploadBatch(batchFiles, { 
            verifyIntegrity: false,
            maxRetries: 1 
          });

          // Verify count accuracy
          expect(result.successful + result.failed).toBe(fileCount);
          expect(result.results.length).toBe(fileCount);
        }
      ),
      { numRuns: 50 }
    );
  }, 30000); // Increase timeout to 30 seconds

  /**
   * Property: Error details are preserved for failed uploads
   * For any file that fails to upload, the result should contain
   * error information that can be used for troubleshooting
   */
  it('should preserve error details for failed uploads', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 3, max: 8 }),
        fc.array(fc.boolean(), { minLength: 3, maxLength: 8 }),
        async (fileCount, shouldFailFlags) => {
          // Create unique files
          const files = Array.from({ length: fileCount }, (_, i) => ({
            fileName: `file-${i}-test.md`,
            content: `content-${i}`,
            shouldFail: shouldFailFlags[i % shouldFailFlags.length]
          }));

          // Create a map for quick lookup
          const fileMap = new Map(files.map(f => [f.fileName, f]));

          // Mock upload responses
          mockAxiosInstance.put.mockImplementation((url: string) => {
            const fileName = url.match(/file-\d+-test\.md/)?.[0];
            const file = fileName ? fileMap.get(fileName) : undefined;
            
            if (file?.shouldFail) {
              return Promise.reject({
                isAxiosError: true,
                response: { 
                  status: 400, 
                  data: { error: `Upload failed for ${fileName}` } 
                }
              });
            }
            
            return Promise.resolve({
              status: 200,
              data: {
                id: `file-${Math.random()}`,
                name: fileName,
                webUrl: `https://test.sharepoint.com/${fileName}`,
                size: 1024,
                file: { hashes: {} }
              }
            });
          });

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

          const result = await service.uploadBatch(batchFiles, { 
            verifyIntegrity: false,
            maxRetries: 1 
          });

          // Verify error details are present for failed uploads
          const failedResults = result.results.filter(r => !r.success);
          
          failedResults.forEach(failedResult => {
            expect(failedResult.error).toBeDefined();
            expect(typeof failedResult.error).toBe('string');
            expect(failedResult.error!.length).toBeGreaterThan(0);
          });
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Batch processing order doesn't affect error isolation
   * For any batch of files with failures, the order of files in the batch
   * should not affect which files succeed or fail
   */
  it('should isolate errors regardless of file order', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 4, max: 8 }),
        fc.array(fc.boolean(), { minLength: 4, maxLength: 8 }),
        async (fileCount, shouldFailFlags) => {
          // Create unique files
          const files = Array.from({ length: fileCount }, (_, i) => ({
            fileName: `file-${i}-test.md`,
            content: `content-${i}`,
            shouldFail: shouldFailFlags[i % shouldFailFlags.length]
          }));

          // Ensure we have at least one failure
          if (!files.some(f => f.shouldFail)) {
            files[0].shouldFail = true;
          }

          // Create a map for quick lookup
          const fileMap = new Map(files.map(f => [f.fileName, f]));

          // Mock upload responses
          const mockUpload = (url: string) => {
            const fileName = url.match(/file-\d+-test\.md/)?.[0];
            const file = fileName ? fileMap.get(fileName) : undefined;
            
            if (file?.shouldFail) {
              return Promise.reject({
                isAxiosError: true,
                response: { status: 500 }
              });
            }
            
            return Promise.resolve({
              status: 200,
              data: {
                id: `file-${Math.random()}`,
                name: fileName,
                webUrl: `https://test.sharepoint.com/${fileName}`,
                size: 1024,
                file: { hashes: {} }
              }
            });
          };

          mockAxiosInstance.put.mockImplementation(mockUpload);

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

          // Upload in original order
          const result1 = await service.uploadBatch(batchFiles, { 
            verifyIntegrity: false,
            maxRetries: 1 
          });

          // Reset mocks
          mockAxiosInstance.put.mockClear();
          mockAxiosInstance.put.mockImplementation(mockUpload);

          // Upload in reversed order
          const reversedFiles = [...batchFiles].reverse();
          const result2 = await service.uploadBatch(reversedFiles, { 
            verifyIntegrity: false,
            maxRetries: 1 
          });

          // Results should have same success/failure counts regardless of order
          expect(result1.successful).toBe(result2.successful);
          expect(result1.failed).toBe(result2.failed);
        }
      ),
      { numRuns: 30 }
    );
  });

  /**
   * Property: Concurrent uploads maintain error isolation
   * For any batch processed with concurrency, failures in one upload
   * should not affect other concurrent uploads
   */
  it('should maintain error isolation with concurrent uploads', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 6, max: 9 }),
        fc.array(fc.boolean(), { minLength: 6, maxLength: 9 }),
        async (fileCount, shouldFailFlags) => {
          // Create unique files
          const files = Array.from({ length: fileCount }, (_, i) => ({
            fileName: `file-${i}-test.md`,
            content: `content-${i}`,
            shouldFail: shouldFailFlags[i % shouldFailFlags.length]
          }));

          // Ensure we have multiple failures and successes
          const failureCount = files.filter(f => f.shouldFail).length;
          if (failureCount === 0 || failureCount === files.length) {
            return true; // Skip edge cases
          }

          // Create a map for quick lookup
          const fileMap = new Map(files.map(f => [f.fileName, f]));

          // Track concurrent execution
          let maxConcurrent = 0;
          let currentConcurrent = 0;

          // Mock upload with minimal delay to simulate concurrent processing
          mockAxiosInstance.put.mockImplementation(async (url: string) => {
            currentConcurrent++;
            maxConcurrent = Math.max(maxConcurrent, currentConcurrent);

            const fileName = url.match(/file-\d+-test\.md/)?.[0];
            const file = fileName ? fileMap.get(fileName) : undefined;
            
            // Minimal delay
            await new Promise(resolve => setTimeout(resolve, 5));

            currentConcurrent--;

            if (file?.shouldFail) {
              throw {
                isAxiosError: true,
                response: { status: 500 }
              };
            }
            
            return {
              status: 200,
              data: {
                id: `file-${Math.random()}`,
                name: fileName,
                webUrl: `https://test.sharepoint.com/${fileName}`,
                size: 1024,
                file: { hashes: {} }
              }
            };
          });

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

          const result = await service.uploadBatch(batchFiles, { 
            verifyIntegrity: false,
            maxRetries: 1 
          });

          // Verify all files were processed
          expect(result.results.length).toBe(files.length);

          // Verify accurate counts
          const expectedSuccesses = files.filter(f => !f.shouldFail).length;
          const expectedFailures = files.filter(f => f.shouldFail).length;
          
          expect(result.successful).toBe(expectedSuccesses);
          expect(result.failed).toBe(expectedFailures);

          // Verify concurrent processing occurred (should be > 1)
          expect(maxConcurrent).toBeGreaterThan(1);
        }
      ),
      { numRuns: 20 }
    );
  }, 30000); // Increase timeout to 30 seconds

  /**
   * Property: Empty batch handling
   * For an empty batch, the system should handle it gracefully
   * without errors
   */
  it('should handle empty batches gracefully', async () => {
    await initializeService();

    const result = await service.uploadBatch([], { verifyIntegrity: false });

    expect(result.successful).toBe(0);
    expect(result.failed).toBe(0);
    expect(result.results.length).toBe(0);
  });

  /**
   * Property: All failures scenario
   * For any batch where all uploads fail, the system should track
   * all failures without crashing
   */
  it('should handle complete batch failure gracefully', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 3, max: 8 }),
        async (fileCount) => {
          // Create unique files
          const files = Array.from({ length: fileCount }, (_, i) => ({
            fileName: `file-${i}-test.md`,
            content: `content-${i}`
          }));

          // Mock all uploads to fail
          mockAxiosInstance.put.mockRejectedValue({
            isAxiosError: true,
            response: { status: 500, data: { error: 'Server error' } }
          });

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

          const result = await service.uploadBatch(batchFiles, { 
            verifyIntegrity: false,
            maxRetries: 1 
          });

          // All should fail
          expect(result.successful).toBe(0);
          expect(result.failed).toBe(fileCount);
          expect(result.results.length).toBe(fileCount);

          // All results should have error information
          result.results.forEach(uploadResult => {
            expect(uploadResult.success).toBe(false);
            expect(uploadResult.error).toBeDefined();
          });
        }
      ),
      { numRuns: 30 }
    );
  });

  /**
   * Property: Partial batch completion tracking
   * For any batch with mixed success/failure, the system should
   * accurately track which specific files succeeded and failed
   */
  it('should accurately track individual file results in mixed batches', async () => {
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 5, max: 10 }),
        fc.array(fc.boolean(), { minLength: 5, maxLength: 10 }),
        async (fileCount, shouldFailFlags) => {
          // Create unique files
          const files = Array.from({ length: fileCount }, (_, i) => ({
            fileName: `file-${i}-test.md`,
            content: `content-${i}`,
            shouldFail: shouldFailFlags[i % shouldFailFlags.length]
          }));

          // Create a map for quick lookup
          const fileMap = new Map(files.map(f => [f.fileName, f]));

          // Mock upload responses
          mockAxiosInstance.put.mockImplementation((url: string) => {
            const fileName = url.match(/file-\d+-test\.md/)?.[0];
            const file = fileName ? fileMap.get(fileName) : undefined;
            
            if (file?.shouldFail) {
              return Promise.reject({
                isAxiosError: true,
                response: { status: 500 }
              });
            }
            
            return Promise.resolve({
              status: 200,
              data: {
                id: `file-${Math.random()}`,
                name: fileName,
                webUrl: `https://test.sharepoint.com/${fileName}`,
                size: 1024,
                file: { hashes: {} }
              }
            });
          });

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

          const result = await service.uploadBatch(batchFiles, { 
            verifyIntegrity: false,
            maxRetries: 1 
          });

          // Verify each file's result matches expectations
          result.results.forEach((uploadResult, index) => {
            const originalFile = files[index];
            const expectedSuccess = !originalFile.shouldFail;
            
            expect(uploadResult.success).toBe(expectedSuccess);
            
            if (!expectedSuccess) {
              expect(uploadResult.error).toBeDefined();
            }
          });
        }
      ),
      { numRuns: 50 }
    );
  });
});
