/**
 * Unit tests for ZendeskAuthProvider
 * Tests Zendesk API authentication, token validation, and error handling
 */

import axios from 'axios';
import { ZendeskAuthProvider } from './ZendeskAuthProvider';
import { CredentialStore } from '../CredentialStore';
import { ZendeskCredentials } from '../../../types';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock CredentialStore
jest.mock('../CredentialStore');
const MockedCredentialStore = CredentialStore as jest.MockedClass<typeof CredentialStore>;

describe('ZendeskAuthProvider', () => {
  let provider: ZendeskAuthProvider;
  let mockCredentialStore: jest.Mocked<CredentialStore>;

  const validCredentials: ZendeskCredentials = {
    subdomain: 'test-company',
    email: 'test@example.com',
    apiToken: 'abcdef1234567890abcdef1234567890abcdef12'
  };

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockCredentialStore = new MockedCredentialStore() as jest.Mocked<CredentialStore>;
    provider = new ZendeskAuthProvider(mockCredentialStore);
  });

  describe('authenticate', () => {
    it('should successfully authenticate with valid credentials', async () => {
      // Arrange
      const mockResponse = {
        status: 200,
        data: {
          user: {
            id: 123,
            email: 'test@example.com',
            name: 'Test User'
          }
        }
      };
      mockedAxios.get.mockResolvedValue(mockResponse);
      mockCredentialStore.hasZendeskCredentials.mockReturnValue(true);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(true);
      expect(result.token).toBe(validCredentials.apiToken);
      expect(result.expiresAt).toBeUndefined(); // Zendesk tokens don't expire
      expect(provider.isAuthenticated()).toBe(true);
      
      // Verify API call was made correctly
      expect(mockedAxios.get).toHaveBeenCalledWith(
        `https://${validCredentials.subdomain}.zendesk.com/api/v2/users/me.json`,
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': expect.stringContaining('Basic'),
            'Content-Type': 'application/json',
            'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
          }),
          timeout: 10000
        })
      );
    });

    it('should fail authentication with 401 unauthorized', async () => {
      // Arrange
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
      expect(result.error).toContain('Invalid Zendesk credentials');
      expect(provider.isAuthenticated()).toBe(false);
    });

    it('should fail authentication with 403 forbidden', async () => {
      // Arrange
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
      expect(result.error).toContain('Access denied');
      expect(provider.isAuthenticated()).toBe(false);
    });

    it('should handle connection errors (ENOTFOUND)', async () => {
      // Arrange
      const axiosError = {
        isAxiosError: true,
        code: 'ENOTFOUND',
        message: 'getaddrinfo ENOTFOUND'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Cannot connect to Zendesk subdomain');
      expect(result.error).toContain(validCredentials.subdomain);
    });

    it('should handle timeout errors', async () => {
      // Arrange
      const axiosError = {
        isAxiosError: true,
        code: 'ETIMEDOUT',
        message: 'timeout of 10000ms exceeded'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Connection to Zendesk timed out');
    });

    it('should handle invalid API response', async () => {
      // Arrange
      const mockResponse = {
        status: 200,
        data: {} // Missing user data
      };
      mockedAxios.get.mockResolvedValue(mockResponse);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid response from Zendesk API');
    });

    it('should handle non-axios errors', async () => {
      // Arrange
      const genericError = new Error('Generic error');
      mockedAxios.isAxiosError.mockReturnValue(false);
      mockedAxios.get.mockRejectedValue(genericError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Authentication test failed');
    });

    it('should handle connection refused errors (ECONNREFUSED)', async () => {
      // Arrange
      const axiosError = {
        isAxiosError: true,
        code: 'ECONNREFUSED',
        message: 'connect ECONNREFUSED'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Cannot connect to Zendesk subdomain');
      expect(result.error).toContain(validCredentials.subdomain);
    });

    it('should handle other HTTP error codes', async () => {
      // Arrange
      const axiosError = {
        isAxiosError: true,
        response: { status: 500 },
        message: 'Request failed with status code 500'
      };
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValue(axiosError);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Zendesk API error');
    });

    it('should handle malformed response with 200 status', async () => {
      // Arrange
      const mockResponse = {
        status: 200,
        data: {
          // Missing user object
          something_else: 'value'
        }
      };
      mockedAxios.get.mockResolvedValue(mockResponse);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid response from Zendesk API');
    });

    it('should handle non-200 status codes', async () => {
      // Arrange
      const mockResponse = {
        status: 202, // Accepted but not OK
        data: {
          user: {
            id: 123,
            email: 'test@example.com'
          }
        }
      };
      mockedAxios.get.mockResolvedValue(mockResponse);

      // Act
      const result = await provider.authenticate(validCredentials);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid response from Zendesk API');
    });
  });

  describe('isAuthenticated', () => {
    it('should return true when authenticated and credentials exist', () => {
      // Arrange
      provider['isAuthenticatedFlag'] = true;
      mockCredentialStore.hasZendeskCredentials.mockReturnValue(true);

      // Act
      const result = provider.isAuthenticated();

      // Assert
      expect(result).toBe(true);
    });

    it('should return false when not authenticated', () => {
      // Arrange
      provider['isAuthenticatedFlag'] = false;
      mockCredentialStore.hasZendeskCredentials.mockReturnValue(true);

      // Act
      const result = provider.isAuthenticated();

      // Assert
      expect(result).toBe(false);
    });

    it('should return false when no credentials exist', () => {
      // Arrange
      provider['isAuthenticatedFlag'] = true;
      mockCredentialStore.hasZendeskCredentials.mockReturnValue(false);

      // Act
      const result = provider.isAuthenticated();

      // Assert
      expect(result).toBe(false);
    });
  });

  describe('getAuthHeaders', () => {
    it('should return correct authentication headers', async () => {
      // Arrange
      mockCredentialStore.getZendeskCredentials.mockResolvedValue(validCredentials);

      // Act
      const headers = await provider.getAuthHeaders();

      // Assert
      expect(headers).toHaveProperty('Authorization');
      expect(headers.Authorization).toContain('Basic');
      expect(headers['Content-Type']).toBe('application/json');
      expect(headers['User-Agent']).toBe('Zendesk-SharePoint-Migration/1.0');
      
      // Verify the Basic auth is correctly encoded
      const expectedAuth = Buffer.from(`${validCredentials.email}/token:${validCredentials.apiToken}`).toString('base64');
      expect(headers.Authorization).toBe(`Basic ${expectedAuth}`);
    });

    it('should throw error when no credentials available', async () => {
      // Arrange
      mockCredentialStore.getZendeskCredentials.mockResolvedValue(null);

      // Act & Assert
      await expect(provider.getAuthHeaders()).rejects.toThrow('No Zendesk credentials available');
    });
  });

  describe('getBaseUrl', () => {
    it('should return correct base URL', async () => {
      // Arrange
      mockCredentialStore.getZendeskCredentials.mockResolvedValue(validCredentials);

      // Act
      const baseUrl = await provider.getBaseUrl();

      // Assert
      expect(baseUrl).toBe(`https://${validCredentials.subdomain}.zendesk.com`);
    });

    it('should throw error when no credentials available', async () => {
      // Arrange
      mockCredentialStore.getZendeskCredentials.mockResolvedValue(null);

      // Act & Assert
      await expect(provider.getBaseUrl()).rejects.toThrow('No Zendesk credentials available');
    });
  });

  describe('clearAuthentication', () => {
    it('should clear authentication state', () => {
      // Arrange
      provider['isAuthenticatedFlag'] = true;
      provider['lastAuthTime'] = new Date();

      // Act
      provider.clearAuthentication();

      // Assert
      expect(provider.isAuthenticated()).toBe(false);
      expect(provider.getLastAuthTime()).toBeUndefined();
    });
  });

  describe('validateApiToken', () => {
    it('should validate correct API token format', () => {
      // Act & Assert
      expect(ZendeskAuthProvider.validateApiToken('abcdef1234567890abcdef1234567890abcdef12')).toBe(true);
      expect(ZendeskAuthProvider.validateApiToken('1234567890abcdef1234567890')).toBe(true);
    });

    it('should reject invalid API token formats', () => {
      // Act & Assert
      expect(ZendeskAuthProvider.validateApiToken('short')).toBe(false);
      expect(ZendeskAuthProvider.validateApiToken('invalid-chars!')).toBe(false);
      expect(ZendeskAuthProvider.validateApiToken('')).toBe(false);
      expect(ZendeskAuthProvider.validateApiToken('spaces in token')).toBe(false);
    });
  });

  describe('createAuthenticatedClient', () => {
    it('should create authenticated axios client when authenticated', async () => {
      // Arrange
      provider['isAuthenticatedFlag'] = true;
      mockCredentialStore.hasZendeskCredentials.mockReturnValue(true);
      mockCredentialStore.getZendeskCredentials.mockResolvedValue(validCredentials);
      
      const mockAxiosCreate = jest.fn().mockReturnValue('mock-client');
      mockedAxios.create = mockAxiosCreate;

      // Act
      const client = await provider.createAuthenticatedClient();

      // Assert
      expect(client).toBe('mock-client');
      expect(mockAxiosCreate).toHaveBeenCalledWith({
        baseURL: `https://${validCredentials.subdomain}.zendesk.com`,
        headers: expect.objectContaining({
          'Authorization': expect.stringContaining('Basic'),
          'Content-Type': 'application/json',
          'User-Agent': 'Zendesk-SharePoint-Migration/1.0'
        }),
        timeout: 30000,
        validateStatus: expect.any(Function)
      });
    });

    it('should throw error when not authenticated', async () => {
      // Arrange
      provider['isAuthenticatedFlag'] = false;

      // Act & Assert
      await expect(provider.createAuthenticatedClient()).rejects.toThrow('Not authenticated with Zendesk');
    });
  });
});