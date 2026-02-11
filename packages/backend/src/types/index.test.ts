/**
 * Property-based tests for core types and utilities
 * Demonstrates fast-check integration for the project
 */

import * as fc from 'fast-check';
import { MigrationError, AuthenticationError, ValidationError } from './index';

describe('Core Types - Property Tests', () => {
  describe('MigrationError', () => {
    it('should preserve message and code properties', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1 }),
          fc.string({ minLength: 1 }),
          fc.anything(),
          (message, code, details) => {
            const error = new MigrationError(message, code, details);
            
            expect(error.message).toBe(message);
            expect(error.code).toBe(code);
            expect(error.details).toBe(details);
            expect(error.name).toBe('MigrationError');
            expect(error instanceof Error).toBe(true);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('AuthenticationError', () => {
    it('should preserve service and details properties', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1 }),
          fc.constantFrom('zendesk', 'sharepoint') as fc.Arbitrary<'zendesk' | 'sharepoint'>,
          fc.anything(),
          (message, service, details) => {
            const error = new AuthenticationError(message, service, details);
            
            expect(error.message).toBe(message);
            expect(error.service).toBe(service);
            expect(error.details).toBe(details);
            expect(error.name).toBe('AuthenticationError');
            expect(error instanceof Error).toBe(true);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('ValidationError', () => {
    it('should preserve field and value properties', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1 }),
          fc.string({ minLength: 1 }),
          fc.anything(),
          (message, field, value) => {
            const error = new ValidationError(message, field, value);
            
            expect(error.message).toBe(message);
            expect(error.field).toBe(field);
            expect(error.value).toBe(value);
            expect(error.name).toBe('ValidationError');
            expect(error instanceof Error).toBe(true);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

describe('Core Types - Unit Tests', () => {
  describe('Error Classes', () => {
    it('should create MigrationError with correct properties', () => {
      const error = new MigrationError('Test message', 'TEST_CODE', { extra: 'data' });
      
      expect(error.message).toBe('Test message');
      expect(error.code).toBe('TEST_CODE');
      expect(error.details).toEqual({ extra: 'data' });
      expect(error.name).toBe('MigrationError');
      expect(error instanceof Error).toBe(true);
    });

    it('should create AuthenticationError with correct properties', () => {
      const error = new AuthenticationError('Auth failed', 'zendesk', { reason: 'invalid token' });
      
      expect(error.message).toBe('Auth failed');
      expect(error.service).toBe('zendesk');
      expect(error.details).toEqual({ reason: 'invalid token' });
      expect(error.name).toBe('AuthenticationError');
      expect(error instanceof Error).toBe(true);
    });

    it('should create ValidationError with correct properties', () => {
      const error = new ValidationError('Invalid field', 'email', 'not-an-email');
      
      expect(error.message).toBe('Invalid field');
      expect(error.field).toBe('email');
      expect(error.value).toBe('not-an-email');
      expect(error.name).toBe('ValidationError');
      expect(error instanceof Error).toBe(true);
    });
  });
});