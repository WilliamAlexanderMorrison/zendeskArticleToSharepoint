/**
 * Unit tests for SharePointAuthProvider
 * Tests SharePoint OAuth 2.0 authentication, token management, and error handling
 */

import axios from 'axios';
import { SharePointAuthProvider } from './SharePointAuthProvider';
import { CredentialStore } from '../CredentialStore';
import { SharePointCredentials } from '../../../types';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock CredentialStore
jest.mock('../CredentialStore');
const MockedCredentialStore = CredentialStore as jest.MockedClass<typeof CredentialStore>;

describe('SharePointAuthProvider', () => {
  let provider: SharePointAuthProvider;
  let mockCredentialStore: jest.Mocked<CredentialStore>;

  const validCredentials: SharePointCredentials = {
    tenantId: '12345678-1234-1234-1234-123456789012',
    clientId: '87654321-4321-4321-4321-210987654321',
    clientSecret: 'test-client-secret-value',
    siteUrl: 'https://test-tenant.sharepoint.com/sites/test-site',
    libraryName: 'Documents'
  };

  const mockTokenResponse = {
    access_token: 'mock-access-token-12345',
    token_type: 'Bearer',
    expires_in: 3600,
    scope: 'https://graph.microsoft.com/.default'
  };

  const mockSiteResponse = {
    id: 'test-tenant.sharepoint.com,12345678-1234-1234-1234-123456789012,87654321-4321-4321-4321-210987654321',
    displayName: 'Test Site',
    webUrl: 'https://test-tenant.sharepoint.com/sites/test-site'
  };

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockCredentialStore = new MockedCredentialStore() as jest.Mocked<CredentialStore>;
    provider = new SharePointAuthProvider(mockCredentialStore);
  });

  describe('authenticate', () => {
    it('should successfully authenticate with valid credentials', async () => {
      // Arrange
      mockedAxios.post.mockResolvedValue({
        status: 200,
        data: mockTokenResponse
      });
      mockedAxios.get.mockResolvedValue({
        status: 200,
        data: mockSiteResponse
      });
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(true);
      expect(result.token).toBe(mockTokenResponse.access_token);
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(provider.isAuthenticated()).toBe(true);
      
      // Verify OAuth token request
      expect(mockedAxios.post).toHaveBeenCalledWith(
        `https://login.microsoftonline.com/${validCredentials.tenantId}/oauth2/v2.0/token`,
        expect.any(URLSearchParams),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
          }),
          timeout: 10000
        })
      );

      // Verify site access test
      expect(mockedAxios.get).toHaveBeenCalledWith(
        'https://graph.microsoft.com/v1.0/sites/test-tenant.sharepoint.com:/sites/test-site',
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': `Bearer ${mockTokenResponse.access_token}`,
            'Content-Type': 'application/json',
            'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
          }),
          timeout: 10000
        })
      );
    });

    it('should fail authentication with invalid client credentials (400)', async () => {
      // Arrange
      const axiosError = {
        isAxiosError: true,
        response: {
          status: 400,
          data: {
            error: 'invalid_client',
            error_description: 'Invalid client credentials'
          }
        },
        message: 'Request failed with status code 400'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.post.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid SharePoint client ID or client secret');
      expect(provider.isAuthenticated()).toBe(false);
    });

    it('should fail authentication with invalid scope (400)', async () => {
      // Arrange
      const axiosError = {
        isAxiosError: true,
        response: {
          status: 400,
          data: {
            error: 'invalid_scope',
            error_description: 'The provided scope is invalid'
          }
        },
        message: 'Request failed with status code 400'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.post.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid scope requested');
    });

    it('should fail authentication with unauthorized tenant (401)', async () => {
      // Arrange
      const axiosError = {
        isAxiosError: true,
        response: { status: 401 },
        message: 'Request failed with status code 401'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.post.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Unauthorized. Please check your SharePoint tenant ID');
    });

    it('should handle OAuth timeout errors', async () => {
      // Arrange
      const axiosError = {
        isAxiosError: true,
        code: 'ETIMEDOUT',
        message: 'timeout of 10000ms exceeded'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.post.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Connection to Microsoft OAuth endpoint timed out');
    });

    it('should fail when token test returns 401 (invalid token)', async () => {
      // Arrange
      mockedAxios.post.mockResolvedValue({
        status: 200,
        data: mockTokenResponse
      });
      
      const axiosError = {
        isAxiosError: true,
        response: { status: 401 },
        message: 'Request failed with status code 401'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Access token is invalid or expired');
      expect(provider.isAuthenticated()).toBe(false);
    });

    it('should fail when token test returns 403 (insufficient permissions)', async () => {
      // Arrange
      mockedAxios.post.mockResolvedValue({
        status: 200,
        data: mockTokenResponse
      });
      
      const axiosError = {
        isAxiosError: true,
        response: { status: 403 },
        message: 'Request failed with status code 403'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Access denied. Please ensure your application has the necessary SharePoint permissions');
    });

    it('should fail when token test returns 404 (site not found)', async () => {
      // Arrange
      mockedAxios.post.mockResolvedValue({
        status: 200,
        data: mockTokenResponse
      });
      
      const axiosError = {
        isAxiosError: true,
        response: { status: 404 },
        message: 'Request failed with status code 404'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('SharePoint site not found. Please verify the site URL is correct');
    });

    it('should handle invalid site URL format', async () => {
      // Arrange
      const invalidCredentials = {
        ...validCredentials,
        siteUrl: 'https://invalid-format.com'
      };
      
      mockedAxios.post.mockResolvedValue({
        status: 200,
        data: mockTokenResponse
      });

      // Act
      const result = await provider.authenticate(invalidCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid SharePoint site URL format');
    });

    it('should handle non-axios errors during authentication', async () => {
      // Arrange
      const genericError = new Error('Generic network error');
      mockedAxios.isAxiosError.mockReturnValue(false);
      mockedAxios.post.mockRejectedValue(genericError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Token request failed');
    });
  });

  describe('refreshToken', () => {
    it('should successfully refresh token', async () => {
      // Arrange
      const newToken = 'new-access-token-67890';
      const newTokenResponse = {
        ...mockTokenResponse,
        access_token: newToken
      };
      
      mockCredentialStore.getSharePointCredentials.mockResolvedValue(validCredentials);
      mockedAxios.post.mockResolvedValue({
        status: 200,
        data: newTokenResponse
      });
      mockedAxios.get.mockResolvedValue({
        status: 200,
        data: mockSiteResponse
      });

      // Act
      const result = await provider.refreshToken();

      // Assert
      expect(result.success).toBe(true);
      expect(result.token).toBe(newToken);
      expect(mockCredentialStore.getSharePointCredentials).toHaveBeenCalled();
    });

    it('should fail when no credentials available', async () => {
      // Arrange
      mockCredentialStore.getSharePointCredentials.mockResolvedValue(null);

      // Act
      const result = await provider.refreshToken();

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('No SharePoint credentials available for token refresh');
    });
  });

  describe('isAuthenticated', () => {
    it('should return true when authenticated with valid token', () => {
      // Arrange
      const futureExpiry = new Date(Date.now() + 3600000); // 1 hour from now
      provider['storedToken'] = {
        accessToken: 'valid-token',
        expiresAt: futureExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);

      // Act
      const result = provider.isAuthenticated();

      // Assert
      expect(result).toBe(true);
    });

    it('should return false when token is expired', () => {
      // Arrange
      const pastExpiry = new Date(Date.now() - 3600000); // 1 hour ago
      provider['storedToken'] = {
        accessToken: 'expired-token',
        expiresAt: pastExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);

      // Act
      const result = provider.isAuthenticated();

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when token expires within buffer time', () => {
      // Arrange
      const nearExpiry = new Date(Date.now() + 240000); // 4 minutes from now (less than 5 minute buffer)
      provider['storedToken'] = {
        accessToken: 'near-expired-token',
        expiresAt: nearExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);

      // Act
      const result = provider.isAuthenticated();

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when no token stored', () => {
      // Arrange
      provider['storedToken'] = undefined;
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);

      // Act
      const result = provider.isAuthenticated();

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when no credentials exist', () => {
      // Arrange
      const futureExpiry = new Date(Date.now() + 3600000);
      provider['storedToken'] = {
        accessToken: 'valid-token',
        expiresAt: futureExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(false);

      // Act
      const result = provider.isAuthenticated();

      // Assert
      expect(result).toBe(false);
    });
  });

  describe('getAuthHeaders', () => {
    it('should return correct authentication headers when authenticated', async () => {
      // Arrange
      const token = 'valid-access-token';
      const futureExpiry = new Date(Date.now() + 3600000);
      provider['storedToken'] = {
        accessToken: token,
        expiresAt: futureExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);

      // Act
      const headers = await provider.getAuthHeaders();

      // Assert
      expect(headers).toEqual({
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
      });
    });

    it('should refresh token and return headers when token is expired', async () => {
      // Arrange
      const oldToken = 'expired-token';
      const newToken = 'refreshed-token';
      const pastExpiry = new Date(Date.now() - 3600000);
      
      provider['storedToken'] = {
        accessToken: oldToken,
        expiresAt: pastExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);
      mockCredentialStore.getSharePointCredentials.mockResolvedValue(validCredentials);
      
      mockedAxios.post.mockResolvedValue({
        status: 200,
        data: { ...mockTokenResponse, access_token: newToken }
      });
      mockedAxios.get.mockResolvedValue({
        status: 200,
        data: mockSiteResponse
      });

      // Act
      const headers = await provider.getAuthHeaders();

      // Assert
      expect(headers['Authorization']).toBe(`Bearer ${newToken}`);
      expect(mockCredentialStore.getSharePointCredentials).toHaveBeenCalled();
    });

    it('should throw error when token refresh fails', async () => {
      // Arrange
      const pastExpiry = new Date(Date.now() - 3600000);
      provider['storedToken'] = {
        accessToken: 'expired-token',
        expiresAt: pastExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);
      mockCredentialStore.getSharePointCredentials.mockResolvedValue(null);

      // Act & Assert
      await expect(provider.getAuthHeaders()).rejects.toThrow('Unable to get valid SharePoint access token');
    });

    it('should throw error when no token available', async () => {
      // Arrange
      provider['storedToken'] = undefined;
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(false);

      // Act & Assert
      await expect(provider.getAuthHeaders()).rejects.toThrow('Unable to get valid SharePoint access token');
    });
  });

  describe('getAccessTokenString', () => {
    it('should return access token when authenticated', async () => {
      // Arrange
      const token = 'valid-access-token';
      const futureExpiry = new Date(Date.now() + 3600000);
      provider['storedToken'] = {
        accessToken: token,
        expiresAt: futureExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);

      // Act
      const result = await provider.getAccessTokenString();

      // Assert
      expect(result).toBe(token);
    });

    it('should refresh and return new token when expired', async () => {
      // Arrange
      const newToken = 'refreshed-access-token';
      const pastExpiry = new Date(Date.now() - 3600000);
      
      provider['storedToken'] = {
        accessToken: 'expired-token',
        expiresAt: pastExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);
      mockCredentialStore.getSharePointCredentials.mockResolvedValue(validCredentials);
      
      mockedAxios.post.mockResolvedValue({
        status: 200,
        data: { ...mockTokenResponse, access_token: newToken }
      });
      mockedAxios.get.mockResolvedValue({
        status: 200,
        data: mockSiteResponse
      });

      // Act
      const result = await provider.getAccessTokenString();

      // Assert
      expect(result).toBe(newToken);
    });

    it('should throw error when refresh fails', async () => {
      // Arrange
      const pastExpiry = new Date(Date.now() - 3600000);
      provider['storedToken'] = {
        accessToken: 'expired-token',
        expiresAt: pastExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);
      mockCredentialStore.getSharePointCredentials.mockResolvedValue(null);

      // Act & Assert
      await expect(provider.getAccessTokenString()).rejects.toThrow('Unable to get valid SharePoint access token');
    });
  });

  describe('clearAuthentication', () => {
    it('should clear stored token', () => {
      // Arrange
      provider['storedToken'] = {
        accessToken: 'token-to-clear',
        expiresAt: new Date(),
        scope: 'https://graph.microsoft.com/.default'
      };

      // Act
      provider.clearAuthentication();

      // Assert
      expect(provider['storedToken']).toBeUndefined();
      expect(provider.isAuthenticated()).toBe(false);
    });
  });

  describe('getTokenExpiration', () => {
    it('should return token expiration date when token exists', () => {
      // Arrange
      const expiryDate = new Date(Date.now() + 3600000);
      provider['storedToken'] = {
        accessToken: 'test-token',
        expiresAt: expiryDate,
        scope: 'https://graph.microsoft.com/.default'
      };

      // Act
      const result = provider.getTokenExpiration();

      // Assert
      expect(result).toBe(expiryDate);
    });

    it('should return undefined when no token exists', () => {
      // Arrange
      provider['storedToken'] = undefined;

      // Act
      const result = provider.getTokenExpiration();

      // Assert
      expect(result).toBeUndefined();
    });
  });

  describe('needsRefresh', () => {
    it('should return true when no token exists', () => {
      // Arrange
      provider['storedToken'] = undefined;

      // Act
      const result = provider.needsRefresh();

      // Assert
      expect(result).toBe(true);
    });

    it('should return true when token expires within buffer time', () => {
      // Arrange
      const nearExpiry = new Date(Date.now() + 240000); // 4 minutes from now
      provider['storedToken'] = {
        accessToken: 'near-expired-token',
        expiresAt: nearExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };

      // Act
      const result = provider.needsRefresh();

      // Assert
      expect(result).toBe(true);
    });

    it('should return false when token has sufficient time remaining', () => {
      // Arrange
      const futureExpiry = new Date(Date.now() + 3600000); // 1 hour from now
      provider['storedToken'] = {
        accessToken: 'valid-token',
        expiresAt: futureExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };

      // Act
      const result = provider.needsRefresh();

      // Assert
      expect(result).toBe(false);
    });
  });

  describe('createAuthenticatedClient', () => {
    it('should create authenticated axios client when authenticated', async () => {
      // Arrange
      const token = 'valid-access-token';
      const futureExpiry = new Date(Date.now() + 3600000);
      provider['storedToken'] = {
        accessToken: token,
        expiresAt: futureExpiry,
        scope: 'https://graph.microsoft.com/.default'
      };
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(true);
      
      const mockAxiosCreate = jest.fn().mockReturnValue('mock-client');
      mockedAxios.create = mockAxiosCreate;

      // Act
      const client = await provider.createAuthenticatedClient();

      // Assert
      expect(client).toBe('mock-client');
      expect(mockAxiosCreate).toHaveBeenCalledWith({
        baseURL: 'https://graph.microsoft.com/v1.0',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
        },
        timeout: 30000,
        validateStatus: expect.any(Function)
      });
    });

    it('should throw error when not authenticated', async () => {
      // Arrange
      provider['storedToken'] = undefined;
      mockCredentialStore.hasSharePointCredentials.mockReturnValue(false);

      // Act & Assert
      await expect(provider.createAuthenticatedClient()).rejects.toThrow('Not authenticated with SharePoint');
    });
  });
});