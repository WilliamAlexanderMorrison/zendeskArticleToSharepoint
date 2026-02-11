/**
 * Unit tests for AuthenticationManager
 * Tests authentication flows, credential validation, and error handling
 */

import { AuthenticationManager } from './AuthenticationManager';
import { ZendeskCredentials, SharePointCredentials, AuthenticationError } from '../../types';
import { ZendeskAuthProvider } from './providers/ZendeskAuthProvider';
import { SharePointAuthProvider } from './providers/SharePointAuthProvider';
import { CredentialStore } from './CredentialStore';

// Mock the providers and credential store
jest.mock('./providers/ZendeskAuthProvider');
jest.mock('./providers/SharePointAuthProvider');
jest.mock('./CredentialStore');

const MockedZendeskAuthProvider = ZendeskAuthProvider as jest.MockedClass<typeof ZendeskAuthProvider>;
const MockedSharePointAuthProvider = SharePointAuthProvider as jest.MockedClass<typeof SharePointAuthProvider>;
const MockedCredentialStore = CredentialStore as jest.MockedClass<typeof CredentialStore>;

describe('AuthenticationManager', () => {
  let authManager: AuthenticationManager;
  let mockZendeskProvider: jest.Mocked<ZendeskAuthProvider>;
  let mockSharePointProvider: jest.Mocked<SharePointAuthProvider>;
  let mockCredentialStore: jest.Mocked<CredentialStore>;

  const validZendeskCredentials: ZendeskCredentials = {
    subdomain: 'test-company',
    email: 'test@example.com',
    apiToken: 'abcdef1234567890abcdef1234567890abcdef12'
  };

  const validSharePointCredentials: SharePointCredentials = {
    tenantId: '12345678-1234-1234-1234-123456789012',
    clientId: '87654321-4321-4321-4321-210987654321',
    clientSecret: 'test-client-secret',
    siteUrl: 'https://test-tenant.sharepoint.com/sites/test-site',
    libraryName: 'Documents'
  };

  beforeEach(() => {
    // Clear all mocks
    jest.clearAllMocks();

    // Create mock instances
    mockCredentialStore = new MockedCredentialStore() as jest.Mocked<CredentialStore>;
    mockZendeskProvider = new MockedZendeskAuthProvider(mockCredentialStore) as jest.Mocked<ZendeskAuthProvider>;
    mockSharePointProvider = new MockedSharePointAuthProvider(mockCredentialStore) as jest.Mocked<SharePointAuthProvider>;

    // Mock the constructor calls
    MockedCredentialStore.mockImplementation(() => mockCredentialStore);
    MockedZendeskAuthProvider.mockImplementation(() => mockZendeskProvider);
    MockedSharePointAuthProvider.mockImplementation(() => mockSharePointProvider);

    authManager = new AuthenticationManager();
  });

  describe('authenticateZendesk', () => {
    it('should successfully authenticate with valid credentials', async () => {
      // Arrange
      mockZendeskProvider.authenticate.mockResolvedValue({
        success: true,
        token: validZendeskCredentials.apiToken
      });

      // Act
      const result = await authManager.authenticateZendesk(validZendeskCredentials);

      // Assert
      expect(result.success).toBe(true);
      expect(result.token).toBe(validZendeskCredentials.apiToken);
      expect(mockCredentialStore.storeZendeskCredentials).toHaveBeenCalledWith(validZendeskCredentials);
      expect(mockZendeskProvider.authenticate).toHaveBeenCalledWith(validZendeskCredentials);
    });

    it('should fail authentication with invalid credentials', async () => {
      // Arrange
      const invalidCredentials = { ...validZendeskCredentials, apiToken: 'invalid' };
      mockZendeskProvider.authenticate.mockResolvedValue({
        success: false,
        error: 'Invalid API token'
      });

      // Act
      const result = await authManager.authenticateZendesk(invalidCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid API token');
    });

    it('should validate credentials format before authentication', async () => {
      // Arrange
      const invalidCredentials = {
        subdomain: '',
        email: 'invalid-email',
        apiToken: validZendeskCredentials.apiToken
      };

      // Act
      const result = await authManager.authenticateZendesk(invalidCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('subdomain is required');
      expect(mockZendeskProvider.authenticate).not.toHaveBeenCalled();
    });

    it('should validate email format', async () => {
      // Arrange
      const invalidCredentials = {
        ...validZendeskCredentials,
        email: 'invalid-email'
      };

      // Act
      const result = await authManager.authenticateZendesk(invalidCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Valid Zendesk email is required');
    });

    it('should validate subdomain format', async () => {
      // Arrange
      const invalidCredentials = {
        ...validZendeskCredentials,
        subdomain: 'invalid_subdomain!'
      };

      // Act
      const result = await authManager.authenticateZendesk(invalidCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('alphanumeric characters and hyphens');
    });

    it('should handle network connection errors to Zendesk', async () => {
      // Arrange
      mockZendeskProvider.authenticate.mockResolvedValue({
        success: false,
        error: 'Cannot connect to Zendesk subdomain \'test-company\'. Please verify the subdomain is correct.'
      });

      // Act
      const result = await authManager.authenticateZendesk(validZendeskCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Cannot connect to Zendesk subdomain');
    });

    it('should handle Zendesk API timeout', async () => {
      // Arrange
      mockZendeskProvider.authenticate.mockResolvedValue({
        success: false,
        error: 'Connection to Zendesk timed out. Please try again.'
      });

      // Act
      const result = await authManager.authenticateZendesk(validZendeskCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Connection to Zendesk timed out');
    });

    it('should handle Zendesk access denied (403)', async () => {
      // Arrange
      mockZendeskProvider.authenticate.mockResolvedValue({
        success: false,
        error: 'Access denied. Please ensure your API token has the necessary permissions.'
      });

      // Act
      const result = await authManager.authenticateZendesk(validZendeskCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Access denied');
    });

    it('should validate API token is not empty', async () => {
      // Arrange
      const invalidCredentials = {
        ...validZendeskCredentials,
        apiToken: '   ' // whitespace only
      };

      // Act
      const result = await authManager.authenticateZendesk(invalidCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Zendesk API token is required');
      expect(mockZendeskProvider.authenticate).not.toHaveBeenCalled();
    });

    it('should handle unexpected authentication errors gracefully', async () => {
      // Arrange
      mockZendeskProvider.authenticate.mockRejectedValue(new Error('Unexpected network error'));

      // Act
      const result = await authManager.authenticateZendesk(validZendeskCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Zendesk authentication failed');
      expect(result.error).toContain('Unexpected network error');
    });
  });

  describe('authenticateSharePoint', () => {
    it('should successfully authenticate with valid credentials', async () => {
      // Arrange
      const mockToken = 'mock-access-token';
      const mockExpiresAt = new Date(Date.now() + 3600000);
      mockSharePointProvider.authenticate.mockResolvedValue({
        success: true,
        token: mockToken,
        expiresAt: mockExpiresAt
      });

      // Act
      const result = await authManager.authenticateSharePoint(validSharePointCredentials);

      // Assert
      expect(result.success).toBe(true);
      expect(result.token).toBe(mockToken);
      expect(result.expiresAt).toBe(mockExpiresAt);
      expect(mockCredentialStore.storeSharePointCredentials).toHaveBeenCalledWith(validSharePointCredentials);
      expect(mockSharePointProvider.authenticate).toHaveBeenCalledWith(validSharePointCredentials);
    });

    it('should fail authentication with invalid credentials', async () => {
      // Arrange
      mockSharePointProvider.authenticate.mockResolvedValue({
        success: false,
        error: 'Invalid client credentials'
      });

      // Act
      const result = await authManager.authenticateSharePoint(validSharePointCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid client credentials');
    });

    it('should validate SharePoint credentials format', async () => {
      // Arrange
      const invalidCredentials = {
        ...validSharePointCredentials,
        tenantId: 'invalid-guid'
      };

      // Act
      const result = await authManager.authenticateSharePoint(invalidCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('valid GUID');
      expect(mockSharePointProvider.authenticate).not.toHaveBeenCalled();
    });

    it('should validate site URL format', async () => {
      // Arrange
      const invalidCredentials = {
        ...validSharePointCredentials,
        siteUrl: 'http://insecure-site.com'
      };

      // Act
      const result = await authManager.authenticateSharePoint(invalidCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('must use HTTPS');
    });

    it('should handle network timeout during SharePoint authentication', async () => {
      // Arrange
      mockSharePointProvider.authenticate.mockResolvedValue({
        success: false,
        error: 'Connection to Microsoft OAuth endpoint timed out. Please try again.'
      });

      // Act
      const result = await authManager.authenticateSharePoint(validSharePointCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Connection to Microsoft OAuth endpoint timed out');
    });

    it('should handle OAuth errors with detailed messages', async () => {
      // Arrange
      mockSharePointProvider.authenticate.mockResolvedValue({
        success: false,
        error: 'OAuth error: The provided authorization grant is invalid, expired, revoked, does not match the redirection URI used in the authorization request, or was issued to another client.'
      });

      // Act
      const result = await authManager.authenticateSharePoint(validSharePointCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('OAuth error');
    });

    it('should handle SharePoint site access denied', async () => {
      // Arrange
      mockSharePointProvider.authenticate.mockResolvedValue({
        success: false,
        error: 'Access denied. Please ensure your application has the necessary SharePoint permissions.'
      });

      // Act
      const result = await authManager.authenticateSharePoint(validSharePointCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Access denied');
    });

    it('should handle SharePoint site not found', async () => {
      // Arrange
      mockSharePointProvider.authenticate.mockResolvedValue({
        success: false,
        error: 'SharePoint site not found. Please verify the site URL is correct.'
      });

      // Act
      const result = await authManager.authenticateSharePoint(validSharePointCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('SharePoint site not found');
    });

    it('should validate all required SharePoint credential fields', async () => {
      // Arrange
      const incompleteCredentials = {
        tenantId: validSharePointCredentials.tenantId,
        clientId: '',
        clientSecret: validSharePointCredentials.clientSecret,
        siteUrl: validSharePointCredentials.siteUrl,
        libraryName: validSharePointCredentials.libraryName
      };

      // Act
      const result = await authManager.authenticateSharePoint(incompleteCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('SharePoint client ID is required');
      expect(mockSharePointProvider.authenticate).not.toHaveBeenCalled();
    });

    it('should validate client secret is not empty', async () => {
      // Arrange
      const invalidCredentials = {
        ...validSharePointCredentials,
        clientSecret: '   ' // whitespace only
      };

      // Act
      const result = await authManager.authenticateSharePoint(invalidCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('SharePoint client secret is required');
    });

    it('should validate library name is provided', async () => {
      // Arrange
      const invalidCredentials = {
        ...validSharePointCredentials,
        libraryName: ''
      };

      // Act
      const result = await authManager.authenticateSharePoint(invalidCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('SharePoint library name is required');
    });
  });

  describe('refreshToken', () => {
    it('should return existing token for Zendesk (tokens do not expire)', async () => {
      // Arrange
      mockCredentialStore.getZendeskCredentials.mockResolvedValue(validZendeskCredentials);

      // Act
      const token = await authManager.refreshToken('zendesk');

      // Assert
      expect(token).toBe(validZendeskCredentials.apiToken);
      expect(mockCredentialStore.getZendeskCredentials).toHaveBeenCalled();
    });

    it('should refresh SharePoint token', async () => {
      // Arrange
      const newToken = 'new-access-token';
      mockSharePointProvider.refreshToken.mockResolvedValue({
        success: true,
        token: newToken
      });

      // Act
      const token = await authManager.refreshToken('sharepoint');

      // Assert
      expect(token).toBe(newToken);
      expect(mockSharePointProvider.refreshToken).toHaveBeenCalled();
    });

    it('should throw error when no Zendesk credentials found', async () => {
      // Arrange
      mockCredentialStore.getZendeskCredentials.mockResolvedValue(null);

      // Act & Assert
      await expect(authManager.refreshToken('zendesk')).rejects.toThrow(AuthenticationError);
    });

    it('should throw error when SharePoint token refresh fails', async () => {
      // Arrange
      mockSharePointProvider.refreshToken.mockResolvedValue({
        success: false,
        error: 'Token refresh failed'
      });

      // Act & Assert
      await expect(authManager.refreshToken('sharepoint')).rejects.toThrow(AuthenticationError);
    });
  });

  describe('isAuthenticated', () => {
    it('should return true when Zendesk is authenticated', () => {
      // Arrange
      mockZendeskProvider.isAuthenticated.mockReturnValue(true);

      // Act
      const result = authManager.isAuthenticated('zendesk');

      // Assert
      expect(result).toBe(true);
      expect(mockZendeskProvider.isAuthenticated).toHaveBeenCalled();
    });

    it('should return true when SharePoint is authenticated', () => {
      // Arrange
      mockSharePointProvider.isAuthenticated.mockReturnValue(true);

      // Act
      const result = authManager.isAuthenticated('sharepoint');

      // Assert
      expect(result).toBe(true);
      expect(mockSharePointProvider.isAuthenticated).toHaveBeenCalled();
    });

    it('should return false when service is not authenticated', () => {
      // Arrange
      mockZendeskProvider.isAuthenticated.mockReturnValue(false);

      // Act
      const result = authManager.isAuthenticated('zendesk');

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when error occurs checking authentication', () => {
      // Arrange
      mockZendeskProvider.isAuthenticated.mockImplementation(() => {
        throw new Error('Test error');
      });

      // Act
      const result = authManager.isAuthenticated('zendesk');

      // Assert
      expect(result).toBe(false);
    });
  });

  describe('getAuthHeaders', () => {
    it('should return auth headers for authenticated Zendesk service', async () => {
      // Arrange
      const mockHeaders = { 'Authorization': 'Basic dGVzdA==' };
      mockZendeskProvider.isAuthenticated.mockReturnValue(true);
      mockZendeskProvider.getAuthHeaders.mockResolvedValue(mockHeaders);

      // Act
      const headers = await authManager.getAuthHeaders('zendesk');

      // Assert
      expect(headers).toEqual(mockHeaders);
      expect(mockZendeskProvider.getAuthHeaders).toHaveBeenCalled();
    });

    it('should return auth headers for authenticated SharePoint service', async () => {
      // Arrange
      const mockHeaders = { 'Authorization': 'Bearer token123' };
      mockSharePointProvider.isAuthenticated.mockReturnValue(true);
      mockSharePointProvider.getAuthHeaders.mockResolvedValue(mockHeaders);

      // Act
      const headers = await authManager.getAuthHeaders('sharepoint');

      // Assert
      expect(headers).toEqual(mockHeaders);
      expect(mockSharePointProvider.getAuthHeaders).toHaveBeenCalled();
    });

    it('should throw error when service is not authenticated', async () => {
      // Arrange
      mockZendeskProvider.isAuthenticated.mockReturnValue(false);

      // Act & Assert
      await expect(authManager.getAuthHeaders('zendesk')).rejects.toThrow(AuthenticationError);
    });
  });

  describe('clearCredentials', () => {
    it('should clear Zendesk credentials', async () => {
      // Act
      await authManager.clearCredentials('zendesk');

      // Assert
      expect(mockCredentialStore.clearZendeskCredentials).toHaveBeenCalled();
      expect(mockZendeskProvider.clearAuthentication).toHaveBeenCalled();
    });

    it('should clear SharePoint credentials', async () => {
      // Act
      await authManager.clearCredentials('sharepoint');

      // Assert
      expect(mockCredentialStore.clearSharePointCredentials).toHaveBeenCalled();
      expect(mockSharePointProvider.clearAuthentication).toHaveBeenCalled();
    });

    it('should handle errors when clearing credentials', async () => {
      // Arrange
      mockCredentialStore.clearZendeskCredentials.mockRejectedValue(new Error('Clear failed'));

      // Act & Assert
      await expect(authManager.clearCredentials('zendesk')).rejects.toThrow(AuthenticationError);
    });
  });
});