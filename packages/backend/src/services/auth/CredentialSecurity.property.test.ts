/**
 * Property-Based Tests for Credential Security
 * **Feature: zendesk-sharepoint-migration, Property 15: Credential Security**
 * **Validates: Requirements 6.5**
 * 
 * Tests the universal property that API credentials and authentication tokens
 * never appear in log files, error messages, or user interface elements.
 */

import * as fc from 'fast-check';
import { AuthenticationManager } from './AuthenticationManager';
import { CredentialStore } from './CredentialStore';
import { ZendeskAuthProvider } from './providers/ZendeskAuthProvider';
import { SharePointAuthProvider } from './providers/SharePointAuthProvider';
import { ZendeskCredentials, SharePointCredentials, AuthenticationError } from '../../types';

// Mock external dependencies
jest.mock('axios');
jest.mock('../../config', () => ({
  appConfig: {
    zendesk: {
      subdomain: 'test-subdomain',
      email: 'test@example.com',
      apiToken: 'test-api-token'
    },
    sharepoint: {
      tenantId: 'test-tenant-id',
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      siteUrl: 'https://test.sharepoint.com/sites/test',
      libraryName: 'Documents'
    }
  }
}));

describe('Property 15: Credential Security', () => {
  let authManager: AuthenticationManager;
  let credentialStore: CredentialStore;
  let originalConsole: typeof console;
  let logCapture: string[];

  beforeEach(() => {
    // Capture console output to verify no credentials are logged
    logCapture = [];
    originalConsole = global.console;
    global.console = {
      ...originalConsole,
      log: jest.fn((...args) => {
        logCapture.push(args.join(' '));
        originalConsole.log(...args);
      }),
      error: jest.fn((...args) => {
        logCapture.push(args.join(' '));
        originalConsole.error(...args);
      }),
      warn: jest.fn((...args) => {
        logCapture.push(args.join(' '));
        originalConsole.warn(...args);
      }),
      info: jest.fn((...args) => {
        logCapture.push(args.join(' '));
        originalConsole.info(...args);
      }),
      debug: jest.fn((...args) => {
        logCapture.push(args.join(' '));
        originalConsole.debug(...args);
      })
    };

    authManager = new AuthenticationManager();
    credentialStore = new CredentialStore();
  });

  afterEach(() => {
    global.console = originalConsole;
  });

  // Generator for Zendesk credentials with sensitive data
  const zendeskCredentialsArbitrary = fc.record({
    subdomain: fc.stringOf(fc.char().filter(c => /[a-zA-Z0-9-]/.test(c)), { minLength: 3, maxLength: 20 }),
    email: fc.emailAddress(),
    apiToken: fc.stringOf(fc.char().filter(c => /[a-fA-F0-9]/.test(c)), { minLength: 20, maxLength: 50 })
  });

  // Generator for SharePoint credentials with sensitive data
  const sharepointCredentialsArbitrary = fc.record({
    tenantId: fc.uuid(),
    clientId: fc.uuid(),
    clientSecret: fc.stringOf(fc.char().filter(c => /[a-zA-Z0-9._~-]/.test(c)), { minLength: 10, maxLength: 50 }),
    siteUrl: fc.webUrl({ validSchemes: ['https'] }),
    libraryName: fc.stringOf(fc.char().filter(c => /[a-zA-Z0-9 _-]/.test(c)), { minLength: 1, maxLength: 30 })
  });

  // Generator for error messages that might contain sensitive data
  const errorMessageArbitrary = fc.oneof(
    fc.constant('Authentication failed'),
    fc.constant('Invalid credentials'),
    fc.constant('Connection timeout'),
    fc.constant('Network error'),
    fc.constant('API rate limit exceeded'),
    fc.constant('Token expired'),
    fc.constant('Access denied')
  );

  /**
   * Property: Zendesk credentials never appear in logs or error messages
   */
  it('should never expose Zendesk credentials in logs or error messages', async () => {
    await fc.assert(
      fc.asyncProperty(
        zendeskCredentialsArbitrary,
        errorMessageArbitrary,
        async (credentials: ZendeskCredentials, errorMsg: string) => {
          // Clear previous log capture
          logCapture = [];

          try {
            // Test various operations that might log credentials
            await authManager.authenticateZendesk(credentials);
            await authManager.getAuthHeaders('zendesk').catch(() => {});
            await authManager.refreshToken('zendesk').catch(() => {});
            await authManager.clearCredentials('zendesk');

            // Test credential store operations
            await credentialStore.storeZendeskCredentials(credentials);
            await credentialStore.getZendeskCredentials();
            await credentialStore.clearZendeskCredentials();

            // Test error scenarios
            const authError = new AuthenticationError(errorMsg, 'zendesk', credentials);
            console.error('Test error:', authError.message);

          } catch (error) {
            // Errors are expected in some cases, we just want to ensure no credentials leak
          }

          // Verify no sensitive data appears in logs
          const allLogs = logCapture.join(' ');
          
          // Check that API token never appears in logs
          expect(allLogs).not.toContain(credentials.apiToken);
          
          // Check that email doesn't appear in logs (except in sanitized form)
          if (allLogs.includes(credentials.email)) {
            // If email appears, it should be in a sanitized context
            expect(allLogs).toMatch(/email.*redacted|sanitized|masked|\*\*\*/i);
          }
          
          // Check that subdomain can appear (it's not sensitive) but not in combination with credentials
          const credentialPattern = new RegExp(`${credentials.subdomain}.*${credentials.apiToken}|${credentials.apiToken}.*${credentials.subdomain}`, 'i');
          expect(allLogs).not.toMatch(credentialPattern);
        }
      ),
      { 
        numRuns: 50,
        timeout: 5000,
        verbose: true
      }
    );
  });

  /**
   * Property: SharePoint credentials never appear in logs or error messages
   */
  it('should never expose SharePoint credentials in logs or error messages', async () => {
    await fc.assert(
      fc.asyncProperty(
        sharepointCredentialsArbitrary,
        errorMessageArbitrary,
        async (credentials: SharePointCredentials, errorMsg: string) => {
          // Clear previous log capture
          logCapture = [];

          try {
            // Test various operations that might log credentials
            await authManager.authenticateSharePoint(credentials);
            await authManager.getAuthHeaders('sharepoint').catch(() => {});
            await authManager.refreshToken('sharepoint').catch(() => {});
            await authManager.clearCredentials('sharepoint');

            // Test credential store operations
            await credentialStore.storeSharePointCredentials(credentials);
            await credentialStore.getSharePointCredentials();
            await credentialStore.clearSharePointCredentials();

            // Test error scenarios
            const authError = new AuthenticationError(errorMsg, 'sharepoint', credentials);
            console.error('Test error:', authError.message);

          } catch (error) {
            // Errors are expected in some cases, we just want to ensure no credentials leak
          }

          // Verify no sensitive data appears in logs
          const allLogs = logCapture.join(' ');
          
          // Check that client secret never appears in logs
          expect(allLogs).not.toContain(credentials.clientSecret);
          
          // Check that tenant ID and client ID can appear (they're identifiers, not secrets)
          // but not in combination with the client secret
          const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const secretPattern = new RegExp(escapeRegex(credentials.clientSecret), 'i');
          expect(allLogs).not.toMatch(secretPattern);
          
          // Verify site URL can appear (it's not sensitive)
          // but client secret should never appear with it
          const escapedSiteUrl = escapeRegex(credentials.siteUrl);
          const escapedClientSecret = escapeRegex(credentials.clientSecret);
          const credentialPattern = new RegExp(`${escapedSiteUrl}.*${escapedClientSecret}|${escapedClientSecret}.*${escapedSiteUrl}`, 'i');
          expect(allLogs).not.toMatch(credentialPattern);
        }
      ),
      { 
        numRuns: 50,
        timeout: 5000,
        verbose: true
      }
    );
  });

  /**
   * Property: Credential sanitization works correctly for all credential types
   */
  it('should properly sanitize credentials for logging', () => {
    fc.assert(
      fc.property(
        zendeskCredentialsArbitrary,
        (credentials: ZendeskCredentials) => {
          const sanitized = CredentialStore.sanitizeCredentialsForLogging(credentials);
          
          // Verify sensitive data is redacted
          expect(sanitized.apiToken).toBe('***REDACTED***');
          
          // Verify non-sensitive data is preserved
          expect(sanitized.subdomain).toBe(credentials.subdomain);
          expect(sanitized.email).toBe(credentials.email);
          
          // Verify original credentials are not modified
          expect(credentials.apiToken).not.toBe('***REDACTED***');
        }
      ),
      { numRuns: 100 }
    );

    fc.assert(
      fc.property(
        sharepointCredentialsArbitrary,
        (credentials: SharePointCredentials) => {
          const sanitized = CredentialStore.sanitizeCredentialsForLogging(credentials);
          
          // Verify sensitive data is redacted
          expect(sanitized.clientSecret).toBe('***REDACTED***');
          
          // Verify non-sensitive data is preserved
          expect(sanitized.tenantId).toBe(credentials.tenantId);
          expect(sanitized.clientId).toBe(credentials.clientId);
          expect(sanitized.siteUrl).toBe(credentials.siteUrl);
          expect(sanitized.libraryName).toBe(credentials.libraryName);
          
          // Verify original credentials are not modified
          expect(credentials.clientSecret).not.toBe('***REDACTED***');
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Error messages never contain raw credentials
   */
  it('should never include raw credentials in error messages', () => {
    fc.assert(
      fc.property(
        fc.oneof(zendeskCredentialsArbitrary, sharepointCredentialsArbitrary),
        errorMessageArbitrary,
        (credentials: ZendeskCredentials | SharePointCredentials, baseMessage: string) => {
          // Test AuthenticationError
          const service = 'apiToken' in credentials ? 'zendesk' : 'sharepoint';
          const authError = new AuthenticationError(baseMessage, service, credentials);
          
          // Verify error message doesn't contain sensitive data
          if ('apiToken' in credentials) {
            expect(authError.message).not.toContain(credentials.apiToken);
          } else {
            expect(authError.message).not.toContain(credentials.clientSecret);
          }
          
          // Verify error toString doesn't contain sensitive data
          const errorString = authError.toString();
          if ('apiToken' in credentials) {
            expect(errorString).not.toContain(credentials.apiToken);
          } else {
            expect(errorString).not.toContain(credentials.clientSecret);
          }
          
          // Verify error stack doesn't contain sensitive data (if available)
          if (authError.stack) {
            if ('apiToken' in credentials) {
              expect(authError.stack).not.toContain(credentials.apiToken);
            } else {
              expect(authError.stack).not.toContain(credentials.clientSecret);
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Credential encoding/decoding never exposes raw credentials in intermediate states
   */
  it('should never expose raw credentials during encoding/decoding operations', () => {
    fc.assert(
      fc.property(
        fc.oneof(zendeskCredentialsArbitrary, sharepointCredentialsArbitrary),
        (credentials: ZendeskCredentials | SharePointCredentials) => {
          const store = new CredentialStore();
          
          // Capture any potential logging during encoding
          logCapture = [];
          
          if ('apiToken' in credentials) {
            // Test Zendesk credential encoding
            store.storeZendeskCredentials(credentials);
            
            // Verify no raw credentials in logs during encoding
            const allLogs = logCapture.join(' ');
            expect(allLogs).not.toContain(credentials.apiToken);
            
            // Test retrieval doesn't log credentials
            logCapture = [];
            const retrieved = store.getZendeskCredentials();
            const retrievalLogs = logCapture.join(' ');
            expect(retrievalLogs).not.toContain(credentials.apiToken);
            
          } else {
            // Test SharePoint credential encoding
            store.storeSharePointCredentials(credentials);
            
            // Verify no raw credentials in logs during encoding
            const allLogs = logCapture.join(' ');
            expect(allLogs).not.toContain(credentials.clientSecret);
            
            // Test retrieval doesn't log credentials
            logCapture = [];
            const retrieved = store.getSharePointCredentials();
            const retrievalLogs = logCapture.join(' ');
            expect(retrievalLogs).not.toContain(credentials.clientSecret);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Authentication headers never expose raw credentials in logs
   */
  it('should never expose raw credentials when generating authentication headers', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(zendeskCredentialsArbitrary, sharepointCredentialsArbitrary),
        async (credentials: ZendeskCredentials | SharePointCredentials) => {
          logCapture = [];
          
          try {
            if ('apiToken' in credentials) {
              // Test Zendesk auth header generation
              const store = new CredentialStore();
              await store.storeZendeskCredentials(credentials);
              const provider = new ZendeskAuthProvider(store);
              
              const headers = await provider.getAuthHeaders();
              
              // Verify headers contain encoded auth but logs don't contain raw credentials
              expect(headers.Authorization).toContain('Basic');
              
              const allLogs = logCapture.join(' ');
              expect(allLogs).not.toContain(credentials.apiToken);
              
            } else {
              // Test SharePoint auth header generation
              const store = new CredentialStore();
              await store.storeSharePointCredentials(credentials);
              const provider = new SharePointAuthProvider(store);
              
              // This will fail in test environment, but we're testing that no credentials leak
              try {
                await provider.getAuthHeaders();
              } catch (error) {
                // Expected to fail, we just want to ensure no credential leakage
              }
              
              const allLogs = logCapture.join(' ');
              expect(allLogs).not.toContain(credentials.clientSecret);
            }
          } catch (error) {
            // Errors are expected in test environment, verify no credential leakage
            const allLogs = logCapture.join(' ');
            if ('apiToken' in credentials) {
              expect(allLogs).not.toContain(credentials.apiToken);
            } else {
              expect(allLogs).not.toContain(credentials.clientSecret);
            }
          }
        }
      ),
      { 
        numRuns: 30,
        timeout: 5000
      }
    );
  });
});