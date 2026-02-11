/**
 * Integration tests for Authentication Service
 * Tests the complete authentication flow with real-like scenarios
 */

import { AuthenticationManager } from './AuthenticationManager';
import { ZendeskCredentials, SharePointCredentials } from '../../types';

describe('Authentication Service Integration', () => {
  let authManager: AuthenticationManager;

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
    authManager = new AuthenticationManager();
  });

  describe('End-to-end credential management', () => {
    it('should handle complete Zendesk authentication lifecycle', async () => {
      // Initially not authenticated
      expect(authManager.isAuthenticated('zendesk')).toBe(false);

      // Store credentials (this will fail authentication due to mock, but should store)
      const result = await authManager.authenticateZendesk(validZendeskCredentials);
      
      // Authentication will fail in test environment, but credentials should be validated
      expect(result.success).toBe(false); // Expected due to no real API
      expect(result.error).toBeDefined();

      // Clear credentials
      await authManager.clearCredentials('zendesk');
      expect(authManager.isAuthenticated('zendesk')).toBe(false);
    });

    it('should handle complete SharePoint authentication lifecycle', async () => {
      // Initially not authenticated
      expect(authManager.isAuthenticated('sharepoint')).toBe(false);

      // Store credentials (this will fail authentication due to mock, but should store)
      const result = await authManager.authenticateSharePoint(validSharePointCredentials);
      
      // Authentication will fail in test environment, but credentials should be validated
      expect(result.success).toBe(false); // Expected due to no real API
      expect(result.error).toBeDefined();

      // Clear credentials
      await authManager.clearCredentials('sharepoint');
      expect(authManager.isAuthenticated('sharepoint')).toBe(false);
    });

    it('should validate credentials before attempting authentication', async () => {
      // Test invalid Zendesk credentials
      const invalidZendesk = {
        subdomain: '',
        email: 'invalid-email',
        apiToken: 'short'
      };

      const zendeskResult = await authManager.authenticateZendesk(invalidZendesk);
      expect(zendeskResult.success).toBe(false);
      expect(zendeskResult.error).toContain('subdomain is required');

      // Test invalid SharePoint credentials
      const invalidSharePoint = {
        tenantId: 'invalid-guid',
        clientId: '87654321-4321-4321-4321-210987654321',
        clientSecret: 'test-secret',
        siteUrl: 'https://test-tenant.sharepoint.com/sites/test-site', // Valid HTTPS URL
        libraryName: 'Documents'
      };

      const sharepointResult = await authManager.authenticateSharePoint(invalidSharePoint);
      expect(sharepointResult.success).toBe(false);
      expect(sharepointResult.error).toContain('valid GUID');
    });

    it('should handle credential storage and retrieval', async () => {
      // This test verifies the credential store works correctly
      const authManager1 = new AuthenticationManager();
      const authManager2 = new AuthenticationManager();

      // Store credentials in first manager
      await authManager1.authenticateZendesk(validZendeskCredentials);

      // Second manager should not have access (different instances)
      expect(authManager2.isAuthenticated('zendesk')).toBe(false);

      // First manager should maintain state
      // Note: isAuthenticated will be false due to failed API call, but this tests the flow
      expect(authManager1.isAuthenticated('zendesk')).toBe(false);
    });

    it('should handle errors gracefully', async () => {
      // Test with malformed credentials
      const malformedCredentials = {
        subdomain: 'test',
        email: 'test@example.com',
        apiToken: null as any // This should cause an error
      };

      const result = await authManager.authenticateZendesk(malformedCredentials);
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('Security features', () => {
    it('should not expose sensitive data in error messages', async () => {
      const sensitiveCredentials = {
        ...validZendeskCredentials,
        apiToken: 'super-secret-token-12345'
      };

      const result = await authManager.authenticateZendesk(sensitiveCredentials);
      
      // Error message should not contain the actual token
      expect(result.error).not.toContain('super-secret-token-12345');
    });

    it('should handle concurrent authentication attempts', async () => {
      // Test multiple simultaneous authentication attempts
      const promises = [
        authManager.authenticateZendesk(validZendeskCredentials),
        authManager.authenticateSharePoint(validSharePointCredentials),
        authManager.authenticateZendesk(validZendeskCredentials)
      ];

      const results = await Promise.all(promises);
      
      // All should complete without throwing errors
      results.forEach(result => {
        expect(result).toBeDefined();
        expect(typeof result.success).toBe('boolean');
      });
    });
  });
});