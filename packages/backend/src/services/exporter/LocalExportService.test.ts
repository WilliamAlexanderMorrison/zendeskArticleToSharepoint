import { LocalExportService, ExportConfiguration } from './LocalExportService';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('LocalExportService', () => {
  let testDir: string;
  let service: LocalExportService;
  let config: ExportConfiguration;

  beforeEach(async () => {
    // Create a temporary test directory
    testDir = path.join(os.tmpdir(), `test-export-${Date.now()}`);
    await fs.mkdir(testDir, { recursive: true });

    config = {
      enabled: true,
      exportPath: testDir,
      fileFormat: 'html',
      overwriteExisting: false,
      validateAfterWrite: true
    };

    service = new LocalExportService(config);
  });

  afterEach(async () => {
    // Clean up test directory
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('sanitizeFileName', () => {
    it('should remove invalid characters', () => {
      const result = service.sanitizeFileName('test<>:"/\\|?*file');
      expect(result).toBe('test_________file');
      expect(result).not.toMatch(/[<>:"/\\|?*]/);
    });

    it('should handle Windows reserved names', () => {
      expect(service.sanitizeFileName('CON')).toBe('_CON');
      expect(service.sanitizeFileName('PRN')).toBe('_PRN');
      expect(service.sanitizeFileName('AUX')).toBe('_AUX');
      expect(service.sanitizeFileName('NUL')).toBe('_NUL');
      expect(service.sanitizeFileName('COM1')).toBe('_COM1');
      expect(service.sanitizeFileName('LPT1')).toBe('_LPT1');
    });

    it('should remove trailing dots and spaces', () => {
      expect(service.sanitizeFileName('test...')).toBe('test');
      expect(service.sanitizeFileName('test   ')).toBe('test');
      expect(service.sanitizeFileName('test. . ')).toBe('test');
    });

    it('should handle empty or whitespace-only names', () => {
      expect(service.sanitizeFileName('')).toBe('untitled');
      expect(service.sanitizeFileName('   ')).toBe('untitled');
    });

    it('should limit length to 255 characters', () => {
      const longName = 'a'.repeat(300);
      const result = service.sanitizeFileName(longName);
      expect(result.length).toBe(255);
    });

    it('should handle names that become empty after sanitization', () => {
      // Names with only invalid characters will be replaced with underscores
      // and won't become "untitled" unless they're truly empty after sanitization
      const result1 = service.sanitizeFileName('<<<>>>');
      expect(result1).toBe('______');
      expect(result1.length).toBeGreaterThan(0);
      
      const result2 = service.sanitizeFileName('***');
      expect(result2).toBe('___');
      expect(result2.length).toBeGreaterThan(0);
    });
  });

  describe('sanitizeFolderName', () => {
    it('should use the same logic as sanitizeFileName', () => {
      const testName = 'test<>folder';
      expect(service.sanitizeFolderName(testName)).toBe(service.sanitizeFileName(testName));
    });
  });

  describe('createFolderStructure', () => {
    it('should create nested folders', async () => {
      const hierarchy = ['Category1', 'Section1'];
      const result = await service.createFolderStructure(hierarchy, testDir);

      expect(result).toBe(path.join(testDir, 'Category1', 'Section1'));

      // Verify folders exist
      const stats = await fs.stat(result);
      expect(stats.isDirectory()).toBe(true);
    });

    it('should sanitize folder names in hierarchy', async () => {
      const hierarchy = ['Category<1>', 'Section:2'];
      const result = await service.createFolderStructure(hierarchy, testDir);

      expect(result).toBe(path.join(testDir, 'Category_1_', 'Section_2'));

      // Verify folders exist
      const stats = await fs.stat(result);
      expect(stats.isDirectory()).toBe(true);
    });

    it('should handle empty hierarchy', async () => {
      const result = await service.createFolderStructure([], testDir);
      expect(result).toBe(testDir);
    });
  });

  describe('handleFileConflict', () => {
    it('should return original path if file does not exist', async () => {
      const filePath = path.join(testDir, 'test.html');
      const result = await service.handleFileConflict(filePath);
      expect(result).toBe(filePath);
    });

    it('should append counter if file exists', async () => {
      const filePath = path.join(testDir, 'test.html');

      // Create the original file
      await fs.writeFile(filePath, 'content', 'utf-8');

      const result = await service.handleFileConflict(filePath);
      expect(result).toBe(path.join(testDir, 'test_1.html'));
    });

    it('should increment counter for multiple conflicts', async () => {
      const filePath = path.join(testDir, 'test.html');

      // Create multiple files
      await fs.writeFile(filePath, 'content', 'utf-8');
      await fs.writeFile(path.join(testDir, 'test_1.html'), 'content', 'utf-8');
      await fs.writeFile(path.join(testDir, 'test_2.html'), 'content', 'utf-8');

      const result = await service.handleFileConflict(filePath);
      expect(result).toBe(path.join(testDir, 'test_3.html'));
    });
  });

  describe('verifyFileWrite', () => {
    it('should return true if file exists with correct size', async () => {
      const filePath = path.join(testDir, 'test.html');
      const content = 'test content';
      await fs.writeFile(filePath, content, 'utf-8');

      const result = await service.verifyFileWrite(filePath, Buffer.byteLength(content, 'utf-8'));
      expect(result).toBe(true);
    });

    it('should return false if file does not exist', async () => {
      const filePath = path.join(testDir, 'nonexistent.html');
      const result = await service.verifyFileWrite(filePath, 100);
      expect(result).toBe(false);
    });

    it('should return false if file size does not match', async () => {
      const filePath = path.join(testDir, 'test.html');
      await fs.writeFile(filePath, 'test', 'utf-8');

      const result = await service.verifyFileWrite(filePath, 100);
      expect(result).toBe(false);
    });
  });

  describe('validateExportPath', () => {
    it('should validate existing writable directory', async () => {
      const result = await service.validateExportPath(testDir);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail for non-existent directory', async () => {
      const nonExistentPath = path.join(testDir, 'nonexistent');
      const result = await service.validateExportPath(nonExistentPath);
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain('does not exist');
    });

    it('should fail for file instead of directory', async () => {
      const filePath = path.join(testDir, 'test.txt');
      await fs.writeFile(filePath, 'test', 'utf-8');

      const result = await service.validateExportPath(filePath);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Export path must be a directory');
    });
  });

  describe('exportArticle', () => {
    it('should export article successfully', async () => {
      const article = {
        id: '1',
        title: 'Test Article',
        content: '<h1>Test Content</h1>',
        format: 'html' as const
      };

      const result = await service.exportArticle(article, ['Category', 'Section']);

      expect(result.success).toBe(true);
      expect(result.filePath).toBeDefined();
      expect(result.fileSize).toBeGreaterThan(0);

      // Verify file exists
      if (result.filePath) {
        const content = await fs.readFile(result.filePath, 'utf-8');
        expect(content).toBe(article.content);
      }
    });

    it('should handle file conflicts when overwrite is disabled', async () => {
      const article = {
        id: '1',
        title: 'Test Article',
        content: '<h1>Test Content</h1>',
        format: 'html' as const
      };

      // Export first time
      const result1 = await service.exportArticle(article, ['Category']);
      expect(result1.success).toBe(true);

      // Export second time with same title
      const result2 = await service.exportArticle(article, ['Category']);
      expect(result2.success).toBe(true);
      expect(result2.filePath).not.toBe(result1.filePath);
      expect(result2.filePath).toContain('_1');
    });

    it('should sanitize article title for filename', async () => {
      const article = {
        id: '1',
        title: 'Test<>Article:With|Invalid*Chars',
        content: '<h1>Test Content</h1>',
        format: 'html' as const
      };

      const result = await service.exportArticle(article, []);

      expect(result.success).toBe(true);
      expect(result.filePath).toBeDefined();
      if (result.filePath) {
        const fileName = path.basename(result.filePath);
        expect(fileName).not.toMatch(/[<>:|*]/);
      }
    });

    it('should use correct file extension based on format', async () => {
      const htmlArticle = {
        id: '1',
        title: 'HTML Article',
        content: '<h1>HTML Content</h1>',
        format: 'html' as const
      };

      const mdArticle = {
        id: '2',
        title: 'Markdown Article',
        content: '# Markdown Content',
        format: 'markdown' as const
      };

      const htmlResult = await service.exportArticle(htmlArticle, []);
      const mdResult = await service.exportArticle(mdArticle, []);

      expect(htmlResult.filePath).toMatch(/\.html$/);
      expect(mdResult.filePath).toMatch(/\.md$/);
    });
  });

  describe('configuration management', () => {
    it('should update configuration', () => {
      service.updateConfig({ overwriteExisting: true });
      const config = service.getConfig();
      expect(config.overwriteExisting).toBe(true);
    });

    it('should get current configuration', () => {
      const config = service.getConfig();
      expect(config.exportPath).toBe(testDir);
      expect(config.fileFormat).toBe('html');
    });
  });

  describe('folder creation error handling', () => {
    it('should handle permission errors gracefully', async () => {
      // Test with an invalid base path that contains null bytes
      // This will cause a system error that can't be recovered
      const invalidBasePath = 'C:\x00invalid';
      
      const article = {
        id: '1',
        title: 'Test Article',
        content: '<h1>Test</h1>',
        format: 'html' as const
      };

      const result = await service.exportArticle(article, ['Category'], invalidBasePath);
      
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error?.code).toBeTruthy();
    });

    it('should handle invalid path characters in base path', async () => {
      // Test with path containing null bytes (invalid on all systems)
      const invalidPath = testDir + '\x00invalid';
      
      const article = {
        id: '1',
        title: 'Test Article',
        content: '<h1>Test</h1>',
        format: 'html' as const
      };

      const result = await service.exportArticle(article, ['Category'], invalidPath);
      
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should continue processing after folder creation error', async () => {
      // This test verifies that errors are isolated per article
      const article1 = {
        id: '1',
        title: 'Article 1',
        content: '<h1>Content 1</h1>',
        format: 'html' as const
      };

      const article2 = {
        id: '2',
        title: 'Article 2',
        content: '<h1>Content 2</h1>',
        format: 'html' as const
      };

      // First article with invalid path (null byte)
      const result1 = await service.exportArticle(
        article1,
        ['Category'],
        'C:\x00invalid'
      );

      // Second article with valid path
      const result2 = await service.exportArticle(article2, ['Category']);

      // First should fail
      expect(result1.success).toBe(false);
      
      // Second should succeed
      expect(result2.success).toBe(true);
      expect(result2.filePath).toBeDefined();
    });

    it('should handle very deep folder hierarchies', async () => {
      // Create a very deep hierarchy (but within reasonable limits)
      const deepHierarchy = Array.from({ length: 10 }, (_, i) => `Level${i}`);
      
      const result = await service.createFolderStructure(deepHierarchy, testDir);
      
      // Should succeed
      const stats = await fs.stat(result);
      expect(stats.isDirectory()).toBe(true);
      
      // Verify depth
      const relativePath = path.relative(testDir, result);
      const segments = relativePath.split(path.sep);
      expect(segments.length).toBe(10);
    });

    it('should handle folder names that become identical after sanitization', async () => {
      // These should create different folders despite similar names
      const hierarchy1 = ['Category<1>', 'Section'];
      const hierarchy2 = ['Category>1<', 'Section'];
      
      const result1 = await service.createFolderStructure(hierarchy1, testDir);
      const result2 = await service.createFolderStructure(hierarchy2, testDir);
      
      // Both should succeed
      const stats1 = await fs.stat(result1);
      const stats2 = await fs.stat(result2);
      
      expect(stats1.isDirectory()).toBe(true);
      expect(stats2.isDirectory()).toBe(true);
      
      // They should resolve to the same path since sanitization makes them identical
      expect(result1).toBe(result2);
    });

    it('should handle concurrent folder creation attempts', async () => {
      // Simulate concurrent creation of the same hierarchy
      const hierarchy = ['Category', 'Section'];
      
      const promises = Array.from({ length: 5 }, () =>
        service.createFolderStructure(hierarchy, testDir)
      );
      
      const results = await Promise.all(promises);
      
      // All should succeed and return the same path
      results.forEach((result: string) => {
        expect(result).toBe(path.join(testDir, 'Category', 'Section'));
      });
      
      // Verify folder exists
      const stats = await fs.stat(results[0]);
      expect(stats.isDirectory()).toBe(true);
    });

    it('should handle folder creation with special Unicode characters', async () => {
      const hierarchy = ['Catégorie', 'Sección', '部分'];
      
      const result = await service.createFolderStructure(hierarchy, testDir);
      
      // Should succeed
      const stats = await fs.stat(result);
      expect(stats.isDirectory()).toBe(true);
      
      // Verify all levels exist
      const relativePath = path.relative(testDir, result);
      const segments = relativePath.split(path.sep);
      expect(segments.length).toBe(3);
    });

    it('should provide meaningful error information on failure', async () => {
      const article = {
        id: '1',
        title: 'Test Article',
        content: '<h1>Test</h1>',
        format: 'html' as const
      };

      // Use an invalid path with null byte
      const invalidPath = 'C:\x00invalid';
      const result = await service.exportArticle(article, ['Category'], invalidPath);
      
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error?.code).toBeTruthy();
      expect(result.error?.message).toBeTruthy();
      expect(result.timestamp).toBeInstanceOf(Date);
    });

    it('should handle empty folder names in hierarchy', async () => {
      // Empty strings should be sanitized to valid names
      const hierarchy = ['', 'ValidSection'];
      
      const result = await service.createFolderStructure(hierarchy, testDir);
      
      // Should succeed with sanitized names
      const stats = await fs.stat(result);
      expect(stats.isDirectory()).toBe(true);
      
      // Verify the path contains sanitized folder names
      const relativePath = path.relative(testDir, result);
      const segments = relativePath.split(path.sep);
      expect(segments.length).toBe(2);
      expect(segments[0]).toBe('untitled'); // Empty string becomes 'untitled'
      expect(segments[1]).toBe('ValidSection');
    });
  });
});
