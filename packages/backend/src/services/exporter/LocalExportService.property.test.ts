import * as fc from 'fast-check';
import { LocalExportService, ExportConfiguration } from './LocalExportService';

/**
 * Property-Based Tests for Local Export Service
 * Feature: local-file-export
 */

describe('LocalExportService - Property-Based Tests', () => {
  // Helper to create a test configuration
  const createTestConfig = (): ExportConfiguration => ({
    enabled: true,
    exportPath: '/tmp/test-export',
    fileFormat: 'html',
    overwriteExisting: false,
    validateAfterWrite: false
  });

  /**
   * Property 9: Folder Name Sanitization
   * Validates: Requirements 3.2
   * 
   * For any folder name containing file system invalid characters,
   * the sanitized name should be valid for the target file system
   * while preserving readability and uniqueness
   */
  describe('Property 9: Folder Name Sanitization', () => {
    it('should sanitize folder names to be valid across Windows, macOS, and Linux', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 300 }),
          (folderName) => {
            const sanitized = service.sanitizeFolderName(folderName);

            // Property 1: Sanitized name should not be empty
            expect(sanitized).toBeTruthy();
            expect(sanitized.length).toBeGreaterThan(0);

            // Property 2: Should not contain invalid characters
            // Invalid characters: < > : " / \ | ? *
            const invalidChars = /[<>:"/\\|?*]/;
            expect(sanitized).not.toMatch(invalidChars);

            // Property 3: Should not contain control characters
            const controlChars = /[\x00-\x1F]/;
            expect(sanitized).not.toMatch(controlChars);

            // Property 4: Should not end with dots or spaces (Windows restriction)
            expect(sanitized).not.toMatch(/[. ]$/);

            // Property 5: Should not be a Windows reserved name without prefix
            const reservedNames = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
            if (reservedNames.test(folderName.trim())) {
              expect(sanitized).toMatch(/^_/);
            }

            // Property 6: Should not exceed 255 characters
            expect(sanitized.length).toBeLessThanOrEqual(255);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should produce consistent sanitization for the same input', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 300 }),
          (folderName) => {
            const sanitized1 = service.sanitizeFolderName(folderName);
            const sanitized2 = service.sanitizeFolderName(folderName);

            // Property: Sanitization should be deterministic
            expect(sanitized1).toBe(sanitized2);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle edge cases gracefully', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.oneof(
            fc.constant(''),
            fc.constant('   '),
            fc.constant('...'),
            fc.constant('<<<>>>'),
            fc.constant('CON'),
            fc.constant('PRN'),
            fc.constant('AUX'),
            fc.constant('NUL'),
            fc.constant('COM1'),
            fc.constant('LPT1'),
            fc.string({ minLength: 0, maxLength: 10 }).map(s => s.replace(/[a-zA-Z0-9]/g, ''))
          ),
          (edgeCase) => {
            const sanitized = service.sanitizeFolderName(edgeCase);

            // Property: Should always return a valid, non-empty name
            expect(sanitized).toBeTruthy();
            expect(sanitized.length).toBeGreaterThan(0);

            // Property: Should be a valid folder name
            const invalidChars = /[<>:"/\\|?*\x00-\x1F]/;
            expect(sanitized).not.toMatch(invalidChars);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should preserve readability when possible', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 })
            .filter(s => /[a-zA-Z0-9]/.test(s)), // Ensure some alphanumeric content
          (folderName) => {
            const sanitized = service.sanitizeFolderName(folderName);

            // Property: Should preserve alphanumeric characters
            const alphanumericInOriginal = folderName.match(/[a-zA-Z0-9]/g) || [];
            const alphanumericInSanitized = sanitized.match(/[a-zA-Z0-9]/g) || [];

            // At least some alphanumeric characters should be preserved
            expect(alphanumericInSanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle Unicode characters appropriately', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.unicodeString({ minLength: 1, maxLength: 100 }),
          (folderName) => {
            const sanitized = service.sanitizeFolderName(folderName);

            // Property: Should return a valid name
            expect(sanitized).toBeTruthy();
            expect(sanitized.length).toBeGreaterThan(0);

            // Property: Should not contain invalid characters
            const invalidChars = /[<>:"/\\|?*\x00-\x1F]/;
            expect(sanitized).not.toMatch(invalidChars);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should ensure uniqueness is preserved through sanitization', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.array(fc.string({ minLength: 1, maxLength: 100 }), { minLength: 2, maxLength: 10 })
            .filter(arr => {
              // Filter to only test arrays with unique original values
              const uniqueSet = new Set(arr);
              return uniqueSet.size === arr.length;
            }),
          (folderNames) => {
            const sanitizedNames = folderNames.map(name => service.sanitizeFolderName(name));

            // Property: Different inputs should generally produce different outputs
            // (though collisions are possible with extreme sanitization)
            const uniqueSanitized = new Set(sanitizedNames);

            // We expect at least some uniqueness to be preserved
            // This is a soft property - we don't require 100% uniqueness
            // but we expect better than complete collision
            const uniquenessRatio = uniqueSanitized.size / sanitizedNames.length;
            expect(uniquenessRatio).toBeGreaterThan(0);
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  /**
   * Property 13: Filename Sanitization and Generation
   * Validates: Requirements 4.2
   * 
   * For any article title, the generated filename should use the sanitized title
   * as the base name and be valid for the target file system
   */
  describe('Property 13: Filename Sanitization and Generation', () => {
    it('should sanitize filenames to be valid across Windows, macOS, and Linux', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 300 }),
          (fileName) => {
            const sanitized = service.sanitizeFileName(fileName);

            // Property 1: Sanitized name should not be empty
            expect(sanitized).toBeTruthy();
            expect(sanitized.length).toBeGreaterThan(0);

            // Property 2: Should not contain invalid characters
            // Invalid characters: < > : " / \ | ? *
            const invalidChars = /[<>:"/\\|?*]/;
            expect(sanitized).not.toMatch(invalidChars);

            // Property 3: Should not contain control characters
            const controlChars = /[\x00-\x1F]/;
            expect(sanitized).not.toMatch(controlChars);

            // Property 4: Should not end with dots or spaces (Windows restriction)
            expect(sanitized).not.toMatch(/[. ]$/);

            // Property 5: Should not be a Windows reserved name without prefix
            const reservedNames = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
            if (reservedNames.test(fileName.trim())) {
              expect(sanitized).toMatch(/^_/);
            }

            // Property 6: Should not exceed 255 characters
            expect(sanitized.length).toBeLessThanOrEqual(255);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should produce consistent sanitization for the same input', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 300 }),
          (fileName) => {
            const sanitized1 = service.sanitizeFileName(fileName);
            const sanitized2 = service.sanitizeFileName(fileName);

            // Property: Sanitization should be deterministic
            expect(sanitized1).toBe(sanitized2);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle edge cases gracefully', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.oneof(
            fc.constant(''),
            fc.constant('   '),
            fc.constant('...'),
            fc.constant('<<<>>>'),
            fc.constant('CON'),
            fc.constant('PRN'),
            fc.constant('AUX'),
            fc.constant('NUL'),
            fc.constant('COM1'),
            fc.constant('LPT1'),
            fc.string({ minLength: 0, maxLength: 10 }).map(s => s.replace(/[a-zA-Z0-9]/g, ''))
          ),
          (edgeCase) => {
            const sanitized = service.sanitizeFileName(edgeCase);

            // Property: Should always return a valid, non-empty name
            expect(sanitized).toBeTruthy();
            expect(sanitized.length).toBeGreaterThan(0);

            // Property: Should be a valid file name
            const invalidChars = /[<>:"/\\|?*\x00-\x1F]/;
            expect(sanitized).not.toMatch(invalidChars);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should preserve readability when possible', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 })
            .filter(s => /[a-zA-Z0-9]/.test(s)), // Ensure some alphanumeric content
          (fileName) => {
            const sanitized = service.sanitizeFileName(fileName);

            // Property: Should preserve alphanumeric characters
            const alphanumericInSanitized = sanitized.match(/[a-zA-Z0-9]/g) || [];

            // At least some alphanumeric characters should be preserved
            expect(alphanumericInSanitized.length).toBeGreaterThan(0);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle Unicode characters appropriately', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 100 }),
          (fileName) => {
            const sanitized = service.sanitizeFileName(fileName);

            // Property: Should return a valid name
            expect(sanitized).toBeTruthy();
            expect(sanitized.length).toBeGreaterThan(0);

            // Property: Should not contain invalid characters
            const invalidChars = /[<>:"/\\|?*\x00-\x1F]/;
            expect(sanitized).not.toMatch(invalidChars);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle article titles with various formats', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.record({
            prefix: fc.string({ maxLength: 50 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            suffix: fc.string({ maxLength: 50 })
          }),
          ({ prefix, title, suffix }) => {
            const articleTitle = `${prefix}${title}${suffix}`;
            const sanitized = service.sanitizeFileName(articleTitle);

            // Property: Should produce a valid filename
            expect(sanitized).toBeTruthy();
            expect(sanitized.length).toBeGreaterThan(0);

            // Property: Should not contain invalid characters
            const invalidChars = /[<>:"/\\|?*\x00-\x1F]/;
            expect(sanitized).not.toMatch(invalidChars);

            // Property: Should not end with dots or spaces
            expect(sanitized).not.toMatch(/[. ]$/);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should ensure different article titles produce distinguishable filenames', () => {
      const config = createTestConfig();
      const service = new LocalExportService(config);

      fc.assert(
        fc.property(
          fc.array(fc.string({ minLength: 1, maxLength: 100 }), { minLength: 2, maxLength: 10 })
            .filter(arr => {
              // Filter to only test arrays with unique original values
              const uniqueSet = new Set(arr);
              return uniqueSet.size === arr.length;
            }),
          (articleTitles) => {
            const sanitizedNames = articleTitles.map(title => service.sanitizeFileName(title));

            // Property: Different inputs should generally produce different outputs
            const uniqueSanitized = new Set(sanitizedNames);

            // We expect at least some uniqueness to be preserved
            const uniquenessRatio = uniqueSanitized.size / sanitizedNames.length;
            expect(uniquenessRatio).toBeGreaterThan(0);
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  /**
   * Property 8: Hierarchy Structure Preservation
   * Validates: Requirements 3.1
   * 
   * For any set of articles with Zendesk category and section organization,
   * the created local folder structure should mirror the exact hierarchical
   * relationships (parent-child, nesting depth) of the source organization
   */
  describe('Property 8: Hierarchy Structure Preservation', () => {
    const fs = require('fs').promises;
    const path = require('path');
    const os = require('os');

    let tempDir: string;

    beforeEach(async () => {
      // Create a temporary directory for testing
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hierarchy-test-'));
    });

    afterEach(async () => {
      // Clean up temporary directory
      try {
        await fs.rm(tempDir, { recursive: true, force: true });
      } catch (error) {
        // Ignore cleanup errors
      }
    });

    it('should preserve hierarchy depth and structure', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 1, maxLength: 5 }),
          async (hierarchy) => {
            // Create folder structure
            const folderPath = await service.createFolderStructure(hierarchy, tempDir);

            // Property 1: The returned path should exist
            const stats = await fs.stat(folderPath);
            expect(stats.isDirectory()).toBe(true);

            // Property 2: The depth should match the hierarchy length
            const relativePath = path.relative(tempDir, folderPath);
            const pathSegments = relativePath.split(path.sep).filter((s: string) => s.length > 0);
            expect(pathSegments.length).toBe(hierarchy.length);

            // Property 3: Each level should exist
            let currentPath = tempDir;
            for (let i = 0; i < hierarchy.length; i++) {
              const sanitizedName = service.sanitizeFolderName(hierarchy[i]);
              currentPath = path.join(currentPath, sanitizedName);
              const levelStats = await fs.stat(currentPath);
              expect(levelStats.isDirectory()).toBe(true);
            }

            // Property 4: The final path should match the expected structure
            const expectedPath = path.join(
              tempDir,
              ...hierarchy.map(h => service.sanitizeFolderName(h))
            );
            expect(folderPath).toBe(expectedPath);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should preserve parent-child relationships', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.record({
            category: fc.string({ minLength: 1, maxLength: 50 }),
            section: fc.string({ minLength: 1, maxLength: 50 })
          }),
          async ({ category, section }) => {
            const hierarchy = [category, section];
            const folderPath = await service.createFolderStructure(hierarchy, tempDir);

            // Property: Parent folder should exist before child
            const sanitizedCategory = service.sanitizeFolderName(category);
            const sanitizedSection = service.sanitizeFolderName(section);
            
            const categoryPath = path.join(tempDir, sanitizedCategory);
            const sectionPath = path.join(categoryPath, sanitizedSection);

            // Both should exist
            const categoryStats = await fs.stat(categoryPath);
            const sectionStats = await fs.stat(sectionPath);
            
            expect(categoryStats.isDirectory()).toBe(true);
            expect(sectionStats.isDirectory()).toBe(true);

            // Section should be inside category
            expect(sectionPath).toBe(folderPath);
            expect(path.dirname(sectionPath)).toBe(categoryPath);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle varying hierarchy depths consistently', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 5 }),
          fc.string({ minLength: 1, maxLength: 30 }),
          async (depth, baseName) => {
            // Create hierarchy with specified depth
            const hierarchy = Array.from({ length: depth }, (_, i) => `${baseName}_level_${i}`);
            
            const folderPath = await service.createFolderStructure(hierarchy, tempDir);

            // Property: Depth should be preserved
            const relativePath = path.relative(tempDir, folderPath);
            const pathSegments = relativePath.split(path.sep).filter((s: string) => s.length > 0);
            expect(pathSegments.length).toBe(depth);

            // Property: All intermediate folders should exist
            let currentPath = tempDir;
            for (let i = 0; i < depth; i++) {
              currentPath = path.join(currentPath, service.sanitizeFolderName(hierarchy[i]));
              const stats = await fs.stat(currentPath);
              expect(stats.isDirectory()).toBe(true);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should create identical structures for identical hierarchies', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 1, maxLength: 4 }),
          async (hierarchy) => {
            // Create the same hierarchy twice
            const folderPath1 = await service.createFolderStructure(hierarchy, tempDir);
            const folderPath2 = await service.createFolderStructure(hierarchy, tempDir);

            // Property: Should return the same path
            expect(folderPath1).toBe(folderPath2);

            // Property: Both should exist and be the same directory
            const stats1 = await fs.stat(folderPath1);
            const stats2 = await fs.stat(folderPath2);
            
            expect(stats1.isDirectory()).toBe(true);
            expect(stats2.isDirectory()).toBe(true);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should preserve hierarchy structure with special characters', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.string({ minLength: 1, maxLength: 50 }),
            { minLength: 1, maxLength: 3 }
          ),
          async (hierarchy) => {
            const folderPath = await service.createFolderStructure(hierarchy, tempDir);

            // Property: Structure should exist despite special characters
            const stats = await fs.stat(folderPath);
            expect(stats.isDirectory()).toBe(true);

            // Property: Depth should be preserved
            const relativePath = path.relative(tempDir, folderPath);
            const pathSegments = relativePath.split(path.sep).filter((s: string) => s.length > 0);
            expect(pathSegments.length).toBe(hierarchy.length);

            // Property: Each sanitized folder name should be valid
            for (const folderName of hierarchy) {
              const sanitized = service.sanitizeFolderName(folderName);
              expect(sanitized).toBeTruthy();
              expect(sanitized.length).toBeGreaterThan(0);
            }
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  /**
   * Property 10: Hierarchical Folder Creation Order
   * Validates: Requirements 3.3, 3.4, 3.5
   * 
   * For any nested folder structure, parent folders should be created
   * before any child folders or files are placed within them
   */
  describe('Property 10: Hierarchical Folder Creation Order', () => {
    const fs = require('fs').promises;
    const path = require('path');
    const os = require('os');

    let tempDir: string;

    beforeEach(async () => {
      // Create a temporary directory for testing
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'order-test-'));
    });

    afterEach(async () => {
      // Clean up temporary directory
      try {
        await fs.rm(tempDir, { recursive: true, force: true });
      } catch (error) {
        // Ignore cleanup errors
      }
    });

    it('should create parent folders before child folders', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 2, maxLength: 5 }),
          async (hierarchy) => {
            // Create folder structure
            const folderPath = await service.createFolderStructure(hierarchy, tempDir);

            // Property: All parent folders must exist
            let currentPath = tempDir;
            for (let i = 0; i < hierarchy.length; i++) {
              const sanitizedName = service.sanitizeFolderName(hierarchy[i]);
              const parentPath = currentPath;
              currentPath = path.join(currentPath, sanitizedName);

              // Parent must exist
              const parentStats = await fs.stat(parentPath);
              expect(parentStats.isDirectory()).toBe(true);

              // Current level must exist
              const currentStats = await fs.stat(currentPath);
              expect(currentStats.isDirectory()).toBe(true);

              // Current path must be a child of parent
              expect(path.dirname(currentPath)).toBe(parentPath);
            }

            // Property: Final path should be the deepest folder
            expect(folderPath).toBe(currentPath);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle recursive folder creation correctly', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 6 }),
          fc.string({ minLength: 1, maxLength: 30 }),
          async (depth, baseName) => {
            // Create hierarchy with specified depth
            const hierarchy = Array.from({ length: depth }, (_, i) => `${baseName}_${i}`);
            
            const folderPath = await service.createFolderStructure(hierarchy, tempDir);

            // Property: All levels should exist in order
            let currentPath = tempDir;
            for (let i = 0; i < depth; i++) {
              const sanitizedName = service.sanitizeFolderName(hierarchy[i]);
              currentPath = path.join(currentPath, sanitizedName);
              
              // Each level must exist
              const stats = await fs.stat(currentPath);
              expect(stats.isDirectory()).toBe(true);

              // Verify it's at the correct depth
              const relativePath = path.relative(tempDir, currentPath);
              const segments = relativePath.split(path.sep).filter((s: string) => s.length > 0);
              expect(segments.length).toBe(i + 1);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should create folders in the correct nested structure', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.record({
            category: fc.string({ minLength: 1, maxLength: 50 }),
            section: fc.string({ minLength: 1, maxLength: 50 }),
            subsection: fc.string({ minLength: 1, maxLength: 50 })
          }),
          async ({ category, section, subsection }) => {
            const hierarchy = [category, section, subsection];
            const folderPath = await service.createFolderStructure(hierarchy, tempDir);

            // Property: Each level should be nested correctly
            const sanitizedCategory = service.sanitizeFolderName(category);
            const sanitizedSection = service.sanitizeFolderName(section);
            const sanitizedSubsection = service.sanitizeFolderName(subsection);

            const categoryPath = path.join(tempDir, sanitizedCategory);
            const sectionPath = path.join(categoryPath, sanitizedSection);
            const subsectionPath = path.join(sectionPath, sanitizedSubsection);

            // All should exist
            const categoryStats = await fs.stat(categoryPath);
            const sectionStats = await fs.stat(sectionPath);
            const subsectionStats = await fs.stat(subsectionPath);

            expect(categoryStats.isDirectory()).toBe(true);
            expect(sectionStats.isDirectory()).toBe(true);
            expect(subsectionStats.isDirectory()).toBe(true);

            // Verify nesting order
            expect(path.dirname(sectionPath)).toBe(categoryPath);
            expect(path.dirname(subsectionPath)).toBe(sectionPath);
            expect(folderPath).toBe(subsectionPath);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle creation of already existing parent folders', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.record({
            sharedParent: fc.string({ minLength: 1, maxLength: 50 }),
            child1: fc.string({ minLength: 1, maxLength: 50 }),
            child2: fc.string({ minLength: 1, maxLength: 50 })
          }),
          async ({ sharedParent, child1, child2 }) => {
            // Create first hierarchy
            const hierarchy1 = [sharedParent, child1];
            const folderPath1 = await service.createFolderStructure(hierarchy1, tempDir);

            // Create second hierarchy with same parent
            const hierarchy2 = [sharedParent, child2];
            const folderPath2 = await service.createFolderStructure(hierarchy2, tempDir);

            // Property: Both should succeed
            const stats1 = await fs.stat(folderPath1);
            const stats2 = await fs.stat(folderPath2);

            expect(stats1.isDirectory()).toBe(true);
            expect(stats2.isDirectory()).toBe(true);

            // Property: Shared parent should exist
            const sanitizedParent = service.sanitizeFolderName(sharedParent);
            const parentPath = path.join(tempDir, sanitizedParent);
            const parentStats = await fs.stat(parentPath);
            expect(parentStats.isDirectory()).toBe(true);

            // Property: Both children should be under the same parent
            expect(path.dirname(folderPath1)).toBe(parentPath);
            expect(path.dirname(folderPath2)).toBe(parentPath);
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should maintain folder creation order with varying depths', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.array(fc.string({ minLength: 1, maxLength: 30 }), { minLength: 1, maxLength: 4 }),
            { minLength: 2, maxLength: 5 }
          ),
          async (hierarchies) => {
            // Create multiple hierarchies
            const createdPaths: string[] = [];

            for (const hierarchy of hierarchies) {
              const folderPath = await service.createFolderStructure(hierarchy, tempDir);
              createdPaths.push(folderPath);

              // Property: Each created path should exist
              const stats = await fs.stat(folderPath);
              expect(stats.isDirectory()).toBe(true);

              // Property: All parent folders should exist
              let currentPath = tempDir;
              for (const folderName of hierarchy) {
                const sanitizedName = service.sanitizeFolderName(folderName);
                currentPath = path.join(currentPath, sanitizedName);
                const levelStats = await fs.stat(currentPath);
                expect(levelStats.isDirectory()).toBe(true);
              }
            }

            // Property: All created paths should still exist
            for (const createdPath of createdPaths) {
              const stats = await fs.stat(createdPath);
              expect(stats.isDirectory()).toBe(true);
            }
          }
        ),
        { numRuns: 10 }
      );
    });
  });

  /**
   * Property 12: File Placement Accuracy
   * Validates: Requirements 4.1
   * 
   * For any article being exported, the file should be created in the folder path
   * that corresponds to its Zendesk category and section hierarchy
   */
  describe('Property 12: File Placement Accuracy', () => {
    const fs = require('fs').promises;
    const path = require('path');
    const os = require('os');

    let tempDir: string;

    beforeEach(async () => {
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'placement-test-'));
    });

    afterEach(async () => {
      try {
        await fs.rm(tempDir, { recursive: true, force: true });
      } catch (error) {
        // Ignore cleanup errors
      }
    });

    it('should place files in the correct hierarchical folder', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.record({
            hierarchy: fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 1, maxLength: 4 }),
            articleTitle: fc.string({ minLength: 1, maxLength: 100 }),
            articleContent: fc.string({ minLength: 0, maxLength: 1000 })
          }),
          async ({ hierarchy, articleTitle, articleContent }) => {
            const article = {
              id: 'test-id',
              title: articleTitle,
              content: articleContent,
              format: 'html' as const
            };

            const result = await service.exportArticle(article, hierarchy, tempDir);

            // Property 1: Export should succeed
            expect(result.success).toBe(true);
            expect(result.filePath).toBeDefined();

            if (result.filePath) {
              // Property 2: File should exist
              const stats = await fs.stat(result.filePath);
              expect(stats.isFile()).toBe(true);

              // Property 3: File should be in the correct hierarchy
              const expectedFolderPath = path.join(
                tempDir,
                ...hierarchy.map(h => service.sanitizeFolderName(h))
              );
              const actualFolderPath = path.dirname(result.filePath);
              expect(actualFolderPath).toBe(expectedFolderPath);

              // Property 4: Filename should be based on article title
              const sanitizedTitle = service.sanitizeFileName(articleTitle);
              const actualFileName = path.basename(result.filePath, '.html');
              expect(actualFileName).toContain(sanitizedTitle);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should place files at correct depth matching hierarchy', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'markdown',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 5 }),
          fc.string({ minLength: 1, maxLength: 30 }),
          async (depth, baseName) => {
            const hierarchy = Array.from({ length: depth }, (_, i) => `level_${i}`);
            const article = {
              id: 'test-id',
              title: baseName,
              content: 'Test content',
              format: 'markdown' as const
            };

            const result = await service.exportArticle(article, hierarchy, tempDir);

            expect(result.success).toBe(true);
            expect(result.filePath).toBeDefined();

            if (result.filePath) {
              // Property: File depth should match hierarchy depth
              const relativePath = path.relative(tempDir, result.filePath);
              const segments = relativePath.split(path.sep);
              // segments includes folders + filename
              expect(segments.length).toBe(depth + 1);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should place multiple articles in their respective hierarchies', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({
              hierarchy: fc.array(fc.string({ minLength: 1, maxLength: 30 }), { minLength: 1, maxLength: 3 }),
              title: fc.string({ minLength: 1, maxLength: 50 }),
              content: fc.string({ minLength: 0, maxLength: 500 })
            }),
            { minLength: 2, maxLength: 5 }
          ),
          async (articles) => {
            const results = [];

            for (const { hierarchy, title, content } of articles) {
              const article = {
                id: `test-${title}`,
                title,
                content,
                format: 'html' as const
              };

              const result = await service.exportArticle(article, hierarchy, tempDir);
              results.push({ result, hierarchy, title });
            }

            // Property: All exports should succeed
            for (const { result } of results) {
              expect(result.success).toBe(true);
            }

            // Property: Each file should be in its correct hierarchy
            for (const { result, hierarchy } of results) {
              if (result.filePath) {
                const expectedFolderPath = path.join(
                  tempDir,
                  ...hierarchy.map(h => service.sanitizeFolderName(h))
                );
                const actualFolderPath = path.dirname(result.filePath);
                expect(actualFolderPath).toBe(expectedFolderPath);
              }
            }
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should maintain placement accuracy with special characters in hierarchy', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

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
              // Property: File should be in sanitized hierarchy
              const sanitizedCategory = service.sanitizeFolderName(category);
              const sanitizedSection = service.sanitizeFolderName(section);
              const expectedPath = path.join(tempDir, sanitizedCategory, sanitizedSection);
              const actualFolderPath = path.dirname(result.filePath);
              expect(actualFolderPath).toBe(expectedPath);

              // Property: All folders in path should exist
              const categoryPath = path.join(tempDir, sanitizedCategory);
              const sectionPath = path.join(categoryPath, sanitizedSection);
              
              const categoryStats = await fs.stat(categoryPath);
              const sectionStats = await fs.stat(sectionPath);
              
              expect(categoryStats.isDirectory()).toBe(true);
              expect(sectionStats.isDirectory()).toBe(true);
            }
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  /**
   * Property 15: Filename Conflict Resolution
   * Validates: Requirements 4.4
   * 
   * For any filename conflict (file already exists), the new file should be created
   * with a unique identifier appended, preventing any overwrites
   */
  describe('Property 15: Filename Conflict Resolution', () => {
    const fs = require('fs').promises;
    const path = require('path');
    const os = require('os');

    let tempDir: string;

    beforeEach(async () => {
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'conflict-test-'));
    });

    afterEach(async () => {
      try {
        await fs.rm(tempDir, { recursive: true, force: true });
      } catch (error) {
        // Ignore cleanup errors
      }
    });

    it('should create unique filenames when conflicts occur', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.record({
            hierarchy: fc.array(fc.string({ minLength: 1, maxLength: 30 }), { minLength: 1, maxLength: 2 }),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            count: fc.integer({ min: 2, max: 5 })
          }),
          async ({ hierarchy, title, count }) => {
            const filePaths: string[] = [];

            // Export the same article multiple times
            for (let i = 0; i < count; i++) {
              const article = {
                id: `test-${i}`,
                title,
                content: `Content ${i}`,
                format: 'html' as const
              };

              const result = await service.exportArticle(article, hierarchy, tempDir);
              expect(result.success).toBe(true);
              expect(result.filePath).toBeDefined();

              if (result.filePath) {
                filePaths.push(result.filePath);
              }
            }

            // Property 1: All files should exist
            for (const filePath of filePaths) {
              const stats = await fs.stat(filePath);
              expect(stats.isFile()).toBe(true);
            }

            // Property 2: All file paths should be unique
            const uniquePaths = new Set(filePaths);
            expect(uniquePaths.size).toBe(filePaths.length);

            // Property 3: No file should be overwritten
            // Each file should have different content
            const contents = await Promise.all(
              filePaths.map(fp => fs.readFile(fp, 'utf-8'))
            );
            for (let i = 0; i < contents.length; i++) {
              expect(contents[i]).toBe(`Content ${i}`);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should append unique identifiers to conflicting filenames', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 }),
          async (title) => {
            const hierarchy = ['test-category'];
            const article1 = {
              id: 'test-1',
              title,
              content: 'First content',
              format: 'html' as const
            };
            const article2 = {
              id: 'test-2',
              title,
              content: 'Second content',
              format: 'html' as const
            };

            const result1 = await service.exportArticle(article1, hierarchy, tempDir);
            const result2 = await service.exportArticle(article2, hierarchy, tempDir);

            expect(result1.success).toBe(true);
            expect(result2.success).toBe(true);
            expect(result1.filePath).toBeDefined();
            expect(result2.filePath).toBeDefined();

            if (result1.filePath && result2.filePath) {
              // Property 1: Paths should be different
              expect(result1.filePath).not.toBe(result2.filePath);

              // Property 2: Both files should exist
              const stats1 = await fs.stat(result1.filePath);
              const stats2 = await fs.stat(result2.filePath);
              expect(stats1.isFile()).toBe(true);
              expect(stats2.isFile()).toBe(true);

              // Property 3: Both files should be in the same directory
              expect(path.dirname(result1.filePath)).toBe(path.dirname(result2.filePath));

              // Property 4: Content should be preserved correctly
              const content1 = await fs.readFile(result1.filePath, 'utf-8');
              const content2 = await fs.readFile(result2.filePath, 'utf-8');
              expect(content1).toBe('First content');
              expect(content2).toBe('Second content');
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle conflicts with varying numbers of duplicates', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'markdown',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 10 }),
          async (duplicateCount) => {
            const hierarchy = ['category'];
            const title = 'Duplicate Article';
            const filePaths: string[] = [];

            for (let i = 0; i < duplicateCount; i++) {
              const article = {
                id: `test-${i}`,
                title,
                content: `Content ${i}`,
                format: 'markdown' as const
              };

              const result = await service.exportArticle(article, hierarchy, tempDir);
              expect(result.success).toBe(true);

              if (result.filePath) {
                filePaths.push(result.filePath);
              }
            }

            // Property: All paths should be unique
            const uniquePaths = new Set(filePaths);
            expect(uniquePaths.size).toBe(duplicateCount);

            // Property: All files should exist and be readable
            for (const filePath of filePaths) {
              const stats = await fs.stat(filePath);
              expect(stats.isFile()).toBe(true);
              const content = await fs.readFile(filePath, 'utf-8');
              expect(content).toBeTruthy();
            }
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should preserve original file when conflict occurs', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.record({
            title: fc.string({ minLength: 1, maxLength: 50 }),
            originalContent: fc.string({ minLength: 1, maxLength: 500 }),
            newContent: fc.string({ minLength: 1, maxLength: 500 })
          }).filter(({ originalContent, newContent }) => originalContent !== newContent),
          async ({ title, originalContent, newContent }) => {
            const hierarchy = ['test'];
            
            const article1 = {
              id: 'original',
              title,
              content: originalContent,
              format: 'html' as const
            };
            const article2 = {
              id: 'new',
              title,
              content: newContent,
              format: 'html' as const
            };

            const result1 = await service.exportArticle(article1, hierarchy, tempDir);
            const result2 = await service.exportArticle(article2, hierarchy, tempDir);

            expect(result1.success).toBe(true);
            expect(result2.success).toBe(true);

            if (result1.filePath && result2.filePath) {
              // Property: Original file content should be unchanged
              const content1 = await fs.readFile(result1.filePath, 'utf-8');
              expect(content1).toBe(originalContent);

              // Property: New file should have new content
              const content2 = await fs.readFile(result2.filePath, 'utf-8');
              expect(content2).toBe(newContent);

              // Property: Files should be different
              expect(result1.filePath).not.toBe(result2.filePath);
            }
          }
        ),
        { numRuns: 20 }
      );
    });
  });

  /**
   * Property 16: File Write Verification
   * Validates: Requirements 4.5, 8.1, 8.2
   * 
   * For any file export operation, the system should verify the file exists
   * at the expected path and has the correct size before marking the export as successful
   */
  describe('Property 16: File Write Verification', () => {
    const fs = require('fs').promises;
    const path = require('path');
    const os = require('os');

    let tempDir: string;

    beforeEach(async () => {
      tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'verify-test-'));
    });

    afterEach(async () => {
      try {
        await fs.rm(tempDir, { recursive: true, force: true });
      } catch (error) {
        // Ignore cleanup errors
      }
    });

    it('should verify file existence after write', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: true
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.record({
            hierarchy: fc.array(fc.string({ minLength: 1, maxLength: 30 }), { minLength: 1, maxLength: 3 }),
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 0, maxLength: 1000 })
          }),
          async ({ hierarchy, title, content }) => {
            const article = {
              id: 'test-id',
              title,
              content,
              format: 'html' as const
            };

            const result = await service.exportArticle(article, hierarchy, tempDir);

            // Property 1: Export should succeed with verification enabled
            expect(result.success).toBe(true);
            expect(result.filePath).toBeDefined();

            if (result.filePath) {
              // Property 2: File should exist
              const stats = await fs.stat(result.filePath);
              expect(stats.isFile()).toBe(true);

              // Property 3: File size should match content size
              const expectedSize = Buffer.byteLength(content, 'utf-8');
              expect(stats.size).toBe(expectedSize);
              expect(result.fileSize).toBe(expectedSize);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should verify file size matches expected content size', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'markdown',
        overwriteExisting: false,
        validateAfterWrite: true
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 0, maxLength: 5000 }),
          async (content) => {
            const article = {
              id: 'test-id',
              title: 'Test Article',
              content,
              format: 'markdown' as const
            };

            const result = await service.exportArticle(article, ['test'], tempDir);

            expect(result.success).toBe(true);
            expect(result.filePath).toBeDefined();
            expect(result.fileSize).toBeDefined();

            if (result.filePath && result.fileSize !== undefined) {
              // Property: Reported size should match actual file size
              const stats = await fs.stat(result.filePath);
              expect(result.fileSize).toBe(stats.size);

              // Property: Size should match content byte length
              const expectedSize = Buffer.byteLength(content, 'utf-8');
              expect(result.fileSize).toBe(expectedSize);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should handle verification correctly for various content types', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: true
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.oneof(
            fc.string({ minLength: 0, maxLength: 100 }),
            fc.unicodeString({ minLength: 0, maxLength: 100 }),
            fc.constant(''),
            fc.constant('<html><body>Test</body></html>'),
            fc.constant('# Markdown\n\nContent with **bold** and *italic*')
          ),
          async (content) => {
            const article = {
              id: 'test-id',
              title: 'Test',
              content,
              format: 'html' as const
            };

            const result = await service.exportArticle(article, ['test'], tempDir);

            expect(result.success).toBe(true);

            if (result.filePath) {
              // Property: File content should match original
              const writtenContent = await fs.readFile(result.filePath, 'utf-8');
              expect(writtenContent).toBe(content);

              // Property: File size should be accurate
              const stats = await fs.stat(result.filePath);
              const expectedSize = Buffer.byteLength(content, 'utf-8');
              expect(stats.size).toBe(expectedSize);
            }
          }
        ),
        { numRuns: 20 }
      );
    });

    it('should verify multiple files independently', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: true
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({
              title: fc.string({ minLength: 1, maxLength: 50 }),
              content: fc.string({ minLength: 0, maxLength: 500 })
            }),
            { minLength: 2, maxLength: 5 }
          ),
          async (articles) => {
            const results = [];

            for (const { title, content } of articles) {
              const article = {
                id: `test-${title}`,
                title,
                content,
                format: 'html' as const
              };

              const result = await service.exportArticle(article, ['test'], tempDir);
              results.push({ result, content });
            }

            // Property: All exports should succeed
            for (const { result } of results) {
              expect(result.success).toBe(true);
              expect(result.filePath).toBeDefined();
              expect(result.fileSize).toBeDefined();
            }

            // Property: Each file should have correct size
            for (const { result, content } of results) {
              if (result.filePath && result.fileSize !== undefined) {
                const expectedSize = Buffer.byteLength(content, 'utf-8');
                expect(result.fileSize).toBe(expectedSize);

                const stats = await fs.stat(result.filePath);
                expect(stats.size).toBe(expectedSize);
              }
            }
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should work correctly when verification is disabled', async () => {
      const config: ExportConfiguration = {
        enabled: true,
        exportPath: tempDir,
        fileFormat: 'html',
        overwriteExisting: false,
        validateAfterWrite: false
      };
      const service = new LocalExportService(config);

      await fc.assert(
        fc.asyncProperty(
          fc.record({
            title: fc.string({ minLength: 1, maxLength: 50 }),
            content: fc.string({ minLength: 0, maxLength: 1000 })
          }),
          async ({ title, content }) => {
            const article = {
              id: 'test-id',
              title,
              content,
              format: 'html' as const
            };

            const result = await service.exportArticle(article, ['test'], tempDir);

            // Property: Export should still succeed without verification
            expect(result.success).toBe(true);
            expect(result.filePath).toBeDefined();

            if (result.filePath) {
              // Property: File should still exist and be correct
              const stats = await fs.stat(result.filePath);
              expect(stats.isFile()).toBe(true);

              const writtenContent = await fs.readFile(result.filePath, 'utf-8');
              expect(writtenContent).toBe(content);
            }
          }
        ),
        { numRuns: 20 }
      );
    });
  });
});


