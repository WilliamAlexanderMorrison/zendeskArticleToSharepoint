/**
 * Credential Store
 * Handles secure storage and retrieval of API credentials
 * Implements in-memory storage with basic obfuscation for security
 */

import { ZendeskCredentials, SharePointCredentials } from '../../types';

interface StoredCredentials {
  data: string;
  timestamp: number;
}

export class CredentialStore {
  private zendeskCredentials?: StoredCredentials;
  private sharepointCredentials?: StoredCredentials;

  constructor() {
    // Initialize empty store
  }

  /**
   * Store Zendesk credentials securely
   */
  async storeZendeskCredentials(credentials: ZendeskCredentials): Promise<void> {
    try {
      const encoded = this.encodeCredentials(credentials);
      this.zendeskCredentials = {
        data: encoded,
        timestamp: Date.now()
      };
    } catch (error) {
      throw new Error(`Failed to store Zendesk credentials: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Store SharePoint credentials securely
   */
  async storeSharePointCredentials(credentials: SharePointCredentials): Promise<void> {
    try {
      const encoded = this.encodeCredentials(credentials);
      this.sharepointCredentials = {
        data: encoded,
        timestamp: Date.now()
      };
    } catch (error) {
      throw new Error(`Failed to store SharePoint credentials: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Retrieve Zendesk credentials
   */
  async getZendeskCredentials(): Promise<ZendeskCredentials | null> {
    if (!this.zendeskCredentials) {
      return null;
    }

    try {
      return this.decodeCredentials(this.zendeskCredentials.data) as ZendeskCredentials;
    } catch (error) {
      // Clear corrupted credentials
      this.zendeskCredentials = undefined;
      return null;
    }
  }

  /**
   * Retrieve SharePoint credentials
   */
  async getSharePointCredentials(): Promise<SharePointCredentials | null> {
    if (!this.sharepointCredentials) {
      return null;
    }

    try {
      return this.decodeCredentials(this.sharepointCredentials.data) as SharePointCredentials;
    } catch (error) {
      // Clear corrupted credentials
      this.sharepointCredentials = undefined;
      return null;
    }
  }

  /**
   * Clear Zendesk credentials
   */
  async clearZendeskCredentials(): Promise<void> {
    this.zendeskCredentials = undefined;
  }

  /**
   * Clear SharePoint credentials
   */
  async clearSharePointCredentials(): Promise<void> {
    this.sharepointCredentials = undefined;
  }

  /**
   * Check if Zendesk credentials are stored
   */
  hasZendeskCredentials(): boolean {
    return this.zendeskCredentials !== undefined;
  }

  /**
   * Check if SharePoint credentials are stored
   */
  hasSharePointCredentials(): boolean {
    return this.sharepointCredentials !== undefined;
  }

  /**
   * Get the timestamp when credentials were last stored
   */
  getCredentialsTimestamp(service: 'zendesk' | 'sharepoint'): number | null {
    const credentials = service === 'zendesk' ? this.zendeskCredentials : this.sharepointCredentials;
    return credentials?.timestamp || null;
  }

  /**
   * Clear all stored credentials
   */
  async clearAllCredentials(): Promise<void> {
    this.zendeskCredentials = undefined;
    this.sharepointCredentials = undefined;
  }

  /**
   * Encode credentials using simple string manipulation (basic obfuscation)
   * Note: This is not encryption, just basic obfuscation for in-memory storage
   */
  private encodeCredentials(credentials: any): string {
    try {
      const credentialsJson = JSON.stringify(credentials);
      // Simple character shifting for basic obfuscation
      return credentialsJson.split('').map(char => 
        String.fromCharCode(char.charCodeAt(0) + 1)
      ).join('');
    } catch (error) {
      throw new Error(`Encoding failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Decode credentials from encoded string
   */
  private decodeCredentials(encoded: string): any {
    try {
      // Reverse the character shifting
      const credentialsJson = encoded.split('').map(char => 
        String.fromCharCode(char.charCodeAt(0) - 1)
      ).join('');
      return JSON.parse(credentialsJson);
    } catch (error) {
      throw new Error(`Decoding failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Sanitize credentials for logging (removes sensitive data)
   */
  static sanitizeCredentialsForLogging(credentials: ZendeskCredentials | SharePointCredentials): any {
    if ('apiToken' in credentials) {
      // Zendesk credentials
      return {
        subdomain: credentials.subdomain,
        email: credentials.email,
        apiToken: '***REDACTED***'
      };
    } else {
      // SharePoint credentials
      return {
        tenantId: credentials.tenantId,
        clientId: credentials.clientId,
        clientSecret: '***REDACTED***',
        siteUrl: credentials.siteUrl,
        libraryName: credentials.libraryName
      };
    }
  }
}