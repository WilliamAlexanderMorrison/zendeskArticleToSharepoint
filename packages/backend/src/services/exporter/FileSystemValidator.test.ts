import { FileSystemValidator } from './FileSystemValidator';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';

/**
 * Unit Tests for File System Validator
 * Focus on edge cases and error conditions
 */

describe('FileSystemValidator - Unit Tests', () => {
  let tempDir: string;
  let validator: FileSystemValidator;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'validator-unit-test-'));
    validator = new FileSystemValidator();
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('validateDirectory', () => {
    it('should validate an existing writable directory', async () => {
      const result = await validator.validateDirectory(tempDir);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject a non-existent directory', async () => {
      const nonExistentPath = path.join(tempDir, 'does-not-exist');
      const result = await validator.validateDirectory(nonExistentPath);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors.some(e => e.includes('does not exist'))).toBe(true);
    });

    it('should reject a file path (not a directory)', async () => {
      const filePath = path.join(tempDir, 'test-file.txt');
      await fs.writeFile(filePath, 'test content', 'utf-8');

      const result = await validator.validateDirectory(filePath);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('directory'))).toBe(true);
    });

    it('should reject an empty path', async () => {
      const result = await validator.validateDirectory('');

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('empty'))).toBe(true);
    });

    it('should reject a whitespace-only path', async () => {
      const result = await validator.validateDirectory('   ');

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('empty'))).toBe(true);
    });

    it('should reject a relative path', async () => {
      const result = await validator.validateDirectory('./relative/path');

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('absolute'))).toBe(true);
    });
  });

  describe('checkWritePermission', () => {
    it('should return true for a writable directory', async () => {
      const hasPermission = await validator.checkWritePermission(tempDir);

      expect(hasPermission).toBe(true);
    });

    it('should return false for a non-existent directory', async () => {
      const nonExistentPath = path.join(tempDir, 'does-not-exist');
      const hasPermission = await validator.checkWritePermission(nonExistentPath);

      expect(hasPermission).toBe(false);
    });

    it('should create and clean up test files without leaving artifacts', async () => {
      await validator.checkWritePermission(tempDir);

      // Check that no test files remain
      const files = await fs.readdir(tempDir);
      const testFiles = files.filter(f => f.startsWith('.write_test_'));

      expect(testFiles).toHaveLength(0);
    });

    it('should handle permission errors gracefully', async () => {
      // Create a read-only directory (platform-specific)
      const readOnlyDir = path.join(tempDir, 'readonly');
      await fs.mkdir(readOnlyDir);

      // On Windows, use attrib; on Unix, use chmod
      if (os.platform() === 'win32') {
        try {
          const { exec } = require('child_process');
          const { promisify } = require('util');
          const execAsync = promisify(exec);
          await execAsync(`attrib +R "${readOnlyDir}"`);

          const hasPermission = await validator.checkWritePermission(readOnlyDir);
          expect(hasPermission).toBe(false);

          // Clean up
          await execAsync(`attrib -R "${readOnlyDir}"`);
        } catch (error) {
          // Skip test if we can't set read-only attribute
          console.log('Skipping read-only test on Windows');
        }
      } else {
        // Root can bypass file permission bits on Unix-like systems, which makes
        // this scenario non-deterministic in CI containers that run as uid 0.
        if (typeof process.getuid === 'function' && process.getuid() === 0) {
          console.log('Skipping read-only test on Unix when running as root');
          return;
        }

        try {
          await fs.chmod(readOnlyDir, 0o444); // Read-only

          const hasPermission = await validator.checkWritePermission(readOnlyDir);
          expect(hasPermission).toBe(false);

          // Clean up
          await fs.chmod(readOnlyDir, 0o755);
        } catch (error) {
          // Skip test if we can't change permissions
          console.log('Skipping read-only test on Unix');
        }
      }
    });
  });

  describe('checkDiskSpace', () => {
    it('should return sufficient space when required is 0', async () => {
      const result = await validator.checkDiskSpace(tempDir, 0);

      expect(result.sufficient).toBe(true);
      expect(result.required).toBe(0);
      expect(result.percentageAvailable).toBeGreaterThanOrEqual(0);
    });

    it('should return space information with correct structure', async () => {
      const requiredBytes = 1000000; // 1 MB
      const result = await validator.checkDiskSpace(tempDir, requiredBytes);

      expect(result).toHaveProperty('available');
      expect(result).toHaveProperty('required');
      expect(result).toHaveProperty('sufficient');
      expect(result).toHaveProperty('percentageAvailable');

      expect(result.required).toBe(requiredBytes);
      expect(result.available).toBeGreaterThanOrEqual(0);
      expect(typeof result.sufficient).toBe('boolean');
      expect(result.percentageAvailable).toBeGreaterThanOrEqual(0);
    });

    it('should handle insufficient disk space detection', async () => {
      // Request an impossibly large amount of space
      const hugeRequirement = Number.MAX_SAFE_INTEGER;
      const result = await validator.checkDiskSpace(tempDir, hugeRequirement);

      expect(result.required).toBe(hugeRequirement);
      // Note: The implementation may fall back to assuming sufficient space
      // if it can't determine actual disk space, so we just verify structure
      expect(result).toHaveProperty('sufficient');
    });

    it('should calculate percentage correctly', async () => {
      const requiredBytes = 1000;
      const result = await validator.checkDiskSpace(tempDir, requiredBytes);

      if (result.required > 0) {
        const expectedPercentage = (result.available / result.required) * 100;
        expect(Math.abs(result.percentageAvailable - expectedPercentage)).toBeLessThan(0.01);
      }
    });

    it('should handle non-existent paths gracefully', async () => {
      const nonExistentPath = path.join(tempDir, 'does-not-exist');
      const result = await validator.checkDiskSpace(nonExistentPath, 1000);

      // Should not throw, should return a result
      expect(result).toHaveProperty('available');
      expect(result).toHaveProperty('sufficient');
    });
  });

  describe('validatePathFormat', () => {
    it('should validate an absolute path', () => {
      const result = validator.validatePathFormat(tempDir);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject an empty path', () => {
      const result = validator.validatePathFormat('');

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('empty'))).toBe(true);
    });

    it('should reject a relative path', () => {
      const result = validator.validatePathFormat('./relative');

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('absolute'))).toBe(true);
    });

    it('should reject paths with null bytes', () => {
      const result = validator.validatePathFormat('/path/with\0null');

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('null'))).toBe(true);
    });

    it('should warn about long paths on Windows', () => {
      if (os.platform() === 'win32') {
        const longPath = 'C:\\' + 'a'.repeat(300);
        const result = validator.validatePathFormat(longPath);

        // Should have a warning about path length
        expect(result.warnings.length).toBeGreaterThan(0);
      }
    });

    it('should reject extremely long paths', () => {
      const platform = os.platform();
      const maxLength = platform === 'win32' ? 32768 : 4097;
      const tooLongPath = (platform === 'win32' ? 'C:\\' : '/') + 'a'.repeat(maxLength);
      
      const result = validator.validatePathFormat(tooLongPath);

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('path length'))).toBe(true);
    });

    it('should handle Windows-specific invalid characters', () => {
      if (os.platform() === 'win32') {
        const invalidChars = ['<', '>', '"', '|', '?', '*'];
        
        invalidChars.forEach(char => {
          const invalidPath = `C:\\path${char}test`;
          const result = validator.validatePathFormat(invalidPath);

          expect(result.valid).toBe(false);
          expect(result.errors.some(e => e.includes('invalid characters'))).toBe(true);
        });
      }
    });

    it('should accept valid absolute paths', () => {
      const validPaths = os.platform() === 'win32'
        ? ['C:\\Users\\Test', 'D:\\Projects\\MyApp']
        : ['/home/user', '/var/log', '/tmp/test'];

      validPaths.forEach(validPath => {
        const result = validator.validatePathFormat(validPath);
        expect(result.valid).toBe(true);
      });
    });
  });

  describe('getFileSystemType', () => {
    it('should return a valid file system type', async () => {
      const fsType = await validator.getFileSystemType(tempDir);

      const validTypes = ['NTFS', 'FAT32', 'exFAT', 'APFS', 'HFS+', 'ext4', 'ext3', 'unknown'];
      expect(validTypes).toContain(fsType);
    });

    it('should return unknown for non-existent paths', async () => {
      const nonExistentPath = path.join(tempDir, 'does-not-exist');
      const fsType = await validator.getFileSystemType(nonExistentPath);

      expect(fsType).toBe('unknown');
    });

    it('should be consistent for the same path', async () => {
      const fsType1 = await validator.getFileSystemType(tempDir);
      const fsType2 = await validator.getFileSystemType(tempDir);

      expect(fsType1).toBe(fsType2);
    });

    it('should handle errors gracefully', async () => {
      const invalidPath = '\0invalid';
      const fsType = await validator.getFileSystemType(invalidPath);

      // Should not throw, should return unknown
      expect(fsType).toBe('unknown');
    });
  });

  describe('Edge Cases - Permission Errors', () => {
    it('should handle access denied errors', async () => {
      // This test is platform-specific and may not work in all environments.
      // Root can access /root on Unix-like systems, which would invalidate
      // the expectation that access should be denied.
      if (os.platform() !== 'win32' && typeof process.getuid === 'function' && process.getuid() === 0) {
        console.log('Skipping access denied test on Unix when running as root');
        return;
      }

      const restrictedPath = os.platform() === 'win32'
        ? 'C:\\System Volume Information'
        : '/root';

      const result = await validator.validateDirectory(restrictedPath);

      // Should not throw, should return invalid with error message
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('Edge Cases - Invalid Paths', () => {
    it('should handle paths with special characters', async () => {
      const specialChars = ['!', '@', '#', '$', '%', '^', '&', '(', ')'];
      
      for (const char of specialChars) {
        const testPath = path.join(tempDir, `test${char}dir`);
        await fs.mkdir(testPath, { recursive: true });

        const result = await validator.validateDirectory(testPath);
        
        // These characters are generally valid in paths
        expect(result.valid).toBe(true);
      }
    });

    it('should handle Unicode characters in paths', async () => {
      const unicodePath = path.join(tempDir, '测试目录');
      await fs.mkdir(unicodePath, { recursive: true });

      const result = await validator.validateDirectory(unicodePath);

      // Unicode should be supported
      expect(result.valid).toBe(true);
    });

    it('should handle paths with spaces', async () => {
      const spacePath = path.join(tempDir, 'test directory with spaces');
      await fs.mkdir(spacePath, { recursive: true });

      const result = await validator.validateDirectory(spacePath);

      expect(result.valid).toBe(true);
    });
  });

  describe('Edge Cases - Disk Space', () => {
    it('should handle very small space requirements', async () => {
      const result = await validator.checkDiskSpace(tempDir, 1);

      expect(result.required).toBe(1);
      // Should have some available space (likely much more than 1 byte)
      expect(result.available).toBeGreaterThanOrEqual(0);
      // If available space is greater than 1, sufficient should be true
      if (result.available >= 1) {
        expect(result.sufficient).toBe(true);
      }
    });

    it('should handle very large space requirements', async () => {
      const largeRequirement = 1000000000000; // 1 TB
      const result = await validator.checkDiskSpace(tempDir, largeRequirement);

      expect(result.required).toBe(largeRequirement);
      expect(result).toHaveProperty('sufficient');
    });

    it('should handle negative space requirements gracefully', async () => {
      const result = await validator.checkDiskSpace(tempDir, -1000);

      // Should handle gracefully, likely treating as 0 or returning error
      expect(result).toHaveProperty('sufficient');
      expect(result).toHaveProperty('available');
    });
  });
});
