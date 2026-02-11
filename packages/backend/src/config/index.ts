/**
 * Configuration management for the backend application
 * Loads and validates environment variables with proper typing
 */

import { config } from 'dotenv';
import { AppConfig } from '../types';

// Load environment variables
config();

/**
 * Validates that a required environment variable is present
 */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Required environment variable ${name} is not set`);
  }
  return value;
}

/**
 * Gets an optional environment variable with a default value
 */
function getEnv(name: string, defaultValue: string): string {
  return process.env[name] || defaultValue;
}

/**
 * Gets an optional environment variable as a number
 */
function getEnvNumber(name: string, defaultValue: number): number {
  const value = process.env[name];
  if (!value) return defaultValue;
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be a valid number`);
  }
  return parsed;
}

/**
 * Gets an optional environment variable as a boolean
 */
function getEnvBoolean(name: string, defaultValue: boolean): boolean {
  const value = process.env[name];
  if (!value) return defaultValue;
  return value.toLowerCase() === 'true';
}

/**
 * Gets an optional environment variable as an array
 */
function getEnvArray(name: string, defaultValue: string[]): string[] {
  const value = process.env[name];
  if (!value || value.trim() === '') return defaultValue;
  return value.split(',').map(item => item.trim()).filter(item => item.length > 0);
}

/**
 * Application configuration object
 */
export const appConfig: AppConfig = {
  server: {
    port: getEnvNumber('PORT', 3001),
    host: getEnv('HOST', 'localhost'),
    corsOrigins: getEnvArray('CORS_ORIGINS', ['http://localhost:5173']),
  },
  zendesk: {
    subdomain: requireEnv('ZENDESK_SUBDOMAIN'),
    email: requireEnv('ZENDESK_EMAIL'),
    apiToken: requireEnv('ZENDESK_API_TOKEN'),
    knowledgeBaseName: getEnv('ZENDESK_KNOWLEDGE_BASE_NAME', 'Quinn'),
    rateLimitDelay: getEnvNumber('ZENDESK_RATE_LIMIT_DELAY', 1000),
    maxRetries: getEnvNumber('ZENDESK_MAX_RETRIES', 3),
  },
  sharepoint: {
    tenantId: requireEnv('SHAREPOINT_TENANT_ID'),
    clientId: requireEnv('SHAREPOINT_CLIENT_ID'),
    clientSecret: requireEnv('SHAREPOINT_CLIENT_SECRET'),
    siteUrl: requireEnv('SHAREPOINT_SITE_URL'),
    libraryName: getEnv('SHAREPOINT_LIBRARY_NAME', 'Documents'),
    batchSize: getEnvNumber('SHAREPOINT_BATCH_SIZE', 10),
    concurrency: getEnvNumber('SHAREPOINT_CONCURRENCY', 3),
  },
  migration: {
    tempDirectory: getEnv('MIGRATION_TEMP_DIRECTORY', './temp'),
    maxFileSize: getEnvNumber('MIGRATION_MAX_FILE_SIZE', 10 * 1024 * 1024), // 10MB
    supportedLocales: getEnvArray('MIGRATION_SUPPORTED_LOCALES', ['en-us']),
    cleanupAfterMigration: getEnvBoolean('MIGRATION_CLEANUP_AFTER_MIGRATION', true),
  },
};

/**
 * Validates the configuration and throws an error if invalid
 */
export function validateConfig(): void {
  // Validate server configuration
  if (appConfig.server.port < 1 || appConfig.server.port > 65535) {
    throw new Error('Server port must be between 1 and 65535');
  }

  // Validate Zendesk configuration
  if (!appConfig.zendesk.subdomain.match(/^[a-zA-Z0-9-]+$/)) {
    throw new Error('Zendesk subdomain must contain only alphanumeric characters and hyphens');
  }

  if (!appConfig.zendesk.email.includes('@')) {
    throw new Error('Zendesk email must be a valid email address');
  }

  // Validate SharePoint configuration
  if (!appConfig.sharepoint.siteUrl.startsWith('https://')) {
    throw new Error('SharePoint site URL must use HTTPS');
  }

  // Validate migration configuration
  if (appConfig.migration.maxFileSize < 1024) {
    throw new Error('Migration max file size must be at least 1KB');
  }

  if (appConfig.migration.supportedLocales.length === 0) {
    throw new Error('At least one supported locale must be specified');
  }
}

/**
 * Gets the current environment
 */
export function getEnvironment(): 'development' | 'production' | 'test' {
  const env = process.env.NODE_ENV;
  if (env === 'production' || env === 'test') {
    return env;
  }
  return 'development';
}

/**
 * Checks if the application is running in development mode
 */
export function isDevelopment(): boolean {
  return getEnvironment() === 'development';
}

/**
 * Checks if the application is running in production mode
 */
export function isProduction(): boolean {
  return getEnvironment() === 'production';
}

/**
 * Checks if the application is running in test mode
 */
export function isTest(): boolean {
  return getEnvironment() === 'test';
}

// Validate configuration on module load (except in test environment)
if (!isTest()) {
  try {
    validateConfig();
  } catch (error) {
    console.error('Configuration validation failed:', error);
    process.exit(1);
  }
}