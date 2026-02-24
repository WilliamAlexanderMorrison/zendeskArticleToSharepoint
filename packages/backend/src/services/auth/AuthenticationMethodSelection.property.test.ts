/**
 * Property-Based Tests for Authentication Method Selection
 * **Feature: zendesk-sharepoint-migration, Property 13: Authentication Method Selection**
 * **Validates: Requirements 6.1, 6.2**
 * 
 * Tests the universal property that for any configured authentication method
 * (API token, OAuth), the system uses the appropriate authentication flow for
 * each service (Zendesk, SharePoint) as specified in the configuration.
 */

import * as fc from 'fast-check';
import { AuthenticationManager } from './AuthenticationManager';
import { ZendeskAuthProvider } from './providers/ZendeskAuthProvider';
import { SharePointAuthProvider } from './providers/SharePointAuthProvider';
import { CredentialStore } from './CredentialStore';
import { ZendeskCredentials, SharePointCredentials, AuthResult } from '../../types';
import { AxiosInstance } from 'axios';

describe('Property 13: Authentication Method Selection', () => {
  let authManager: AuthenticationManager;
  let credentialStore: CredentialStore;
  let mockAxios: jest.Mocked<AxiosInstance>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Create a fresh mock axios instance for each test
    mockAxios = {
      get: jest.fn(),
      post: jest.fn(),
      create: jest.fn().mockReturnThis(),
      isAxiosError: jest.fn().mockReturnValue(true)
    } as any;
    
    // Create a new auth manager with the mock axios for each test
    authManager = new AuthenticationManager(mockAxios);
    credentialStore = new CredentialStore();
  });

  // Generator for valid Zendesk credentials (API token method)
  const zendeskCredentialsArbitrary = fc.record({
    subdomain: fc.stringOf(fc.char().filter(c => /[a-zA-Z0-9-]/.test(c)), { minLength: 3, maxLength: 20 }),
    email: fc.emailAddress(),
    apiToken: fc.stringOf(fc.char().filter(c => /[a-zA-Z0-9]/.test(c)), { minLength: 20, maxLength: 50 })
  });

  // Generator for valid SharePoint credentials (OAuth method)
  const sharepointCredentialsArbitrary = fc.record({
    tenantId: fc.uuid(),
    clientId: fc.uuid(),
    clientSecret: fc.stringOf(fc.char().filter(c => /[a-zA-Z0-9._~-]/.test(c)), { minLength: 10, maxLength: 50 }),
    siteUrl: fc.constant('https://test.sharepoint.com/sites/test'),
    libraryName: fc.stringOf(fc.char().filter(c => /[a-zA-Z0-9 _-]/.test(c)), { minLength: 1, maxLength: 30 })
  });

  /**
   * Property: Zendesk always uses API token authentication (Basic Auth)
   * For any valid Zendesk credentials, the system should use Basic Authentication
   * with the format "email/token:apiToken" encoded in Base64
   */
  it('should always use API token authentication for Zendesk', async () => {
    await fc.assert(
      fc.asyncProperty(
        zendeskCredentialsArbitrary,
        async (credentials: ZendeskCredentials) => {
          // Create a fresh mock and auth manager for this iteration
          const freshMockAxios = {
            get: jest.fn().mockResolvedValue({
              status: 200,
              data: { user: { id: 123, email: credentials.email } }
            }),
            post: jest.fn(),
            create: jest.fn().mockReturnThis(),
            isAxiosError: jest.fn().mockReturnValue(true)
          } as any;
          
          const freshAuthManager = new AuthenticationManager(freshMockAxios);

          // Authenticate with Zendesk
          const result = await freshAuthManager.authenticateZendesk(credentials);

          // Verify authentication was attempted
          expect(freshMockAxios.get).toHaveBeenCalled();

          // Get the call arguments
          const callArgs = freshMockAxios.get.mock.calls[0];
          const url = callArgs[0];
          const config = callArgs[1];

          // Verify the URL is for Zendesk API
          expect(url).toContain(`${credentials.subdomain}.zendesk.com`);
          expect(url).toContain('/api/v2/');

          // Verify Basic Authentication is used
          expect(config?.headers?.Authorization).toMatch(/^Basic /);

          // Verify the auth header contains properly encoded credentials
          const authHeader = config?.headers?.Authorization as string;
          const base64Part = authHeader.replace('Basic ', '');
          const decoded = Buffer.from(base64Part, 'base64').toString('utf-8');

          // Verify format is "email/token:apiToken"
          expect(decoded).toContain('/token:');
          expect(decoded).toContain(credentials.email);
          expect(decoded).toContain(credentials.apiToken);

          // Verify result indicates success
          if (result.success) {
            expect(result.token).toBe(credentials.apiToken);
            expect(result.expiresAt).toBeUndefined(); // API tokens don't expire
          }
        }
      ),
      { 
        numRuns: 100,
        timeout: 5000
      }
    );
  });

  /**
   * Property: SharePoint always uses OAuth 2.0 authentication
   * For any valid SharePoint credentials, the system should use OAuth 2.0
   * client credentials flow with Microsoft identity platform
   */
  it('should always use OAuth 2.0 authentication for SharePoint', async () => {
    await fc.assert(
      fc.asyncProperty(
        sharepointCredentialsArbitrary,
        async (credentials: SharePointCredentials) => {
          // Mock access token
          const mockAccessToken = 'mock_access_token_' + Math.random().toString(36);
          
          // Create a fresh mock and auth manager for this iteration
          const freshMockAxios = {
            get: jest.fn().mockResolvedValue({
              status: 200,
              data: { id: 'site-id-123' }
            }),
            post: jest.fn().mockResolvedValue({
              status: 200,
              data: {
                access_token: mockAccessToken,
                token_type: 'Bearer',
                expires_in: 3600,
                scope: 'https://graph.microsoft.com/.default'
              }
            }),
            create: jest.fn().mockReturnThis(),
            isAxiosError: jest.fn().mockReturnValue(true)
          } as any;
          
          const freshAuthManager = new AuthenticationManager(freshMockAxios);

          // Authenticate with SharePoint
          const result = await freshAuthManager.authenticateSharePoint(credentials);

          // If validation failed (e.g., empty library name), skip OAuth verification
          if (!result.success && result.error?.toLowerCase().includes('required')) {
            // Validation error - this is expected for invalid inputs
            expect(result.success).toBe(false);
            return;
          }

          // Verify OAuth token request was made
          expect(freshMockAxios.post).toHaveBeenCalled();

          // Get the OAuth token request
          const tokenCallArgs = freshMockAxios.post.mock.calls[0];
          const tokenUrl = tokenCallArgs[0];
          const tokenData = tokenCallArgs[1];

          // Verify OAuth endpoint is correct
          expect(tokenUrl).toContain('login.microsoftonline.com');
          expect(tokenUrl).toContain(credentials.tenantId);
          expect(tokenUrl).toContain('/oauth2/v2.0/token');

          // Verify OAuth parameters are correct
          const params = new URLSearchParams(tokenData as string);
          expect(params.get('client_id')).toBe(credentials.clientId);
          expect(params.get('client_secret')).toBe(credentials.clientSecret);
          expect(params.get('grant_type')).toBe('client_credentials');
          expect(params.get('scope')).toBe('https://graph.microsoft.com/.default');

          // Verify Bearer token is used for API calls
          if (freshMockAxios.get.mock.calls.length > 0) {
            const apiCallArgs = freshMockAxios.get.mock.calls[0];
            const apiConfig = apiCallArgs[1];
            
            expect(apiConfig?.headers?.Authorization).toMatch(/^Bearer /);
            expect(apiConfig?.headers?.Authorization).toContain(mockAccessToken);
          }

          // Verify result indicates success with expiration
          if (result.success) {
            expect(result.token).toBe(mockAccessToken);
            expect(result.expiresAt).toBeInstanceOf(Date);
            expect(result.expiresAt!.getTime()).toBeGreaterThan(Date.now());
          }
        }
      ),
      { 
        numRuns: 100,
        timeout: 5000
      }
    );
  });

  /**
   * Property: Authentication method is service-specific and never mixed
   * Zendesk credentials should never trigger OAuth flow, and SharePoint
   * credentials should never trigger Basic Auth flow
   */
  it('should never mix authentication methods between services', async () => {
    await fc.assert(
      fc.asyncProperty(
        zendeskCredentialsArbitrary,
        sharepointCredentialsArbitrary,
        async (zendeskCreds: ZendeskCredentials, sharepointCreds: SharePointCredentials) => {
          // Create a fresh mock and auth manager for this iteration
          const freshMockAxios = {
            get: jest.fn().mockResolvedValue({
              status: 200,
              data: { user: { id: 123 } }
            }),
            post: jest.fn().mockResolvedValue({
              status: 200,
              data: {
                access_token: 'mock_token',
                token_type: 'Bearer',
                expires_in: 3600
              }
            }),
            create: jest.fn().mockReturnThis(),
            isAxiosError: jest.fn().mockReturnValue(true)
          } as any;
          
          const freshAuthManager = new AuthenticationManager(freshMockAxios);

          // Authenticate with both services
          await freshAuthManager.authenticateZendesk(zendeskCreds);
          const spResult = await freshAuthManager.authenticateSharePoint(sharepointCreds);

          // If SharePoint validation failed (e.g., empty library name), skip OAuth verification
          if (!spResult.success && spResult.error?.toLowerCase().includes('required')) {
            // Validation error - OAuth was never attempted, which is correct behavior
            // Just verify Zendesk used the correct method
            const zendeskCalls = freshMockAxios.get.mock.calls.filter((call: any) => 
              call[0].includes('zendesk.com')
            );
            expect(zendeskCalls.length).toBeGreaterThan(0);
            return;
          }

          // Verify Zendesk used GET (for API token validation) not POST (OAuth)
          const zendeskCalls = freshMockAxios.get.mock.calls.filter((call: any) => 
            call[0].includes('zendesk.com')
          );
          expect(zendeskCalls.length).toBeGreaterThan(0);

          // Verify SharePoint used POST (for OAuth token) not just GET
          const oauthCalls = freshMockAxios.post.mock.calls.filter((call: any) =>
            call[0].includes('login.microsoftonline.com')
          );
          expect(oauthCalls.length).toBeGreaterThan(0);

          // Verify no OAuth calls were made to Zendesk
          const zendeskOAuthCalls = freshMockAxios.post.mock.calls.filter((call: any) =>
            call[0].includes('zendesk.com') && call[0].includes('oauth')
          );
          expect(zendeskOAuthCalls.length).toBe(0);

          // Verify no Basic Auth calls were made to Microsoft endpoints
          const msBasicAuthCalls = freshMockAxios.get.mock.calls.filter((call: any) => {
            const url = call[0];
            const config = call[1];
            return url.includes('microsoft') && 
                   config?.headers?.Authorization?.startsWith('Basic');
          });
          expect(msBasicAuthCalls.length).toBe(0);
        }
      ),
      { 
        numRuns: 50,
        timeout: 5000
      }
    );
  });

  /**
   * Property: Authentication headers match the configured method
   * For any service, the authentication headers should always match
   * the expected format for that service's authentication method
   */
  it('should generate correct authentication headers for each service method', async () => {
    await fc.assert(
      fc.asyncProperty(
        zendeskCredentialsArbitrary,
        sharepointCredentialsArbitrary,
        async (zendeskCreds: ZendeskCredentials, sharepointCreds: SharePointCredentials) => {
          // Setup mocks
          mockAxios.get.mockResolvedValue({
            status: 200,
            data: { user: { id: 123 }, id: 'site-123' }
          });
          mockAxios.post.mockResolvedValue({
            status: 200,
            data: {
              access_token: 'test_bearer_token',
              token_type: 'Bearer',
              expires_in: 3600
            }
          });

          // Authenticate both services
          await authManager.authenticateZendesk(zendeskCreds);
          await authManager.authenticateSharePoint(sharepointCreds);

          // Get auth headers for Zendesk
          const zendeskHeaders = await authManager.getAuthHeaders('zendesk');
          
          // Verify Zendesk uses Basic Auth
          expect(zendeskHeaders.Authorization).toMatch(/^Basic /);
          expect(zendeskHeaders['Content-Type']).toBe('application/json');
          
          // Decode and verify Basic Auth format
          const zendeskAuth = zendeskHeaders.Authorization.replace('Basic ', '');
          const zendeskDecoded = Buffer.from(zendeskAuth, 'base64').toString('utf-8');
          expect(zendeskDecoded).toMatch(/^.+\/token:.+$/);

          // Get auth headers for SharePoint
          const sharepointHeaders = await authManager.getAuthHeaders('sharepoint');
          
          // Verify SharePoint uses Bearer token
          expect(sharepointHeaders.Authorization).toMatch(/^Bearer /);
          expect(sharepointHeaders['Content-Type']).toBe('application/json');
          
          // Verify Bearer token format
          const bearerToken = sharepointHeaders.Authorization.replace('Bearer ', '');
          expect(bearerToken).toBeTruthy();
          expect(bearerToken).not.toContain('Basic');
        }
      ),
      { 
        numRuns: 50,
        timeout: 5000
      }
    );
  });

  /**
   * Property: Token refresh behavior matches authentication method
   * Zendesk API tokens don't expire (returns same token), while SharePoint
   * OAuth tokens expire and require refresh (returns new token)
   */
  it('should handle token refresh according to authentication method', async () => {
    await fc.assert(
      fc.asyncProperty(
        zendeskCredentialsArbitrary,
        sharepointCredentialsArbitrary,
        async (zendeskCreds: ZendeskCredentials, sharepointCreds: SharePointCredentials) => {
          // Setup mocks
          mockAxios.get.mockResolvedValue({
            status: 200,
            data: { user: { id: 123 }, id: 'site-123' }
          });
          
          let tokenCounter = 0;
          mockAxios.post.mockImplementation(async () => ({
            status: 200,
            data: {
              access_token: `token_${++tokenCounter}`,
              token_type: 'Bearer',
              expires_in: 3600
            }
          }));

          // Authenticate both services
          await authManager.authenticateZendesk(zendeskCreds);
          const spResult1 = await authManager.authenticateSharePoint(sharepointCreds);

          // Refresh Zendesk token - should return same token
          const zendeskToken1 = await authManager.refreshToken('zendesk');
          const zendeskToken2 = await authManager.refreshToken('zendesk');
          
          // Zendesk API tokens don't expire, should return same token
          expect(zendeskToken1).toBe(zendeskCreds.apiToken);
          expect(zendeskToken2).toBe(zendeskCreds.apiToken);
          expect(zendeskToken1).toBe(zendeskToken2);

          // Refresh SharePoint token - should get new token via OAuth
          const sharepointToken1 = await authManager.refreshToken('sharepoint');
          const sharepointToken2 = await authManager.refreshToken('sharepoint');
          
          // SharePoint tokens are refreshed via OAuth, may get new tokens
          expect(sharepointToken1).toBeTruthy();
          expect(sharepointToken2).toBeTruthy();
          
          // Verify OAuth was called for SharePoint refresh
          const oauthRefreshCalls = mockAxios.post.mock.calls.filter(call =>
            call[0].includes('login.microsoftonline.com')
          );
          expect(oauthRefreshCalls.length).toBeGreaterThan(1); // Initial + refreshes
        }
      ),
      { 
        numRuns: 30,
        timeout: 5000
      }
    );
  });

  /**
   * Property: Authentication method selection is consistent across operations
   * For any sequence of operations on a service, the authentication method
   * should remain consistent with the service's configured method
   */
  it('should maintain consistent authentication method across all operations', async () => {
    await fc.assert(
      fc.asyncProperty(
        zendeskCredentialsArbitrary,
        fc.array(fc.constantFrom('getHeaders', 'refresh', 'checkAuth'), { minLength: 3, maxLength: 10 }),
        async (credentials: ZendeskCredentials, operations: string[]) => {
          // Setup mock
          mockAxios.get.mockResolvedValue({
            status: 200,
            data: { user: { id: 123 } }
          });

          // Authenticate
          await authManager.authenticateZendesk(credentials);

          // Track all authorization headers used
          const authMethods: string[] = [];

          // Perform sequence of operations
          for (const op of operations) {
            try {
              switch (op) {
                case 'getHeaders':
                  const headers = await authManager.getAuthHeaders('zendesk');
                  authMethods.push(headers.Authorization.split(' ')[0]);
                  break;
                case 'refresh':
                  await authManager.refreshToken('zendesk');
                  break;
                case 'checkAuth':
                  authManager.isAuthenticated('zendesk');
                  break;
              }
            } catch (error) {
              // Some operations may fail, but auth method should stay consistent
            }
          }

          // Verify all auth methods are consistent (all should be "Basic")
          const uniqueMethods = new Set(authMethods);
          expect(uniqueMethods.size).toBeLessThanOrEqual(1);
          if (authMethods.length > 0) {
            expect(authMethods[0]).toBe('Basic');
          }
        }
      ),
      { 
        numRuns: 50,
        timeout: 5000
      }
    );
  });

  /**
   * Property: Invalid credentials fail with method-appropriate errors
   * Authentication failures should provide error messages that reflect
   * the authentication method being used
   */
  it('should provide method-appropriate error messages on authentication failure', async () => {
    await fc.assert(
      fc.asyncProperty(
        zendeskCredentialsArbitrary,
        sharepointCredentialsArbitrary,
        async (zendeskCreds: ZendeskCredentials, sharepointCreds: SharePointCredentials) => {
          // Mock authentication failures
          mockAxios.get.mockRejectedValue({
            isAxiosError: true,
            response: { status: 401 },
            message: 'Unauthorized'
          });
          
          mockAxios.post.mockRejectedValue({
            isAxiosError: true,
            response: { 
              status: 400,
              data: { error: 'invalid_client' }
            },
            message: 'Bad Request'
          });

          // Test Zendesk authentication failure
          const zendeskResult = await authManager.authenticateZendesk(zendeskCreds);
          
          expect(zendeskResult.success).toBe(false);
          expect(zendeskResult.error).toBeTruthy();
          // Error should reference API token or credentials, not OAuth
          expect(zendeskResult.error?.toLowerCase()).toMatch(/token|credential|api/);
          expect(zendeskResult.error?.toLowerCase()).not.toMatch(/oauth|bearer/);

          // Test SharePoint authentication failure
          const sharepointResult = await authManager.authenticateSharePoint(sharepointCreds);
          
          expect(sharepointResult.success).toBe(false);
          expect(sharepointResult.error).toBeTruthy();
          
          // Error should reference OAuth/client credentials OR be a validation error
          // Validation errors (like missing library name) are also valid failures
          const errorLower = sharepointResult.error?.toLowerCase() || '';
          const isAuthError = /client|oauth|credential/.test(errorLower);
          const isValidationError = /required|invalid|missing|empty/.test(errorLower);
          
          expect(isAuthError || isValidationError).toBe(true);
        }
      ),
      { 
        numRuns: 50,
        timeout: 5000
      }
    );
  });
});
