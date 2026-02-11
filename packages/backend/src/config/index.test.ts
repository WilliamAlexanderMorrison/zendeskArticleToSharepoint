/**
 * Tests for configuration management
 */

import { validateConfig, getEnvironment, isDevelopment, isProduction, isTest } from './index';

describe('Configuration', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('validateConfig', () => {
    it('should validate server port range', () => {
      process.env.PORT = '70000';
      process.env.ZENDESK_SUBDOMAIN = 'test';
      process.env.ZENDESK_EMAIL = 'test@example.com';
      process.env.ZENDESK_API_TOKEN = 'test-token';
      process.env.SHAREPOINT_TENANT_ID = 'test-tenant';
      process.env.SHAREPOINT_CLIENT_ID = 'test-client';
      process.env.SHAREPOINT_CLIENT_SECRET = 'test-secret';
      process.env.SHAREPOINT_SITE_URL = 'https://test.sharepoint.com';
      
      const { appConfig: config, validateConfig: validate } = require('./index');
      expect(() => validate()).toThrow('Server port must be between 1 and 65535');
    });

    it('should validate Zendesk subdomain format', () => {
      process.env.PORT = '3001';
      process.env.ZENDESK_SUBDOMAIN = 'invalid_subdomain!';
      process.env.ZENDESK_EMAIL = 'test@example.com';
      process.env.ZENDESK_API_TOKEN = 'test-token';
      process.env.SHAREPOINT_TENANT_ID = 'test-tenant';
      process.env.SHAREPOINT_CLIENT_ID = 'test-client';
      process.env.SHAREPOINT_CLIENT_SECRET = 'test-secret';
      process.env.SHAREPOINT_SITE_URL = 'https://test.sharepoint.com';
      
      const { appConfig: config, validateConfig: validate } = require('./index');
      expect(() => validate()).toThrow('Zendesk subdomain must contain only alphanumeric characters and hyphens');
    });

    it('should validate Zendesk email format', () => {
      process.env.PORT = '3001';
      process.env.ZENDESK_SUBDOMAIN = 'test';
      process.env.ZENDESK_EMAIL = 'invalid-email';
      process.env.ZENDESK_API_TOKEN = 'test-token';
      process.env.SHAREPOINT_TENANT_ID = 'test-tenant';
      process.env.SHAREPOINT_CLIENT_ID = 'test-client';
      process.env.SHAREPOINT_CLIENT_SECRET = 'test-secret';
      process.env.SHAREPOINT_SITE_URL = 'https://test.sharepoint.com';
      
      const { appConfig: config, validateConfig: validate } = require('./index');
      expect(() => validate()).toThrow('Zendesk email must be a valid email address');
    });

    it('should validate SharePoint URL protocol', () => {
      process.env.PORT = '3001';
      process.env.ZENDESK_SUBDOMAIN = 'test';
      process.env.ZENDESK_EMAIL = 'test@example.com';
      process.env.ZENDESK_API_TOKEN = 'test-token';
      process.env.SHAREPOINT_TENANT_ID = 'test-tenant';
      process.env.SHAREPOINT_CLIENT_ID = 'test-client';
      process.env.SHAREPOINT_CLIENT_SECRET = 'test-secret';
      process.env.SHAREPOINT_SITE_URL = 'http://insecure.sharepoint.com';
      
      const { appConfig: config, validateConfig: validate } = require('./index');
      expect(() => validate()).toThrow('SharePoint site URL must use HTTPS');
    });

    it('should validate migration max file size', () => {
      process.env.PORT = '3001';
      process.env.ZENDESK_SUBDOMAIN = 'test';
      process.env.ZENDESK_EMAIL = 'test@example.com';
      process.env.ZENDESK_API_TOKEN = 'test-token';
      process.env.SHAREPOINT_TENANT_ID = 'test-tenant';
      process.env.SHAREPOINT_CLIENT_ID = 'test-client';
      process.env.SHAREPOINT_CLIENT_SECRET = 'test-secret';
      process.env.SHAREPOINT_SITE_URL = 'https://test.sharepoint.com';
      process.env.MIGRATION_MAX_FILE_SIZE = '500';
      
      const { appConfig: config, validateConfig: validate } = require('./index');
      expect(() => validate()).toThrow('Migration max file size must be at least 1KB');
    });

    it('should validate supported locales', () => {
      process.env.PORT = '3001';
      process.env.ZENDESK_SUBDOMAIN = 'test';
      process.env.ZENDESK_EMAIL = 'test@example.com';
      process.env.ZENDESK_API_TOKEN = 'test-token';
      process.env.SHAREPOINT_TENANT_ID = 'test-tenant';
      process.env.SHAREPOINT_CLIENT_ID = 'test-client';
      process.env.SHAREPOINT_CLIENT_SECRET = 'test-secret';
      process.env.SHAREPOINT_SITE_URL = 'https://test.sharepoint.com';
      // Set to comma-only which will result in empty array after filtering
      process.env.MIGRATION_SUPPORTED_LOCALES = ',,,';
      
      const { appConfig: config, validateConfig: validate } = require('./index');
      expect(() => validate()).toThrow('At least one supported locale must be specified');
    });
  });

  describe('Environment detection', () => {
    it('should detect development environment', () => {
      process.env.NODE_ENV = 'development';
      expect(getEnvironment()).toBe('development');
      expect(isDevelopment()).toBe(true);
      expect(isProduction()).toBe(false);
      expect(isTest()).toBe(false);
    });

    it('should detect production environment', () => {
      process.env.NODE_ENV = 'production';
      expect(getEnvironment()).toBe('production');
      expect(isDevelopment()).toBe(false);
      expect(isProduction()).toBe(true);
      expect(isTest()).toBe(false);
    });

    it('should detect test environment', () => {
      process.env.NODE_ENV = 'test';
      expect(getEnvironment()).toBe('test');
      expect(isDevelopment()).toBe(false);
      expect(isProduction()).toBe(false);
      expect(isTest()).toBe(true);
    });

    it('should default to development environment', () => {
      delete process.env.NODE_ENV;
      expect(getEnvironment()).toBe('development');
      expect(isDevelopment()).toBe(true);
    });
  });
});