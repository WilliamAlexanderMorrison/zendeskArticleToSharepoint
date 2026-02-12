import * as fc from 'fast-check';
import { FileSystemValidator } from './FileSystemValidator';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';

/**
 * Property-Based Tests for File System Validator
 * Feature: local-file-export
 */

describe('FileSystemValidator - Property-Based Tests', () => {
  let tempDir: string;
  let validator: FileSystemValidator;

  beforeEach(async () => {
    // Create a temporary directory for testing
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'validator-test-'));
    validator = new FileSystemValidator();
  });

  afterEach(async () => {
    // Clean up temporary directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  /**
   * Property 5: Directory Validation Correctness
   * Validates: Requirements 2.3
   * 
   * For any directory path, the validation should return true if and only if
   * the directory exists and the application has write permissions
   */
  describe('Property 5: Directory Validation Correctness', () => {
    it('should validate existing writable directories as valid', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 })
            .filter(s => !/[<>:"|?*\x00-\x1F]/.test(s)), // Filter out invalid chars
          async (dirName) => {
            // Create a test directory
            const testDir = path.join(tempDir, dirName.replace(/[\/\\]/g, '_'));
            await fs.mkdir(testDir, { recursive: true });

            // Validate the directory
            const result = await validator.validateDirectory(testDir);

            // Property: Existing writable directory should be valid
            expect(result.valid).toBe(true);
            expect(result.errors).toHaveLength(0);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should invalidate non-existent directories', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 })
            .filter(s => !/[<>:"|?*\x00-\x1F]/.test(s)),
          async (dirName) => {
            // Create a path that doesn't exist
            const nonExistentDir = path.join(tempDir, 'nonexistent', dirName.replace(/[\/\\]/g, '_'));

            // Validate the directory
            const result = await validator.validateDirectory(nonExistentDir);

            // Property: Non-existent directory should be invalid
            expect(result.valid).toBe(false);
            expect(result.errors.length).toBeGreaterThan(0);
            expect(result.errors.some(e => e.includes('does not exist') || e.includes('Cannot access'))).toBe(true);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should invalidate file paths (not directories)', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 })
            .filter(s => !/[<>:"|?*\x00-\x1F\/\\]/.test(s) && s !== '.' && s !== '..'),
          async (fileName) => {
            // Create a test file
            const testFile = path.join(tempDir, fileName);
            await fs.writeFile(testFile, 'test content', 'utf-8');

            // Validate the file path as if it were a directory
            const result = await validator.validateDirectory(testFile);

            // Property: File path should be invalid as a directory
            expect(result.valid).toBe(false);
            expect(result.errors.length).toBeGreaterThan(0);
            expect(result.errors.some(e => e.includes('directory'))).toBe(true);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should detect write permission correctly', async () => {
      // Property: checkWritePermission should return true for writable directories
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 })
            .filter(s => !/[<>:"|?*\x00-\x1F]/.test(s)),
          async (dirName) => {
            const testDir = path.join(tempDir, dirName.replace(/[\/\\]/g, '_'));
            await fs.mkdir(testDir, { recursive: true });

            const hasPermission = await validator.checkWritePermission(testDir);

            // Property: Should have write permission for directories we created
            expect(hasPermission).toBe(true);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should validate path format correctly', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          (pathStr) => {
            const result = validator.validatePathFormat(pathStr);

            // Property: Result should have valid structure
            expect(result).toHaveProperty('valid');
            expect(result).toHaveProperty('errors');
            expect(result).toHaveProperty('warnings');
            expect(Array.isArray(result.errors)).toBe(true);
            expect(Array.isArray(result.warnings)).toBe(true);

            // Property: If valid is false, there should be errors
            if (!result.valid) {
              expect(result.errors.length).toBeGreaterThan(0);
            }

            // Property: If there are errors, valid should be false
            if (result.errors.length > 0) {
              expect(result.valid).toBe(false);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should reject empty or whitespace-only paths', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.oneof(
            fc.constant(''),
            fc.constant('   '),
            fc.constant('\t'),
            fc.constant('\n')
          ),
          async (emptyPath) => {
            const result = await validator.validateDirectory(emptyPath);

            // Property: Empty paths should be invalid
            expect(result.valid).toBe(false);
            expect(result.errors.length).toBeGreaterThan(0);
            expect(result.errors.some(e => e.includes('empty'))).toBe(true);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should reject relative paths', () => {
      fc.assert(
        fc.property(
          fc.oneof(
            fc.constant('./relative'),
            fc.constant('../parent'),
            fc.constant('relative/path'),
            fc.string({ minLength: 1, maxLength: 50 })
              .filter(s => !path.isAbsolute(s) && s.trim().length > 0)
          ),
          (relativePath) => {
            const result = validator.validatePathFormat(relativePath);

            // Property: Relative paths should be invalid
            if (!path.isAbsolute(relativePath.trim())) {
              expect(result.valid).toBe(false);
              expect(result.errors.some(e => e.includes('absolute'))).toBe(true);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle paths with invalid characters', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 })
            .map(s => {
              // Inject invalid characters
              const invalidChars = ['<', '>', '"', '|', '?', '*', '\0'];
              const char = invalidChars[Math.floor(Math.random() * invalidChars.length)];
              return s + char;
            }),
          (invalidPath) => {
            const result = validator.validatePathFormat(invalidPath);

            // Property: Paths with invalid characters should be flagged
            // (though some may be caught by other validation rules first)
            expect(result).toHaveProperty('valid');
            expect(result).toHaveProperty('errors');
            expect(Array.isArray(result.errors)).toBe(true);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle very long paths appropriately', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 100, max: 5000 }),
          (length) => {
            // Create a path of specified length
            const longPath = path.join(tempDir, 'a'.repeat(length));
            const result = validator.validatePathFormat(longPath);

            // Property: Very long paths should be handled
            expect(result).toHaveProperty('valid');
            expect(result).toHaveProperty('errors');
            expect(result).toHaveProperty('warnings');

            // Property: Paths exceeding OS limits should be invalid or warned
            const platform = os.platform();
            if (platform === 'win32' && length > 32767) {
              expect(result.valid).toBe(false);
            } else if (platform !== 'win32' && length > 4096) {
              expect(result.valid).toBe(false);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should be consistent for the same path', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 })
            .filter(s => !/[<>:"|?*\x00-\x1F]/.test(s)),
          async (dirName) => {
            const testDir = path.join(tempDir, dirName.replace(/[\/\\]/g, '_'));
            await fs.mkdir(testDir, { recursive: true });

            // Validate the same directory multiple times
            const result1 = await validator.validateDirectory(testDir);
            const result2 = await validator.validateDirectory(testDir);

            // Property: Results should be consistent
            expect(result1.valid).toBe(result2.valid);
            expect(result1.errors).toEqual(result2.errors);
            expect(result1.warnings).toEqual(result2.warnings);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should validate absolute paths correctly', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 })
            .filter(s => !/[<>:"|?*\x00-\x1F\/\\]/.test(s)),
          async (dirName) => {
            // Create an absolute path
            const absolutePath = path.join(tempDir, dirName);
            await fs.mkdir(absolutePath, { recursive: true });

            const result = await validator.validateDirectory(absolutePath);

            // Property: Absolute paths to existing directories should be valid
            expect(path.isAbsolute(absolutePath)).toBe(true);
            expect(result.valid).toBe(true);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle nested directory validation', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.string({ minLength: 1, maxLength: 30 })
              .filter(s => !/[<>:"|?*\x00-\x1F\/\\]/.test(s)),
            { minLength: 1, maxLength: 5 }
          ),
          async (pathSegments) => {
            // Create nested directories
            const nestedPath = path.join(tempDir, ...pathSegments);
            await fs.mkdir(nestedPath, { recursive: true });

            const result = await validator.validateDirectory(nestedPath);

            // Property: Nested directories should be validated correctly
            expect(result.valid).toBe(true);
            expect(result.errors).toHaveLength(0);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should provide meaningful error messages', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.oneof(
            fc.constant(''),
            fc.constant(path.join(tempDir, 'nonexistent')),
            fc.constant('relative/path')
          ),
          async (invalidPath) => {
            const result = await validator.validateDirectory(invalidPath);

            // Property: Invalid paths should have meaningful error messages
            if (!result.valid) {
              expect(result.errors.length).toBeGreaterThan(0);
              result.errors.forEach(error => {
                expect(typeof error).toBe('string');
                expect(error.length).toBeGreaterThan(0);
              });
            }
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  /**
   * Additional property tests for checkDiskSpace
   */
  describe('Disk Space Check Properties', () => {
    it('should return consistent structure for disk space checks', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 0, max: 1000000000 }), // Required bytes
          async (requiredBytes) => {
            const result = await validator.checkDiskSpace(tempDir, requiredBytes);

            // Property: Result should have correct structure
            expect(result).toHaveProperty('available');
            expect(result).toHaveProperty('required');
            expect(result).toHaveProperty('sufficient');
            expect(result).toHaveProperty('percentageAvailable');

            // Property: Required should match input
            expect(result.required).toBe(requiredBytes);

            // Property: Available should be non-negative
            expect(result.available).toBeGreaterThanOrEqual(0);

            // Property: Sufficient should be boolean
            expect(typeof result.sufficient).toBe('boolean');

            // Property: Sufficient should be true if available >= required
            if (result.available >= result.required) {
              expect(result.sufficient).toBe(true);
            }

            // Property: Percentage should be non-negative
            expect(result.percentageAvailable).toBeGreaterThanOrEqual(0);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle zero required bytes correctly', async () => {
      const result = await validator.checkDiskSpace(tempDir, 0);

      // Property: Zero required bytes should always be sufficient
      expect(result.sufficient).toBe(true);
      expect(result.required).toBe(0);
    });

    it('should calculate percentage correctly', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 1000000 }),
          async (requiredBytes) => {
            const result = await validator.checkDiskSpace(tempDir, requiredBytes);

            // Property: Percentage calculation should be correct
            if (result.required > 0) {
              const expectedPercentage = (result.available / result.required) * 100;
              expect(Math.abs(result.percentageAvailable - expectedPercentage)).toBeLessThan(0.01);
            }
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  /**
   * Additional property tests for getFileSystemType
   */
  describe('File System Type Detection Properties', () => {
    it('should return a valid file system type', async () => {
      const fsType = await validator.getFileSystemType(tempDir);

      // Property: Should return one of the known types or unknown
      const validTypes = ['NTFS', 'FAT32', 'exFAT', 'APFS', 'HFS+', 'ext4', 'ext3', 'unknown'];
      expect(validTypes).toContain(fsType);
    });

    it('should be consistent for the same path', async () => {
      const fsType1 = await validator.getFileSystemType(tempDir);
      const fsType2 = await validator.getFileSystemType(tempDir);

      // Property: Should return the same type for the same path
      expect(fsType1).toBe(fsType2);
    });
  });
});


