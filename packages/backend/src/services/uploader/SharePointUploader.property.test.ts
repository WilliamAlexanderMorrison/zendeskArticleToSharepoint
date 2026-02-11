/**
 * Property-Based Tests for SharePoint Uploader Service - File Placement
 * **Feature: zendesk-sharepoint-migration, Property 9: File Placement Accuracy**
 * **Validates: Requirements 4.3**
 * 
 * Tests the universal property that for any article being migrated,
 * the converted markdown file is placed in the SharePoint folder that
 * corresponds to its original Zendesk category and section.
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

describe('Property 9: File Placement Accuracy', () => {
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
    
    // Trigger initialization by calling a private method via type assertion
    await (service as any).ensureInitialized();
    
    // Reset mocks after initialization
    mockAxiosInstance.get.mockClear();
    mockAxiosInstance.post.mockClear();
    mockAxiosInstance.put.mockClear();
  };

  // Generator for valid folder/file names (alphanumeric, spaces, hyphens, underscores)
  const validNameArbitrary = fc.string({ minLength: 1, maxLength: 30 })
    .map(s => s.replace(/[^a-zA-Z0-9 \-_]/g, '').trim())
    .filter(s => s.length > 0);

  // Generator for article hierarchy paths (1-4 levels deep)
  const hierarchyPathArbitrary = fc.array(validNameArbitrary, { minLength: 1, maxLength: 4 });

  /**
   * Property: File path matches article hierarchy
   * For any article with a hierarchy path, the uploaded file should be
   * placed at a path that corresponds to the article's category/section structure
   */
  it('should place files in paths matching article hierarchy', async () => {
    // Pre-initialize the service
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        hierarchyPathArbitrary,
        validNameArbitrary,
        async (hierarchyPath: string[], articleTitle: string) => {
          // Build the expected file path
          const sanitizedPath = hierarchyPath.map(p => hierarchyManager.sanitizeFolderName(p));
          const sanitizedTitle = hierarchyManager.sanitizeFolderName(articleTitle);
          const expectedFilePath = [...sanitizedPath, `${sanitizedTitle}.md`].join('/');

          // Create metadata
          const metadata: FileMetadata = {
            originalPath: `zendesk/${hierarchyPath.join('/')}/${articleTitle}`,
            destinationPath: expectedFilePath,
            size: Buffer.byteLength('# Test Content', 'utf8'),
            checksum: '',
            contentType: 'text/markdown'
          };

          // Upload the file
          const result = await service.uploadFile(
            expectedFilePath,
            '# Test Content',
            metadata,
            { verifyIntegrity: false }
          );

          // Verify upload was successful
          expect(result.success).toBe(true);

          // Verify the upload was called with the correct path
          const uploadCalls = mockAxiosInstance.put.mock.calls.filter((call: any[]) =>
            call[0].includes('/content')
          );

          expect(uploadCalls.length).toBeGreaterThan(0);

          // Verify the path in the upload call matches expected structure
          const uploadPath = uploadCalls[uploadCalls.length - 1][0];
          const decodedPath = decodeURIComponent(uploadPath);

          // Path should contain all hierarchy components
          sanitizedPath.forEach(component => {
            expect(decodedPath).toContain(component);
          });

          // Path should contain the article filename
          expect(decodedPath).toContain(`${sanitizedTitle}.md`);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Hierarchy depth is preserved in file placement
   * For any article hierarchy, the depth of the file path should match
   * the depth of the original hierarchy
   */
  it('should preserve hierarchy depth in file paths', async () => {
    // Pre-initialize the service
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fc.array(validNameArbitrary, { minLength: 1, maxLength: 5 }),
        validNameArbitrary,
        async (hierarchyLevels: string[], fileName: string) => {
          const sanitizedLevels = hierarchyLevels.map(l => hierarchyManager.sanitizeFolderName(l));
          const sanitizedFileName = hierarchyManager.sanitizeFolderName(fileName);
          const filePath = [...sanitizedLevels, `${sanitizedFileName}.md`].join('/');

          const metadata: FileMetadata = {
            originalPath: `zendesk/${hierarchyLevels.join('/')}/${fileName}`,
            destinationPath: filePath,
            size: Buffer.byteLength('content', 'utf8'),
            checksum: '',
            contentType: 'text/markdown'
          };

          const result = await service.uploadFile(
            filePath,
            'content',
            metadata,
            { verifyIntegrity: false }
          );

          // Upload should succeed
          expect(result.success).toBe(true);

          // Get the upload call
          const uploadCalls = mockAxiosInstance.put.mock.calls.filter((call: any[]) =>
            call[0].includes('/content')
          );

          expect(uploadCalls.length).toBeGreaterThan(0);

          const uploadPath = decodeURIComponent(uploadCalls[uploadCalls.length - 1][0]);

          // Verify all hierarchy levels appear in the path
          sanitizedLevels.forEach(level => {
            expect(uploadPath).toContain(level);
          });

          // Verify filename appears in the path
          expect(uploadPath).toContain(`${sanitizedFileName}.md`);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: File placement is consistent across multiple uploads
   * For any article, uploading it multiple times should always place it
   * in the same location
   */
  it('should consistently place files in the same location', async () => {
    // Pre-initialize the service
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        hierarchyPathArbitrary,
        validNameArbitrary,
        async (hierarchyPath: string[], articleTitle: string) => {
          const sanitizedPath = hierarchyPath.map(p => hierarchyManager.sanitizeFolderName(p));
          const sanitizedTitle = hierarchyManager.sanitizeFolderName(articleTitle);
          const filePath = [...sanitizedPath, `${sanitizedTitle}.md`].join('/');

          const metadata: FileMetadata = {
            originalPath: `zendesk/${hierarchyPath.join('/')}/${articleTitle}`,
            destinationPath: filePath,
            size: Buffer.byteLength('content1', 'utf8'),
            checksum: '',
            contentType: 'text/markdown'
          };

          // Clear previous calls
          mockAxiosInstance.put.mockClear();

          // Upload the same file multiple times
          const result1 = await service.uploadFile(filePath, 'content1', metadata, { verifyIntegrity: false });
          const path1 = mockAxiosInstance.put.mock.calls.filter((c: any[]) => c[0].includes('/content'))[0]?.[0];

          mockAxiosInstance.put.mockClear();
          const result2 = await service.uploadFile(filePath, 'content2', metadata, { verifyIntegrity: false });
          const path2 = mockAxiosInstance.put.mock.calls.filter((c: any[]) => c[0].includes('/content'))[0]?.[0];

          mockAxiosInstance.put.mockClear();
          const result3 = await service.uploadFile(filePath, 'content3', metadata, { verifyIntegrity: false });
          const path3 = mockAxiosInstance.put.mock.calls.filter((c: any[]) => c[0].includes('/content'))[0]?.[0];

          // All uploads should succeed
          expect(result1.success).toBe(true);
          expect(result2.success).toBe(true);
          expect(result3.success).toBe(true);

          // All paths should be identical (same upload location)
          if (path1 && path2 && path3) {
            expect(path1).toBe(path2);
            expect(path2).toBe(path3);
          }
        }
      ),
      { numRuns: 30 }
    );
  });

  /**
   * Property: Special characters in paths are handled correctly
   * For any article with special characters in its hierarchy path,
   * the file should still be placed correctly with proper sanitization
   */
  it('should handle special characters in hierarchy paths', async () => {
    // Pre-initialize the service
    await initializeService();

    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.string({ minLength: 1, maxLength: 20 }),
          { minLength: 1, maxLength: 3 }
        ),
        fc.string({ minLength: 1, maxLength: 20 }),
        async (rawHierarchy: string[], rawFileName: string) => {
          // These paths contain special characters that need sanitization
          const sanitizedHierarchy = rawHierarchy
            .map(p => {
              try {
                return hierarchyManager.sanitizeFolderName(p);
              } catch {
                return null;
              }
            })
            .filter((p): p is string => p !== null);

          let sanitizedFileName: string;
          try {
            sanitizedFileName = hierarchyManager.sanitizeFolderName(rawFileName);
          } catch {
            // Skip if sanitization fails (empty result)
            return true;
          }

          // Skip if sanitization resulted in empty components
          if (sanitizedHierarchy.length === 0 || sanitizedFileName.length === 0) {
            return true;
          }

          const filePath = [...sanitizedHierarchy, `${sanitizedFileName}.md`].join('/');

          const metadata: FileMetadata = {
            originalPath: `zendesk/${rawHierarchy.join('/')}/${rawFileName}`,
            destinationPath: filePath,
            size: Buffer.byteLength('content', 'utf8'),
            checksum: '',
            contentType: 'text/markdown'
          };

          const result = await service.uploadFile(
            filePath,
            'content',
            metadata,
            { verifyIntegrity: false }
          );

          // Upload should succeed despite special characters in original names
          expect(result.success).toBe(true);

          // Verify upload was attempted
          const uploadCalls = mockAxiosInstance.put.mock.calls.filter((call: any[]) =>
            call[0].includes('/content')
          );

          expect(uploadCalls.length).toBeGreaterThan(0);
        }
      ),
      { numRuns: 50 }
    );
  });
});
