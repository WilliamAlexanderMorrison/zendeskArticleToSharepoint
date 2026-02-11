/**
 * Authentication Manager Service
 * Handles secure authentication with Zendesk and SharePoint APIs
 * Implements credential management, token refresh, and secure storage
 */

import { 
  AuthenticationManager as IAuthenticationManager,
  ZendeskCredentials,
  SharePointCredentials,
  AuthResult,
  AuthenticationError
} from '../../types';
import { appConfig } from '../../config';
import { ZendeskAuthProvider } from './providers/ZendeskAuthProvider';
import { SharePointAuthProvider } from './providers/SharePointAuthProvider';
import { CredentialStore } from './CredentialStore';
import { AxiosInstance } from 'axios';

export class AuthenticationManager implements IAuthenticationManager {
  private zendeskProvider: ZendeskAuthProvider;
  private sharepointProvider: SharePointAuthProvider;
  private credentialStore: CredentialStore;

  constructor(axiosInstance?: AxiosInstance) {
    this.credentialStore = new CredentialStore();
    this.zendeskProvider = new ZendeskAuthProvider(this.credentialStore, axiosInstance);
    this.sharepointProvider = new SharePointAuthProvider(this.credentialStore, axiosInstance);
  }

  /**
   * Authenticate with Zendesk using API token
   */
  async authenticateZendesk(credentials?: ZendeskCredentials): Promise<AuthResult> {
    try {
      // Use provided credentials or fall back to config
      const creds = credentials || {
        subdomain: appConfig.zendesk.subdomain,
        email: appConfig.zendesk.email,
        apiToken: appConfig.zendesk.apiToken
      };

      // Validate credentials
      this.validateZendeskCredentials(creds);

      // Store credentials securely
      await this.credentialStore.storeZendeskCredentials(creds);

      // Test authentication
      const result = await this.zendeskProvider.authenticate(creds);
      
      if (result.success) {
        console.log('Zendesk authentication successful');
      }

      return result;
    } catch (error) {
      const authError = new AuthenticationError(
        `Zendesk authentication failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'zendesk',
        error
      );
      
      return {
        success: false,
        error: authError.message
      };
    }
  }

  /**
   * Authenticate with SharePoint using OAuth 2.0
   */
  async authenticateSharePoint(credentials?: SharePointCredentials): Promise<AuthResult> {
    try {
      // Use provided credentials or fall back to config
      const creds = credentials || {
        tenantId: appConfig.sharepoint.tenantId,
        clientId: appConfig.sharepoint.clientId,
        clientSecret: appConfig.sharepoint.clientSecret,
        siteUrl: appConfig.sharepoint.siteUrl,
        libraryName: appConfig.sharepoint.libraryName
      };

      // Validate credentials
      this.validateSharePointCredentials(creds);

      // Store credentials securely
      await this.credentialStore.storeSharePointCredentials(creds);

      // Authenticate and get access token
      const result = await this.sharepointProvider.authenticate(creds);
      
      if (result.success) {
        console.log('SharePoint authentication successful');
      }

      return result;
    } catch (error) {
      const authError = new AuthenticationError(
        `SharePoint authentication failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'sharepoint',
        error
      );
      
      return {
        success: false,
        error: authError.message
      };
    }
  }

  /**
   * Refresh authentication token for the specified service
   */
  async refreshToken(service: 'zendesk' | 'sharepoint'): Promise<string> {
    try {
      if (service === 'zendesk') {
        // Zendesk uses API tokens which don't expire, so return existing token
        const credentials = await this.credentialStore.getZendeskCredentials();
        if (!credentials) {
          throw new AuthenticationError('No Zendesk credentials found', 'zendesk');
        }
        return credentials.apiToken;
      } else {
        // SharePoint uses OAuth tokens that can be refreshed
        const result = await this.sharepointProvider.refreshToken();
        if (!result.success || !result.token) {
          throw new AuthenticationError('Failed to refresh SharePoint token', 'sharepoint');
        }
        return result.token;
      }
    } catch (error) {
      throw new AuthenticationError(
        `Token refresh failed for ${service}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        service,
        error
      );
    }
  }

  /**
   * Check if the service is currently authenticated
   */
  isAuthenticated(service: 'zendesk' | 'sharepoint'): boolean {
    try {
      if (service === 'zendesk') {
        return this.zendeskProvider.isAuthenticated();
      } else {
        return this.sharepointProvider.isAuthenticated();
      }
    } catch (error) {
      console.error(`Error checking authentication status for ${service}:`, error);
      return false;
    }
  }

  /**
   * Get authentication headers for API requests
   */
  async getAuthHeaders(service: 'zendesk' | 'sharepoint'): Promise<Record<string, string>> {
    if (!this.isAuthenticated(service)) {
      throw new AuthenticationError(`Not authenticated with ${service}`, service);
    }

    if (service === 'zendesk') {
      return await this.zendeskProvider.getAuthHeaders();
    } else {
      return await this.sharepointProvider.getAuthHeaders();
    }
  }

  /**
   * Clear stored credentials and tokens for a service
   */
  async clearCredentials(service: 'zendesk' | 'sharepoint'): Promise<void> {
    try {
      if (service === 'zendesk') {
        await this.credentialStore.clearZendeskCredentials();
        this.zendeskProvider.clearAuthentication();
      } else {
        await this.credentialStore.clearSharePointCredentials();
        this.sharepointProvider.clearAuthentication();
      }
    } catch (error) {
      console.error(`Error clearing credentials for ${service}:`, error);
      throw new AuthenticationError(
        `Failed to clear credentials for ${service}`,
        service,
        error
      );
    }
  }

  /**
   * Validate Zendesk credentials format
   */
  private validateZendeskCredentials(credentials: ZendeskCredentials): void {
    if (!credentials.subdomain || !credentials.subdomain.trim()) {
      throw new Error('Zendesk subdomain is required');
    }

    if (!credentials.email || !credentials.email.includes('@')) {
      throw new Error('Valid Zendesk email is required');
    }

    if (!credentials.apiToken || !credentials.apiToken.trim()) {
      throw new Error('Zendesk API token is required');
    }

    // Validate subdomain format
    if (!/^[a-zA-Z0-9-]+$/.test(credentials.subdomain)) {
      throw new Error('Zendesk subdomain must contain only alphanumeric characters and hyphens');
    }
  }

  /**
   * Validate SharePoint credentials format
   */
  private validateSharePointCredentials(credentials: SharePointCredentials): void {
    if (!credentials.tenantId || !credentials.tenantId.trim()) {
      throw new Error('SharePoint tenant ID is required');
    }

    if (!credentials.clientId || !credentials.clientId.trim()) {
      throw new Error('SharePoint client ID is required');
    }

    if (!credentials.clientSecret || !credentials.clientSecret.trim()) {
      throw new Error('SharePoint client secret is required');
    }

    if (!credentials.siteUrl || !credentials.siteUrl.startsWith('https://')) {
      throw new Error('SharePoint site URL is required and must use HTTPS');
    }

    if (!credentials.libraryName || !credentials.libraryName.trim()) {
      throw new Error('SharePoint library name is required');
    }

    // Validate GUID format for tenant ID and client ID
    const guidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    
    if (!guidRegex.test(credentials.tenantId)) {
      throw new Error('SharePoint tenant ID must be a valid GUID');
    }

    if (!guidRegex.test(credentials.clientId)) {
      throw new Error('SharePoint client ID must be a valid GUID');
    }
  }
}