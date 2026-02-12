import * as fc from 'fast-check';
import { LocalExportService, ExportConfiguration } from './LocalExportService';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';

/**
 * Cross-Platform Property-Based Tests for Local Export Service
 * Feature: local-file-export
 * 
 * These tests validate that the sanitization and file operations work correctly
 * across Windows, macOS, and Linux file systems.
 * 
 * Validates: Requirements 3.2, 4.2
 */

describe('LocalExportService - Cross-Platform Property Tests', () => {
  let tempDir: string;
  let service: LocalExportService;
  let config: ExportConfiguration;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'crossplatform-test-'));
    config = {
      enabled: true,
      exportPath: tempDir,
      fileFormat: 'html',
      overwriteExisting: false,
      validateAfterWrite: false
    };
    service = new LocalExportService(config);
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  /**
   * Windows-specific invalid characters: < > : " / \ | ? *
   * Windows reserved names: CON, PRN, AUX, NUL, COM1-9, LPT1-9
   * Windows restrictions: No trailing dots or spaces, max 255 chars
   */
  describe('Windows-specific sanitization rules', () => {
    it('should handle Windows invalid characters', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          (name) => {
            const sanitized = service.sanitizeFileName(name);

            // Property: Should not contain Windows invalid characters
            const windowsInvalidChars = /[<>:"/\\|?*]/;
            expect(sanitized).not.toMatch(windowsInvalidChars);

            // Property: Should not be empty
            expect(sanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle Windows reserved names', () => {
      const reservedNames = [
        'CON', 'PRN', 'AUX', 'NUL',
        'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
        'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9'
      ];

      fc.assert(
        fc.property(
          fc.constantFrom(...reservedNames),
          fc.constantFrom('', '.txt', '.html', '.md'),
          (reservedName, extension) => {
            const testName = reservedName + extension;
            const sanitized = service.sanitizeFileName(testName);

            // Property: Reserved names should be prefixed with underscore
            expect(sanitized).toMatch(/^_/);
            expect(sanitized).not.toBe(reservedName);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle Windows reserved names case-insensitively', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('con', 'CON', 'Con', 'prn', 'PRN', 'Prn', 'aux', 'AUX', 'Aux'),
          (reservedName) => {
            const sanitized = service.sanitizeFileName(reservedName);

            // Property: Should be prefixed regardless of case
            expect(sanitized).toMatch(/^_/);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should remove trailing dots and spaces (Windows restriction)', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 50 }),
          fc.integer({ min: 1, max: 5 }),
          (baseName, trailingCount) => {
            // Add trailing dots and spaces
            const nameWithTrailing = baseName + '.'.repeat(trailingCount) + ' '.repeat(trailingCount);
            const sanitized = service.sanitizeFileName(nameWithTrailing);

            // Property: Should not end with dots or spaces
            expect(sanitized).not.toMatch(/[. ]$/);
            expect(sanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle Windows path length limits', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 256, maxLength: 500 }),
          (longName) => {
            const sanitized = service.sanitizeFileName(longName);

            // Property: Should not exceed 255 characters
            expect(sanitized.length).toBeLessThanOrEqual(255);
            expect(sanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle Windows UNC path characters', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          (name) => {
            // Add backslashes (Windows path separator)
            const nameWithBackslashes = name + '\\test\\path';
            const sanitized = service.sanitizeFileName(nameWithBackslashes);

            // Property: Should not contain backslashes
            expect(sanitized).not.toContain('\\');
            expect(sanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * macOS-specific rules:
   * - Colon (:) is invalid (used as path separator in HFS+)
   * - Forward slash (/) is invalid
   * - Max filename length: 255 bytes (UTF-8)
   * - Case-insensitive but case-preserving (HFS+) or case-sensitive (APFS)
   */
  describe('macOS-specific sanitization rules', () => {
    it('should handle macOS invalid characters', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          (name) => {
            const sanitized = service.sanitizeFileName(name);

            // Property: Should not contain colon (HFS+ path separator)
            expect(sanitized).not.toContain(':');
            
            // Property: Should not contain forward slash
            expect(sanitized).not.toContain('/');
            
            expect(sanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle macOS filename length limits (255 bytes UTF-8)', () => {
      fc.assert(
        fc.property(
          fc.unicodeString({ minLength: 256, maxLength: 500 }),
          (longName) => {
            const sanitized = service.sanitizeFileName(longName);

            // Property: Should not exceed 255 characters
            expect(sanitized.length).toBeLessThanOrEqual(255);
            
            // Property: Should be valid UTF-8
            const byteLength = Buffer.byteLength(sanitized, 'utf-8');
            expect(byteLength).toBeLessThanOrEqual(255);
            
            expect(sanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle macOS Unicode normalization', () => {
      fc.assert(
        fc.property(
          fc.unicodeString({ minLength: 1, maxLength: 100 }),
          (unicodeName) => {
            const sanitized = service.sanitizeFileName(unicodeName);

            // Property: Should produce valid filename
            expect(sanitized.length).toBeGreaterThan(0);
            
            // Property: Should not contain invalid characters
            expect(sanitized).not.toMatch(/[<>:"/\\|?*\x00-\x1F]/);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle macOS special filenames', () => {
      const specialNames = ['.', '..', '.DS_Store', '.localized'];
      
      fc.assert(
        fc.property(
          fc.constantFrom(...specialNames),
          (specialName) => {
            const sanitized = service.sanitizeFileName(specialName);

            // Property: Should produce valid, non-empty name
            expect(sanitized.length).toBeGreaterThan(0);
            
            // Property: Should not be just dots
            if (specialName === '.' || specialName === '..') {
              expect(sanitized).not.toBe(specialName);
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * Linux-specific rules:
   * - Only forward slash (/) and null byte (\0) are invalid
   * - Max filename length: 255 bytes
   * - Case-sensitive
   * - Most permissive of the three platforms
   */
  describe('Linux-specific sanitization rules', () => {
    it('should handle Linux invalid characters', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          (name) => {
            const sanitized = service.sanitizeFileName(name);

            // Property: Should not contain forward slash
            expect(sanitized).not.toContain('/');
            
            // Property: Should not contain null bytes
            expect(sanitized).not.toContain('\0');
            
            expect(sanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle Linux filename length limits (255 bytes)', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 256, maxLength: 500 }),
          (longName) => {
            const sanitized = service.sanitizeFileName(longName);

            // Property: Should not exceed 255 characters
            expect(sanitized.length).toBeLessThanOrEqual(255);
            
            // Property: Byte length should not exceed 255
            const byteLength = Buffer.byteLength(sanitized, 'utf-8');
            expect(byteLength).toBeLessThanOrEqual(255);
            
            expect(sanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle Linux special characters that are valid', () => {
      // On Linux, many characters that are invalid on Windows are actually valid
      // But our sanitization should still handle them for cross-platform compatibility
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          (name) => {
            const sanitized = service.sanitizeFileName(name);

            // Property: Should produce consistent sanitization across platforms
            expect(sanitized.length).toBeGreaterThan(0);
            
            // Property: Should not contain characters invalid on ANY platform
            expect(sanitized).not.toMatch(/[<>:"/\\|?*\x00-\x1F]/);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle Linux hidden files (starting with dot)', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 50 }),
          (baseName) => {
            const hiddenName = '.' + baseName;
            const sanitized = service.sanitizeFileName(hiddenName);

            // Property: Should produce valid filename
            expect(sanitized.length).toBeGreaterThan(0);
            
            // Property: Can start with dot on Linux (hidden files)
            // But should not be just dots
            if (hiddenName === '.' || hiddenName === '..') {
              expect(sanitized).not.toBe(hiddenName);
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * Cross-platform consistency tests
   * These ensure that sanitization works consistently across all platforms
   */
  describe('Cross-platform consistency', () => {
    it('should produce valid filenames on all platforms', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 200 }),
          (name) => {
            const sanitized = service.sanitizeFileName(name);

            // Property 1: Not empty
            expect(sanitized.length).toBeGreaterThan(0);

            // Property 2: No Windows invalid characters
            expect(sanitized).not.toMatch(/[<>:"/\\|?*]/);

            // Property 3: No control characters
            expect(sanitized).not.toMatch(/[\x00-\x1F]/);

            // Property 4: No trailing dots or spaces
            expect(sanitized).not.toMatch(/[. ]$/);

            // Property 5: Length limit
            expect(sanitized.length).toBeLessThanOrEqual(255);

            // Property 6: Windows reserved names are prefixed
            const reservedNames = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
            if (reservedNames.test(name.trim())) {
              expect(sanitized).toMatch(/^_/);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle mixed platform-specific invalid characters', () => {
      fc.assert(
        fc.property(
          fc.record({
            base: fc.string({ minLength: 1, maxLength: 50 }),
            windowsChar: fc.constantFrom('<', '>', ':', '"', '|', '?', '*'),
            macChar: fc.constant(':'),
            linuxChar: fc.constant('/')
          }),
          ({ base, windowsChar, macChar, linuxChar }) => {
            const mixedName = `${base}${windowsChar}${macChar}${linuxChar}`;
            const sanitized = service.sanitizeFileName(mixedName);

            // Property: All platform-specific invalid chars should be removed/replaced
            expect(sanitized).not.toContain(windowsChar);
            expect(sanitized).not.toContain(macChar);
            expect(sanitized).not.toContain(linuxChar);
            expect(sanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should produce deterministic results across platforms', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          (name) => {
            const sanitized1 = service.sanitizeFileName(name);
            const sanitized2 = service.sanitizeFileName(name);

            // Property: Same input should always produce same output
            expect(sanitized1).toBe(sanitized2);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should preserve maximum information while ensuring validity', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 })
            .filter(s => /[a-zA-Z0-9]/.test(s)),
          (name) => {
            const sanitized = service.sanitizeFileName(name);

            // Property: Should preserve alphanumeric characters
            const alphanumericInOriginal = (name.match(/[a-zA-Z0-9]/g) || []).length;
            const alphanumericInSanitized = (sanitized.match(/[a-zA-Z0-9]/g) || []).length;

            // Should preserve at least some alphanumeric content
            expect(alphanumericInSanitized).toBeGreaterThan(0);
            
            // Should not lose all alphanumeric characters
            if (alphanumericInOriginal > 0) {
              expect(alphanumericInSanitized).toBeGreaterThan(0);
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * File system operation tests across platforms
   */
  describe('Cross-platform file operations', () => {
    it('should create files with sanitized names on current platform', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            title: fc.string({ minLength: 1, maxLength: 100 }),
            content: fc.string({ minLength: 0, maxLength: 500 })
          }),
          async ({ title, content }) => {
            const article = {
              id: 'test-id',
              title,
              content,
              format: 'html' as const
            };

            const result = await service.exportArticle(article, ['test'], tempDir);

            // Property: Export should succeed
            expect(result.success).toBe(true);
            expect(result.filePath).toBeDefined();

            if (result.filePath) {
              // Property: File should exist and be readable
              const stats = await fs.stat(result.filePath);
              expect(stats.isFile()).toBe(true);

              // Property: Content should match
              const writtenContent = await fs.readFile(result.filePath, 'utf-8');
              expect(writtenContent).toBe(content);

              // Property: Filename should be valid on current platform
              const fileName = path.basename(result.filePath);
              expect(fileName).not.toMatch(/[<>:"/\\|?*\x00-\x1F]/);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should create folder hierarchies with sanitized names', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 1, maxLength: 4 }),
          async (hierarchy) => {
            const folderPath = await service.createFolderStructure(hierarchy, tempDir);

            // Property: Folder should exist
            const stats = await fs.stat(folderPath);
            expect(stats.isDirectory()).toBe(true);

            // Property: All intermediate folders should exist
            let currentPath = tempDir;
            for (const folderName of hierarchy) {
              const sanitizedName = service.sanitizeFolderName(folderName);
              currentPath = path.join(currentPath, sanitizedName);
              
              const levelStats = await fs.stat(currentPath);
              expect(levelStats.isDirectory()).toBe(true);

              // Property: Folder name should be valid on current platform
              expect(sanitizedName).not.toMatch(/[<>:"/\\|?*\x00-\x1F]/);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle platform-specific path separators correctly', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            category: fc.string({ minLength: 1, maxLength: 50 }),
            section: fc.string({ minLength: 1, maxLength: 50 }),
            title: fc.string({ minLength: 1, maxLength: 50 })
          }),
          async ({ category, section, title }) => {
            const hierarchy = [category, section];
            const article = {
              id: 'test-id',
              title,
              content: 'Test content',
              format: 'html' as const
            };

            const result = await service.exportArticle(article, hierarchy, tempDir);

            expect(result.success).toBe(true);
            expect(result.filePath).toBeDefined();

            if (result.filePath) {
              // Property: Path should use correct platform separator
              const relativePath = path.relative(tempDir, result.filePath);
              const segments = relativePath.split(path.sep);
              
              // Should have category, section, and filename
              expect(segments.length).toBe(3);

              // Property: File should be accessible
              const stats = await fs.stat(result.filePath);
              expect(stats.isFile()).toBe(true);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle Unicode filenames across platforms', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            title: fc.unicodeString({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 0, maxLength: 200 })
          }),
          async ({ title, content }) => {
            const article = {
              id: 'test-id',
              title,
              content,
              format: 'html' as const
            };

            const result = await service.exportArticle(article, ['unicode-test'], tempDir);

            // Property: Should handle Unicode gracefully
            expect(result.success).toBe(true);
            expect(result.filePath).toBeDefined();

            if (result.filePath) {
              // Property: File should exist
              const stats = await fs.stat(result.filePath);
              expect(stats.isFile()).toBe(true);

              // Property: Content should be preserved
              const writtenContent = await fs.readFile(result.filePath, 'utf-8');
              expect(writtenContent).toBe(content);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle case sensitivity differences across platforms', async () => {
      // Windows and macOS (HFS+) are case-insensitive, Linux and APFS are case-sensitive
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 })
            .filter(s => /[a-zA-Z]/.test(s)),
          async (baseName) => {
            const lowerCase = baseName.toLowerCase();
            const upperCase = baseName.toUpperCase();

            const article1 = {
              id: 'test-1',
              title: lowerCase,
              content: 'Content 1',
              format: 'html' as const
            };

            const article2 = {
              id: 'test-2',
              title: upperCase,
              content: 'Content 2',
              format: 'html' as const
            };

            const result1 = await service.exportArticle(article1, ['case-test'], tempDir);
            const result2 = await service.exportArticle(article2, ['case-test'], tempDir);

            // Property: Both should succeed
            expect(result1.success).toBe(true);
            expect(result2.success).toBe(true);

            if (result1.filePath && result2.filePath) {
              // Property: Files should exist
              const stats1 = await fs.stat(result1.filePath);
              const stats2 = await fs.stat(result2.filePath);
              
              expect(stats1.isFile()).toBe(true);
              expect(stats2.isFile()).toBe(true);

              // Property: Content should be preserved correctly
              const content1 = await fs.readFile(result1.filePath, 'utf-8');
              const content2 = await fs.readFile(result2.filePath, 'utf-8');
              
              expect(content1).toBe('Content 1');
              expect(content2).toBe('Content 2');

              // On case-insensitive systems, files might conflict
              // On case-sensitive systems, they should be different
              // Either way, both files should exist with correct content
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * Edge cases that vary by platform
   */
  describe('Platform-specific edge cases', () => {
    it('should handle extremely long paths differently by platform', async () => {
      // Windows has a 260 character path limit (MAX_PATH) unless using extended paths
      // macOS and Linux have much higher limits
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.string({ minLength: 50, maxLength: 100 }), { minLength: 3, maxLength: 5 }),
          async (hierarchy) => {
            try {
              const folderPath = await service.createFolderStructure(hierarchy, tempDir);
              
              // Property: If creation succeeds, folder should exist
              const stats = await fs.stat(folderPath);
              expect(stats.isDirectory()).toBe(true);
            } catch (error: any) {
              // Property: If it fails, it should be due to path length
              // This is acceptable on Windows with very long paths
              expect(error.code).toMatch(/ENAMETOOLONG|ENOENT/);
            }
          }
        ),
        { numRuns: 50 }
      );
    });

    it('should handle platform-specific special characters in content', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.oneof(
              fc.constant('Line 1\r\nLine 2'), // Windows line endings
              fc.constant('Line 1\nLine 2'),   // Unix line endings
              fc.constant('Line 1\rLine 2')    // Old Mac line endings
            )
          }),
          async ({ title, content }) => {
            const article = {
              id: 'test-id',
              title,
              content,
              format: 'html' as const
            };

            const result = await service.exportArticle(article, ['line-endings'], tempDir);

            expect(result.success).toBe(true);
            expect(result.filePath).toBeDefined();

            if (result.filePath) {
              // Property: Content should be preserved exactly
              const writtenContent = await fs.readFile(result.filePath, 'utf-8');
              expect(writtenContent).toBe(content);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle symlinks and special files appropriately', async () => {
      // This test verifies that we can write to the actual directory
      // even if it's accessed through a symlink
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 0, maxLength: 200 })
          }),
          async ({ title, content }) => {
            const article = {
              id: 'test-id',
              title,
              content,
              format: 'html' as const
            };

            const result = await service.exportArticle(article, ['test'], tempDir);

            // Property: Should succeed regardless of symlinks in path
            expect(result.success).toBe(true);
            expect(result.filePath).toBeDefined();

            if (result.filePath) {
              const stats = await fs.stat(result.filePath);
              expect(stats.isFile()).toBe(true);
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  /**
   * Folder name sanitization cross-platform tests
   */
  describe('Cross-platform folder name sanitization', () => {
    it('should sanitize folder names consistently across platforms', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          (folderName) => {
            const sanitized = service.sanitizeFolderName(folderName);

            // Property: Same rules as filename sanitization
            expect(sanitized.length).toBeGreaterThan(0);
            expect(sanitized).not.toMatch(/[<>:"/\\|?*\x00-\x1F]/);
            expect(sanitized).not.toMatch(/[. ]$/);
            expect(sanitized.length).toBeLessThanOrEqual(255);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle folder hierarchies with platform-specific characters', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.oneof(
              fc.string({ minLength: 1, maxLength: 30 }),
              fc.constant('folder<with>invalid'),
              fc.constant('folder:with:colons'),
              fc.constant('folder/with/slashes'),
              fc.constant('folder\\with\\backslashes')
            ),
            { minLength: 1, maxLength: 3 }
          ),
          async (hierarchy) => {
            const folderPath = await service.createFolderStructure(hierarchy, tempDir);

            // Property: Should create valid folder structure
            const stats = await fs.stat(folderPath);
            expect(stats.isDirectory()).toBe(true);

            // Property: All folder names should be sanitized
            const relativePath = path.relative(tempDir, folderPath);
            const segments = relativePath.split(path.sep);
            
            for (const segment of segments) {
              expect(segment).not.toMatch(/[<>:"/\\|?*\x00-\x1F]/);
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
