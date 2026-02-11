/**
 * SharePoint Uploader Service
 * Handles file upload operations to SharePoint with batch processing,
 * concurrency control, integrity verification, and retry logic
 */

import axios, { AxiosInstance, AxiosError } from 'axios';
import crypto from 'crypto';
import {
  SharePointUploader,
  UploadResult,
  FileMetadata,
  FolderStructure,
  MigrationError,
  SharePointCredentials
} from '../../types';
import { SharePointAuthProvider } from '../auth/providers/SharePointAuthProvider';
import { HierarchyManagerService } from '../hierarchy/HierarchyManagerService';
import { appConfig } from '../../config';

interface UploadOptions {
  overwrite?: boolean;
  verifyIntegrity?: boolean;
  maxRetries?: number;
}

interface BatchUploadResult {
  successful: number;
  failed: number;
  results: UploadResult[];
}

interface RetryOptions {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

interface SharePointSite {
  id: string;
  webUrl: string;
}

interface SharePointDrive {
  id: string;
  name: string;
}

interface SharePointFolder {
  id: string;
  name: string;
  webUrl: string;
}

interface SharePointFile {
  id: string;
  name: string;
  webUrl: string;
  size: number;
  file: {
    hashes: {
      quickXorHash?: string;
      sha1Hash?: string;
      sha256Hash?: string;
    };
  };
}

export class SharePointUploaderService implements SharePointUploader {
  private authProvider: SharePointAuthProvider;
  private hierarchyManager: HierarchyManagerService;
  private axiosClient?: AxiosInstance;
  private siteId?: string;
  private driveId?: string;
  private readonly retryOptions: RetryOptions;
  private readonly concurrency: number;
  private readonly batchSize: number;

  constructor(
    authProvider: SharePointAuthProvider,
    hierarchyManager?: HierarchyManagerService
  ) {
    this.authProvider = authProvider;
    this.hierarchyManager = hierarchyManager || new HierarchyManagerService();
    this.concurrency = appConfig.sharepoint.concurrency || 3;
    this.batchSize = appConfig.sharepoint.batchSize || 10;
    this.retryOptions = {
      maxRetries: 3,
      initialDelay: 1000,
      maxDelay: 30000,
      backoffMultiplier: 2
    };
  }

  /**
   * Upload a single file to SharePoint
   */
  async uploadFile(
    filePath: string,
    content: string,
    metadata: FileMetadata,
    options: UploadOptions = {}
  ): Promise<UploadResult> {
    try {
      // Ensure we're authenticated and initialized
      await this.ensureInitialized();

      // Calculate checksum for integrity verification
      const checksum = this.calculateChecksum(content);

      // Upload with retry logic
      const uploadResult = await this.uploadWithRetry(
        filePath,
        content,
        metadata,
        options
      );

      // Verify integrity if requested
      if (options.verifyIntegrity !== false) {
        const verified = await this.verifyUpload(filePath, checksum);
        if (!verified) {
          throw new MigrationError(
            `File integrity verification failed for ${filePath}`,
            'INTEGRITY_VERIFICATION_FAILED'
          );
        }
      }

      return {
        success: true,
        fileUrl: uploadResult.fileUrl,
        checksum,
        uploadTime: new Date()
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown upload error',
        checksum: this.calculateChecksum(content),
        uploadTime: new Date()
      };
    }
  }

  /**
   * Upload multiple files in batches with concurrency control
   */
  async uploadBatch(
    files: Array<{ filePath: string; content: string; metadata: FileMetadata }>,
    options: UploadOptions = {}
  ): Promise<BatchUploadResult> {
    const results: UploadResult[] = [];
    let successful = 0;
    let failed = 0;

    // Process files in batches
    for (let i = 0; i < files.length; i += this.batchSize) {
      const batch = files.slice(i, i + this.batchSize);

      // Process batch with concurrency control
      const batchResults = await this.processBatchWithConcurrency(
        batch,
        options
      );

      // Aggregate results
      for (const result of batchResults) {
        results.push(result);
        if (result.success) {
          successful++;
        } else {
          failed++;
        }
      }

      // Add delay between batches to respect rate limits
      if (i + this.batchSize < files.length) {
        await this.delay(1000);
      }
    }

    return {
      successful,
      failed,
      results
    };
  }

