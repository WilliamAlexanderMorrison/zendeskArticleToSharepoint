/**
 * Zendesk Authentication Provider
 * Handles Zendesk API token authentication and validation
 */

import axios, { AxiosError, AxiosInstance } from 'axios';
import { ZendeskCredentials, AuthResult } from '../../../types';
import { CredentialStore } from '../CredentialStore';

export class ZendeskAuthProvider {
  private isAuthenticatedFlag = false;
  private lastAuthTime?: Date;
  private axiosInstance: AxiosInstance;

  constructor(private credentialStore: CredentialStore, axiosInstance?: AxiosInstance) {
    this.axiosInstance = axiosInstance || axios;
  }

  /**
   * Authenticate with Zendesk using API token
   */
  async authenticate(credentials: ZendeskCredentials): Promise<AuthResult> {
    try {
      // Test the credentials by making a simple API call
      const testResult = await this.testCredentials(credentials);
      
      if (testResult.success) {
        this.isAuthenticatedFlag = true;
        this.lastAuthTime = new Date();
        
        return {
          success: true,
          token: credentials.apiToken,
          // Zendesk API tokens don't expire
          expiresAt: undefined
        };
      } else {
        this.isAuthenticatedFlag = false;
        return testResult;
      }
    } catch (error) {
      this.isAuthenticatedFlag = false;
      
      return {
        success: false,
        error: `Zendesk authentication failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Test credentials by making a simple API call to Zendesk
   */
  private async testCredentials(credentials: ZendeskCredentials): Promise<AuthResult> {
    try {
      const baseUrl = `https://${credentials.subdomain}.zendesk.com`;
      const auth = Buffer.from(`${credentials.email}/token:${credentials.apiToken}`).toString('base64');
      
      // Make a simple API call to test authentication
      const response = await this.axiosInstance.get(`${baseUrl}/api/v2/users/me.json`, {
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/json',
          'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
        },
        timeout: 10000 // 10 second timeout
      });

      if (response.status === 200 && response.data.user) {
        return {
          success: true,
          token: credentials.apiToken
        };
      } else {
        return {
          success: false,
          error: 'Invalid response from Zendesk API'
        };
      }
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        
        if (axiosError.response?.status === 401) {
          return {
            success: false,
            error: 'Invalid Zendesk credentials. Please check your email and API token.'
          };
        } else if (axiosError.response?.status === 403) {
          return {
            success: false,
            error: 'Access denied. Please ensure your API token has the necessary permissions.'
          };
        } else if (axiosError.code === 'ENOTFOUND' || axiosError.code === 'ECONNREFUSED') {
          return {
            success: false,
            error: `Cannot connect to Zendesk subdomain '${credentials.subdomain}'. Please verify the subdomain is correct.`
          };
        } else if (axiosError.code === 'ETIMEDOUT') {
          return {
            success: false,
            error: 'Connection to Zendesk timed out. Please try again.'
          };
        } else {
          return {
            success: false,
            error: `Zendesk API error: ${axiosError.message}`
          };
        }
      } else {
        return {
          success: false,
          error: `Authentication test failed: ${error instanceof Error ? error.message : 'Unknown error'}`
        };
      }
    }
  }

  /**
   * Check if currently authenticated
   */
  isAuthenticated(): boolean {
    return this.isAuthenticatedFlag && this.credentialStore.hasZendeskCredentials();
  }

  /**
   * Get authentication headers for API requests
   */
  async getAuthHeaders(): Promise<Record<string, string>> {
    const credentials = await this.credentialStore.getZendeskCredentials();
    
    if (!credentials) {
      throw new Error('No Zendesk credentials available');
    }

    const auth = Buffer.from(`${credentials.email}/token:${credentials.apiToken}`).toString('base64');
    
    return {
      'Authorization': `Basic ${auth}`,
      'Content-Type': 'application/json',
      'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
    };
  }

  /**
   * Get the base URL for Zendesk API calls
   */
  async getBaseUrl(): Promise<string> {
    const credentials = await this.credentialStore.getZendeskCredentials();
    
    if (!credentials) {
      throw new Error('No Zendesk credentials available');
    }

    return `https://${credentials.subdomain}.zendesk.com`;
  }

  /**
   * Clear authentication state
   */
  clearAuthentication(): void {
    this.isAuthenticatedFlag = false;
    this.lastAuthTime = undefined;
  }

  /**
   * Get the last authentication time
   */
  getLastAuthTime(): Date | undefined {
    return this.lastAuthTime;
  }

  /**
   * Validate API token format
   */
  static validateApiToken(token: string): boolean {
    // Zendesk API tokens are typically 40 characters long and alphanumeric
    return /^[a-zA-Z0-9]{20,}$/.test(token);
  }

  /**
   * Create authenticated axios instance for Zendesk API calls
   */
  async createAuthenticatedClient(): Promise<any> {
    if (!this.isAuthenticated()) {
      throw new Error('Not authenticated with Zendesk');
    }

    const headers = await this.getAuthHeaders();
    const baseUrl = await this.getBaseUrl();

    return this.axiosInstance.create({
      baseURL: baseUrl,
      headers,
      timeout: 30000, // 30 second timeout for API calls
      validateStatus: (status) => status < 500 // Don't throw on 4xx errors
    });
  }
}