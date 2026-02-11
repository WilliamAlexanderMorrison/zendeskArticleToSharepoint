/**
 * SharePoint Authentication Provider
 * Handles SharePoint OAuth 2.0 authentication and token management
 */

import axios, { AxiosError, AxiosInstance } from 'axios';
import { SharePointCredentials, AuthResult } from '../../../types';
import { CredentialStore } from '../CredentialStore';

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope: string;
}

interface StoredToken {
  accessToken: string;
  expiresAt: Date;
  scope: string;
}

export class SharePointAuthProvider {
  private storedToken?: StoredToken;
  private static readonly TOKEN_BUFFER_MINUTES = 5; // Refresh token 5 minutes before expiry
  private axiosInstance: AxiosInstance;

  constructor(private credentialStore: CredentialStore, axiosInstance?: AxiosInstance) {
    this.axiosInstance = axiosInstance || axios;
  }

  /**
   * Authenticate with SharePoint using OAuth 2.0 client credentials flow
   */
  async authenticate(credentials: SharePointCredentials): Promise<AuthResult> {
    try {
      const tokenResult = await this.getAccessToken(credentials);
      
      if (tokenResult.success && tokenResult.token && tokenResult.expiresAt) {
        this.storedToken = {
          accessToken: tokenResult.token,
          expiresAt: tokenResult.expiresAt,
          scope: 'https://graph.microsoft.com/.default'
        };

        // Test the token by making a simple API call
        const testResult = await this.testToken(credentials, tokenResult.token);
        
        if (testResult.success) {
          return tokenResult;
        } else {
          this.storedToken = undefined;
          return testResult;
        }
      } else {
        return tokenResult;
      }
    } catch (error) {
      this.storedToken = undefined;
      
      return {
        success: false,
        error: `SharePoint authentication failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Get access token using OAuth 2.0 client credentials flow
   */
  private async getAccessToken(credentials: SharePointCredentials): Promise<AuthResult> {
    try {
      const tokenUrl = `https://login.microsoftonline.com/${credentials.tenantId}/oauth2/v2.0/token`;
      
      const params = new URLSearchParams({
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
        scope: 'https://graph.microsoft.com/.default',
        grant_type: 'client_credentials'
      });

      const response = await this.axiosInstance.post<TokenResponse>(tokenUrl, params, {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
        },
        timeout: 10000 // 10 second timeout
      });

      if (response.status === 200 && response.data.access_token) {
        const expiresAt = new Date(Date.now() + (response.data.expires_in * 1000));
        
        return {
          success: true,
          token: response.data.access_token,
          expiresAt
        };
      } else {
        return {
          success: false,
          error: 'Invalid response from Microsoft OAuth endpoint'
        };
      }
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        
        if (axiosError.response?.status === 400) {
          const errorData = axiosError.response.data as any;
          if (errorData?.error === 'invalid_client') {
            return {
              success: false,
              error: 'Invalid SharePoint client ID or client secret. Please verify your credentials.'
            };
          } else if (errorData?.error === 'invalid_scope') {
            return {
              success: false,
              error: 'Invalid scope requested. Please check your SharePoint application permissions.'
            };
          } else {
            return {
              success: false,
              error: `OAuth error: ${errorData?.error_description || axiosError.message}`
            };
          }
        } else if (axiosError.response?.status === 401) {
          return {
            success: false,
            error: 'Unauthorized. Please check your SharePoint tenant ID and credentials.'
          };
        } else if (axiosError.code === 'ETIMEDOUT') {
          return {
            success: false,
            error: 'Connection to Microsoft OAuth endpoint timed out. Please try again.'
          };
        } else {
          return {
            success: false,
            error: `OAuth request failed: ${axiosError.message}`
          };
        }
      } else {
        return {
          success: false,
          error: `Token request failed: ${error instanceof Error ? error.message : 'Unknown error'}`
        };
      }
    }
  }

  /**
   * Test the access token by making a simple API call
   */
  private async testToken(credentials: SharePointCredentials, token: string): Promise<AuthResult> {
    try {
      // Extract site information from the site URL
      const siteUrlParts = credentials.siteUrl.match(/https:\/\/([^.]+)\.sharepoint\.com\/sites\/(.+)/);
      if (!siteUrlParts) {
        return {
          success: false,
          error: 'Invalid SharePoint site URL format'
        };
      }

      const [, tenant, siteName] = siteUrlParts;
      const graphUrl = `https://graph.microsoft.com/v1.0/sites/${tenant}.sharepoint.com:/sites/${siteName}`;

      const response = await this.axiosInstance.get(graphUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
        },
        timeout: 10000 // 10 second timeout
      });

      if (response.status === 200 && response.data.id) {
        return {
          success: true,
          token
        };
      } else {
        return {
          success: false,
          error: 'Unable to access SharePoint site with provided credentials'
        };
      }
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        
        if (axiosError.response?.status === 401) {
          return {
            success: false,
            error: 'Access token is invalid or expired'
          };
        } else if (axiosError.response?.status === 403) {
          return {
            success: false,
            error: 'Access denied. Please ensure your application has the necessary SharePoint permissions.'
          };
        } else if (axiosError.response?.status === 404) {
          return {
            success: false,
            error: 'SharePoint site not found. Please verify the site URL is correct.'
          };
        } else {
          return {
            success: false,
            error: `SharePoint API error: ${axiosError.message}`
          };
        }
      } else {
        return {
          success: false,
          error: `Token test failed: ${error instanceof Error ? error.message : 'Unknown error'}`
        };
      }
    }
  }

  /**
   * Refresh the access token
   */
  async refreshToken(): Promise<AuthResult> {
    const credentials = await this.credentialStore.getSharePointCredentials();
    
    if (!credentials) {
      return {
        success: false,
        error: 'No SharePoint credentials available for token refresh'
      };
    }

    return await this.authenticate(credentials);
  }

  /**
   * Check if currently authenticated and token is valid
   */
  isAuthenticated(): boolean {
    if (!this.storedToken || !this.credentialStore.hasSharePointCredentials()) {
      return false;
    }

    // Check if token is expired (with buffer)
    const bufferTime = SharePointAuthProvider.TOKEN_BUFFER_MINUTES * 60 * 1000;
    const expiryWithBuffer = new Date(this.storedToken.expiresAt.getTime() - bufferTime);
    
    return new Date() < expiryWithBuffer;
  }

  /**
   * Get authentication headers for API requests
   */
  async getAuthHeaders(): Promise<Record<string, string>> {
    if (!this.isAuthenticated()) {
      // Try to refresh the token
      const refreshResult = await this.refreshToken();
      if (!refreshResult.success) {
        throw new Error('Unable to get valid SharePoint access token');
      }
    }

    if (!this.storedToken) {
      throw new Error('No SharePoint access token available');
    }

    return {
      'Authorization': `Bearer ${this.storedToken.accessToken}`,
      'Content-Type': 'application/json',
      'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
    };
  }

  /**
   * Get the current access token
   */
  async getAccessTokenString(): Promise<string> {
    if (!this.isAuthenticated()) {
      // Try to refresh the token
      const refreshResult = await this.refreshToken();
      if (!refreshResult.success || !refreshResult.token) {
        throw new Error('Unable to get valid SharePoint access token');
      }
      return refreshResult.token;
    }

    if (!this.storedToken) {
      throw new Error('No SharePoint access token available');
    }

    return this.storedToken.accessToken;
  }

  /**
   * Clear authentication state
   */
  clearAuthentication(): void {
    this.storedToken = undefined;
  }

  /**
   * Get token expiration time
   */
  getTokenExpiration(): Date | undefined {
    return this.storedToken?.expiresAt;
  }

  /**
   * Check if token needs refresh (within buffer time)
   */
  needsRefresh(): boolean {
    if (!this.storedToken) {
      return true;
    }

    const bufferTime = SharePointAuthProvider.TOKEN_BUFFER_MINUTES * 60 * 1000;
    const expiryWithBuffer = new Date(this.storedToken.expiresAt.getTime() - bufferTime);
    
    return new Date() >= expiryWithBuffer;
  }

  /**
   * Create authenticated axios instance for SharePoint/Graph API calls
   */
  async createAuthenticatedClient(): Promise<any> {
    if (!this.isAuthenticated()) {
      throw new Error('Not authenticated with SharePoint');
    }

    const headers = await this.getAuthHeaders();

    return this.axiosInstance.create({
      baseURL: 'https://graph.microsoft.com/v1.0',
      headers,
      timeout: 30000, // 30 second timeout for API calls
      validateStatus: (status) => status < 500 // Don't throw on 4xx errors
    });
  }
}