  /**
   * Create folder structure in SharePoint
   */
  async createFolderStructure(hierarchy: FolderStructure): Promise<void> {
    try {
      await this.ensureInitialized();
      await this.createFolderRecursive(hierarchy, '');
    } catch (error) {
      throw new MigrationError(
        `Failed to create folder structure: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'FOLDER_CREATION_FAILED',
        error
      );
    }
  }

  /**
   * Verify file upload integrity using checksums
   */
  async verifyUpload(filePath: string, expectedChecksum: string): Promise<boolean> {
    try {
      await this.ensureInitialized();

      if (!this.axiosClient || !this.driveId) {
        throw new Error('SharePoint client not initialized');
      }

      // Get file metadata from SharePoint
      const encodedPath = encodeURIComponent(filePath);
      const response = await this.axiosClient.get<SharePointFile>(
        `/drives/${this.driveId}/root:/${encodedPath}`
      );

      if (response.status !== 200 || !response.data) {
        return false;
      }

      // Download file content to verify checksum
      const downloadResponse = await this.axiosClient.get(
        `/drives/${this.driveId}/root:/${encodedPath}:/content`,
        { responseType: 'text' }
      );

      if (downloadResponse.status !== 200) {
        return false;
      }

      // Calculate checksum of downloaded content
      const actualChecksum = this.calculateChecksum(downloadResponse.data);

      return actualChecksum === expectedChecksum;
    } catch (error) {
      console.error(`Verification failed for ${filePath}:`, error);
      return false;
    }
  }

  /**
   * Ensure SharePoint client is initialized
   */
  private async ensureInitialized(): Promise<void> {
    if (this.axiosClient && this.siteId && this.driveId) {
      return;
    }

    // Create authenticated axios client
    this.axiosClient = await this.authProvider.createAuthenticatedClient();

    // Get site ID
    this.siteId = await this.getSiteId();

    // Get drive ID for the document library
    this.driveId = await this.getDriveId();
  }

  /**
   * Get SharePoint site ID from site URL
   */
  private async getSiteId(): Promise<string> {
    if (!this.axiosClient) {
      throw new Error('Axios client not initialized');
    }

    const credentials = await this.getCredentials();
    const siteUrlParts = credentials.siteUrl.match(
      /https:\/\/([^.]+)\.sharepoint\.com\/sites\/(.+)/
    );

    if (!siteUrlParts) {
      throw new MigrationError(
        'Invalid SharePoint site URL format',
        'INVALID_SITE_URL'
      );
    }

    const [, tenant, siteName] = siteUrlParts;
    const response = await this.axiosClient.get<SharePointSite>(
      `/sites/${tenant}.sharepoint.com:/sites/${siteName}`
    );

    if (response.status !== 200 || !response.data.id) {
      throw new MigrationError(
        'Failed to retrieve SharePoint site ID',
        'SITE_ID_RETRIEVAL_FAILED'
      );
    }

    return response.data.id;
  }

  /**
   * Get drive ID for the document library
   */
  private async getDriveId(): Promise<string> {
    if (!this.axiosClient || !this.siteId) {
      throw new Error('SharePoint client not initialized');
    }

    const credentials = await this.getCredentials();
    const response = await this.axiosClient.get(
      `/sites/${this.siteId}/drives`
    );

    if (response.status !== 200 || !response.data.value) {
      throw new MigrationError(
        'Failed to retrieve SharePoint drives',
        'DRIVE_RETRIEVAL_FAILED'
      );
    }

    // Find the drive matching the library name
    const drives = response.data.value as SharePointDrive[];
    const targetDrive = drives.find(
      (drive) => drive.name === credentials.libraryName
    );

    if (!targetDrive) {
      throw new MigrationError(
        `Document library '${credentials.libraryName}' not found`,
        'LIBRARY_NOT_FOUND'
      );
    }

    return targetDrive.id;
  }

  /**
   * Upload file with retry logic
   */
  private async uploadWithRetry(
    filePath: string,
    content: string,
    metadata: FileMetadata,
    options: UploadOptions,
    attempt: number = 1
  ): Promise<{ fileUrl: string }> {
    try {
      return await this.performUpload(filePath, content, metadata, options);
    } catch (error) {
      const maxRetries = options.maxRetries || this.retryOptions.maxRetries;

      // Don't retry if we've exceeded max retries
      if (attempt >= maxRetries) {
        throw error;
      }

      // Check if error is retryable
      if (!this.isRetryableError(error)) {
        throw error;
      }

      // Calculate delay with exponential backoff
      const delay = Math.min(
        this.retryOptions.initialDelay *
          Math.pow(this.retryOptions.backoffMultiplier, attempt - 1),
        this.retryOptions.maxDelay
      );

      console.log(
        `Upload retry attempt ${attempt} for ${filePath} after ${delay}ms delay...`
      );
      await this.delay(delay);

      // Retry the upload
      return this.uploadWithRetry(filePath, content, metadata, options, attempt + 1);
    }
  }

  /**
   * Perform the actual file upload to SharePoint
   */
  private async performUpload(
    filePath: string,
    content: string,
    metadata: FileMetadata,
    options: UploadOptions
  ): Promise<{ fileUrl: string }> {
    if (!this.axiosClient || !this.driveId) {
      throw new Error('SharePoint client not initialized');
    }

    // Ensure parent folder exists
    const folderPath = this.getParentPath(filePath);
    if (folderPath) {
      await this.ensureFolderExists(folderPath);
    }

    // Upload file content
    const encodedPath = encodeURIComponent(filePath);
    const uploadUrl = `/drives/${this.driveId}/root:/${encodedPath}:/content`;

    const response = await this.axiosClient.put<SharePointFile>(
      uploadUrl,
      content,
      {
        headers: {
          'Content-Type': 'text/markdown'
        }
      }
    );

    if (response.status < 200 || response.status >= 300) {
      throw new MigrationError(
        `Upload failed with status ${response.status}`,
        'UPLOAD_FAILED'
      );
    }

    return {
      fileUrl: response.data.webUrl
    };
  }

  /**
   * Process batch of files with concurrency control
   */
  private async processBatchWithConcurrency(
    batch: Array<{ filePath: string; content: string; metadata: FileMetadata }>,
    options: UploadOptions
  ): Promise<UploadResult[]> {
    const results: UploadResult[] = [];
    const queue = [...batch];
    const inProgress = new Map<number, Promise<void>>();
    let nextId = 0;

    while (queue.length > 0 || inProgress.size > 0) {
      // Start new uploads up to concurrency limit
      while (queue.length > 0 && inProgress.size < this.concurrency) {
        const file = queue.shift()!;
        const id = nextId++;

        const uploadPromise = this.uploadFile(
          file.filePath,
          file.content,
          file.metadata,
          options
        ).then((result) => {
          results.push(result);
          inProgress.delete(id);
        }).catch((error) => {
          // Handle any unexpected errors
          console.error(`Unexpected error in batch upload:`, error);
          inProgress.delete(id);
        });

        inProgress.set(id, uploadPromise);
      }

      // Wait for at least one upload to complete
      if (inProgress.size > 0) {
        await Promise.race(Array.from(inProgress.values()));
      }
    }

    return results;
  }

  /**
   * Create folder recursively in SharePoint
   */
  private async createFolderRecursive(
    folder: FolderStructure,
    parentPath: string
  ): Promise<void> {
    const fullPath = parentPath ? `${parentPath}/${folder.path}` : folder.path;

    // Create current folder
    await this.ensureFolderExists(fullPath);

    // Create child folders
    for (const child of folder.children) {
      await this.createFolderRecursive(child, fullPath);
    }
  }

  /**
   * Ensure a folder exists in SharePoint, creating it if necessary
   */
  private async ensureFolderExists(folderPath: string): Promise<void> {
    if (!this.axiosClient || !this.driveId) {
      throw new Error('SharePoint client not initialized');
    }

    // Check if folder already exists
    const encodedPath = encodeURIComponent(folderPath);
    try {
      const checkResponse = await this.axiosClient.get(
        `/drives/${this.driveId}/root:/${encodedPath}`
      );

      if (checkResponse.status === 200) {
        // Folder exists
        return;
      }
    } catch (error) {
      // Folder doesn't exist, continue to create it
    }

    // Create folder
    const pathParts = folderPath.split('/');
    const folderName = pathParts[pathParts.length - 1];
    const parentPath = pathParts.slice(0, -1).join('/');

    // Ensure parent exists first
    if (parentPath) {
      await this.ensureFolderExists(parentPath);
    }

    // Create the folder
    const createUrl = parentPath
      ? `/drives/${this.driveId}/root:/${encodeURIComponent(parentPath)}:/children`
      : `/drives/${this.driveId}/root/children`;

    try {
      await this.axiosClient.post<SharePointFolder>(createUrl, {
        name: folderName,
        folder: {},
        '@microsoft.graph.conflictBehavior': 'rename'
      });
    } catch (error) {
      // Ignore conflict errors (folder already exists)
      if (axios.isAxiosError(error) && error.response?.status !== 409) {
        throw error;
      }
    }
  }

  /**
   * Calculate SHA-256 checksum for content
   */
  private calculateChecksum(content: string): string {
    return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
  }

  /**
   * Get parent path from file path
   */
  private getParentPath(filePath: string): string {
    const parts = filePath.split('/');
    return parts.slice(0, -1).join('/');
  }

  /**
   * Determine if an error is retryable
   */
  private isRetryableError(error: any): boolean {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError;

      // Retry on network errors
      if (!axiosError.response) {
        return true;
      }

      // Retry on rate limiting (429)
      if (axiosError.response.status === 429) {
        return true;
      }

      // Retry on server errors (5xx)
      if (axiosError.response.status >= 500) {
        return true;
      }

      // Retry on timeout
      if (
        axiosError.code === 'ETIMEDOUT' ||
        axiosError.code === 'ECONNABORTED'
      ) {
        return true;
      }

      // Retry on service unavailable
      if (axiosError.response.status === 503) {
        return true;
      }
    }

    return false;
  }

  /**
   * Delay execution for specified milliseconds
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get SharePoint credentials from auth provider
   */
  private async getCredentials(): Promise<SharePointCredentials> {
    // This is a workaround since we don't have direct access to credentials
    // In a real implementation, this would be properly injected
    return {
      tenantId: appConfig.sharepoint.tenantId,
      clientId: appConfig.sharepoint.clientId,
      clientSecret: appConfig.sharepoint.clientSecret,
      siteUrl: appConfig.sharepoint.siteUrl,
      libraryName: appConfig.sharepoint.libraryName
    };
  }

  /**
   * Clear internal state (useful for testing)
   */
  clearState(): void {
    this.axiosClient = undefined;
    this.siteId = undefined;
    this.driveId = undefined;
  }

  /**
   * Get upload statistics
   */
  getStats(): {
    concurrency: number;
    batchSize: number;
    maxRetries: number;
  } {
    return {
      concurrency: this.concurrency,
      batchSize: this.batchSize,
      maxRetries: this.retryOptions.maxRetries
    };
  }
}
