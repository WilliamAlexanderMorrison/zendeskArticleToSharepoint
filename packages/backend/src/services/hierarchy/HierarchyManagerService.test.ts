/**
 * Unit tests for HierarchyManagerService
 * Tests folder structure mapping, sanitization, and validation
 */

import { HierarchyManagerService } from './HierarchyManagerService';
import { ArticleNode, FolderStructure, MigrationError } from '../../types';

describe('HierarchyManagerService', () => {
  let service: HierarchyManagerService;

  beforeEach(() => {
    service = new HierarchyManagerService();
  });

  describe('sanitizeFolderName', () => {
    it('should remove invalid characters', () => {
      const input = 'Test<Folder>Name:With*Invalid?Chars';
      const result = service.sanitizeFolderName(input);
      expect(result).toBe('Test_Folder_Name_With_Invalid_Chars');
    });

    it('should trim leading and trailing spaces', () => {
      const input = '  Test Folder  ';
      const result = service.sanitizeFolderName(input);
      expect(result).toBe('Test Folder');
    });

    it('should remove leading and trailing dots', () => {
      const input = '...Test Folder...';
      const result = service.sanitizeFolderName(input);
      expect(result).toBe('Test Folder');
    });

    it('should handle reserved names by appending suffix', () => {
      const result = service.sanitizeFolderName('CON');
      expect(result).toBe('CON_folder');
    });

    it('should handle reserved names case-insensitively', () => {
      const result = service.sanitizeFolderName('con');
      expect(result).toBe('con_folder');
    });

    it('should truncate long names', () => {
      const longName = 'a'.repeat(150);
      const result = service.sanitizeFolderName(longName);
      expect(result.length).toBeLessThanOrEqual(128);
      expect(result).toMatch(/\.\.\.$/);
    });

    it('should throw error for empty names', () => {
      expect(() => service.sanitizeFolderName('')).toThrow(MigrationError);
      expect(() => service.sanitizeFolderName('   ')).toThrow(MigrationError);
    });

    it('should handle names that become empty after sanitization', () => {
      const result = service.sanitizeFolderName('...');
      expect(result).toBe('unnamed_folder');
    });

    it('should handle multiple invalid characters in sequence', () => {
      const input = 'Test<<<>>>Folder';
      const result = service.sanitizeFolderName(input);
      expect(result).toBe('Test______Folder');
    });

    it('should preserve valid special characters', () => {
      const input = 'Test-Folder_Name (v2)';
      const result = service.sanitizeFolderName(input);
      expect(result).toBe('Test-Folder_Name (v2)');
    });
  });

  describe('mapZendeskToSharePoint', () => {
    it('should map simple path correctly', () => {
      const zendeskPath = 'Category/Section';
      const result = service.mapZendeskToSharePoint(zendeskPath);
      expect(result).toBe('Category/Section');
    });

    it('should sanitize path components', () => {
      const zendeskPath = 'Test<Category>/Section:Name';
      const result = service.mapZendeskToSharePoint(zendeskPath);
      expect(result).toBe('Test_Category_/Section_Name');
    });

    it('should handle paths with multiple levels', () => {
      const zendeskPath = 'Category/Section/Subsection';
      const result = service.mapZendeskToSharePoint(zendeskPath);
      expect(result).toBe('Category/Section/Subsection');
    });

    it('should cache path mappings', () => {
      const zendeskPath = 'Category/Section';
      const result1 = service.mapZendeskToSharePoint(zendeskPath);
      const result2 = service.mapZendeskToSharePoint(zendeskPath);
      expect(result1).toBe(result2);
      
      const stats = service.getCacheStats();
      expect(stats.pathMappings).toBe(1);
    });

    it('should filter out empty path components', () => {
      const zendeskPath = 'Category//Section///Subsection';
      const result = service.mapZendeskToSharePoint(zendeskPath);
      expect(result).toBe('Category/Section/Subsection');
    });

    it('should throw error for paths exceeding maximum length', () => {
      // Create a path that will exceed 400 chars after sanitization
      // Each component will be truncated to 128 chars with '...' = 128 chars
      // We need more than 3 components to exceed 400 chars (128*4 = 512)
      const longComponent = 'a'.repeat(150);
      const longPath = [longComponent, longComponent, longComponent, longComponent].join('/');
      expect(() => service.mapZendeskToSharePoint(longPath)).toThrow(MigrationError);
    });
  });

  describe('createFolderPath', () => {
    it('should create path from hierarchy array', async () => {
      const hierarchy = ['Category', 'Section', 'Subsection'];
      const result = await service.createFolderPath(hierarchy);
      expect(result).toBe('Category/Section/Subsection');
    });

    it('should sanitize each level', async () => {
      const hierarchy = ['Test<Category>', 'Section:Name'];
      const result = await service.createFolderPath(hierarchy);
      expect(result).toBe('Test_Category_/Section_Name');
    });

    it('should track created folders', async () => {
      const hierarchy = ['Category', 'Section'];
      await service.createFolderPath(hierarchy);
      
      expect(service.isFolderCreated('Category')).toBe(true);
      expect(service.isFolderCreated('Category/Section')).toBe(true);
    });

    it('should throw error for empty hierarchy', async () => {
      await expect(service.createFolderPath([])).rejects.toThrow(MigrationError);
    });

    it('should handle single-level hierarchy', async () => {
      const hierarchy = ['Category'];
      const result = await service.createFolderPath(hierarchy);
      expect(result).toBe('Category');
    });
  });

  describe('buildFolderStructure', () => {
    it('should build folder structure from article hierarchy', () => {
      const categories: ArticleNode[] = [
        {
          id: 'cat-1',
          title: 'Category 1',
          type: 'category',
          children: [
            {
              id: 'sec-1',
              title: 'Section 1',
              type: 'section',
              parentId: 'cat-1',
              children: [
                {
                  id: 'art-1',
                  title: 'Article 1',
                  type: 'article',
                  parentId: 'sec-1',
                  children: [],
                  metadata: {
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    author: 'test',
                    locale: 'en-us',
                    url: 'http://test.com'
                  },
                  selected: false,
                  expanded: false
                }
              ],
              metadata: {
                createdAt: new Date(),
                updatedAt: new Date(),
                author: 'test',
                locale: 'en-us',
                url: 'http://test.com'
              },
              selected: false,
              expanded: false
            }
          ],
          metadata: {
            createdAt: new Date(),
            updatedAt: new Date(),
            author: 'test',
            locale: 'en-us',
            url: 'http://test.com'
          },
          selected: false,
          expanded: false
        }
      ];

      const result = service.buildFolderStructure(categories);
      
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Category 1');
      expect(result[0].children).toHaveLength(1);
      expect(result[0].children[0].name).toBe('Section 1');
      // Articles should not be included in folder structure
      expect(result[0].children[0].children).toHaveLength(0);
    });

    it('should sanitize folder names in structure', () => {
      const categories: ArticleNode[] = [
        {
          id: 'cat-1',
          title: 'Test<Category>',
          type: 'category',
          children: [],
          metadata: {
            createdAt: new Date(),
            updatedAt: new Date(),
            author: 'test',
            locale: 'en-us',
            url: 'http://test.com'
          },
          selected: false,
          expanded: false
        }
      ];

      const result = service.buildFolderStructure(categories);
      expect(result[0].name).toBe('Test_Category_');
    });
  });

  describe('validateHierarchy', () => {
    it('should validate correct hierarchy', () => {
      const hierarchy: FolderStructure[] = [
        {
          path: 'Category',
          name: 'Category',
          children: [
            {
              path: 'Section',
              name: 'Section',
              children: []
            }
          ]
        }
      ];

      const result = service.validateHierarchy(hierarchy);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect duplicate paths', () => {
      const hierarchy: FolderStructure[] = [
        {
          path: 'Category',
          name: 'Category',
          children: []
        },
        {
          path: 'Category',
          name: 'Category',
          children: []
        }
      ];

      const result = service.validateHierarchy(hierarchy);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.includes('Duplicate'))).toBe(true);
    });

    it('should detect paths exceeding maximum length', () => {
      const longName = 'a'.repeat(200);
      const hierarchy: FolderStructure[] = [
        {
          path: longName,
          name: longName,
          children: [
            {
              path: longName,
              name: longName,
              children: []
            }
          ]
        }
      ];

      const result = service.validateHierarchy(hierarchy);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.includes('exceeds maximum length'))).toBe(true);
    });

    it('should detect empty folder names', () => {
      const hierarchy: FolderStructure[] = [
        {
          path: '',
          name: '',
          children: []
        }
      ];

      const result = service.validateHierarchy(hierarchy);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.includes('Empty folder name'))).toBe(true);
    });

    it('should warn about consecutive dots', () => {
      const hierarchy: FolderStructure[] = [
        {
          path: 'Test..Folder',
          name: 'Test..Folder',
          children: []
        }
      ];

      const result = service.validateHierarchy(hierarchy);
      expect(result.warnings.some(w => w.includes('consecutive dots'))).toBe(true);
    });

    it('should validate nested hierarchies', () => {
      const hierarchy: FolderStructure[] = [
        {
          path: 'Category',
          name: 'Category',
          children: [
            {
              path: 'Section1',
              name: 'Section1',
              children: []
            },
            {
              path: 'Section2',
              name: 'Section2',
              children: []
            }
          ]
        }
      ];

      const result = service.validateHierarchy(hierarchy);
      expect(result.isValid).toBe(true);
    });
  });

  describe('getArticlePath', () => {
    it('should build path from article hierarchy', () => {
      const flatMap = new Map<string, ArticleNode>();
      
      const category: ArticleNode = {
        id: 'cat-1',
        title: 'Category',
        type: 'category',
        children: [],
        metadata: {
          createdAt: new Date(),
          updatedAt: new Date(),
          author: 'test',
          locale: 'en-us',
          url: 'http://test.com'
        },
        selected: false,
        expanded: false
      };

      const section: ArticleNode = {
        id: 'sec-1',
        title: 'Section',
        type: 'section',
        parentId: 'cat-1',
        children: [],
        metadata: {
          createdAt: new Date(),
          updatedAt: new Date(),
          author: 'test',
          locale: 'en-us',
          url: 'http://test.com'
        },
        selected: false,
        expanded: false
      };

      const article: ArticleNode = {
        id: 'art-1',
        title: 'Article',
        type: 'article',
        parentId: 'sec-1',
        children: [],
        metadata: {
          createdAt: new Date(),
          updatedAt: new Date(),
          author: 'test',
          locale: 'en-us',
          url: 'http://test.com'
        },
        selected: false,
        expanded: false
      };

      flatMap.set('cat-1', category);
      flatMap.set('sec-1', section);
      flatMap.set('art-1', article);

      const result = service.getArticlePath(article, flatMap);
      expect(result).toBe('Category/Section');
    });

    it('should sanitize path components', () => {
      const flatMap = new Map<string, ArticleNode>();
      
      const category: ArticleNode = {
        id: 'cat-1',
        title: 'Test<Category>',
        type: 'category',
        children: [],
        metadata: {
          createdAt: new Date(),
          updatedAt: new Date(),
          author: 'test',
          locale: 'en-us',
          url: 'http://test.com'
        },
        selected: false,
        expanded: false
      };

      const article: ArticleNode = {
        id: 'art-1',
        title: 'Article',
        type: 'article',
        parentId: 'cat-1',
        children: [],
        metadata: {
          createdAt: new Date(),
          updatedAt: new Date(),
          author: 'test',
          locale: 'en-us',
          url: 'http://test.com'
        },
        selected: false,
        expanded: false
      };

      flatMap.set('cat-1', category);
      flatMap.set('art-1', article);

      const result = service.getArticlePath(article, flatMap);
      expect(result).toBe('Test_Category_');
    });

    it('should handle article with no parent', () => {
      const flatMap = new Map<string, ArticleNode>();
      
      const article: ArticleNode = {
        id: 'art-1',
        title: 'Article',
        type: 'article',
        children: [],
        metadata: {
          createdAt: new Date(),
          updatedAt: new Date(),
          author: 'test',
          locale: 'en-us',
          url: 'http://test.com'
        },
        selected: false,
        expanded: false
      };

      flatMap.set('art-1', article);

      const result = service.getArticlePath(article, flatMap);
      expect(result).toBe('');
    });
  });

  describe('cache management', () => {
    it('should clear cache', () => {
      service.mapZendeskToSharePoint('Category/Section');
      expect(service.getCacheStats().pathMappings).toBe(1);
      
      service.clearCache();
      expect(service.getCacheStats().pathMappings).toBe(0);
    });

    it('should track created folders', async () => {
      await service.createFolderPath(['Category', 'Section']);
      
      const createdFolders = service.getCreatedFolders();
      expect(createdFolders).toContain('Category');
      expect(createdFolders).toContain('Category/Section');
    });

    it('should clear created folders on cache clear', async () => {
      await service.createFolderPath(['Category']);
      expect(service.getCacheStats().createdFolders).toBe(1);
      
      service.clearCache();
      expect(service.getCacheStats().createdFolders).toBe(0);
    });
  });

  describe('edge cases', () => {
    it('should handle Unicode characters in folder names', () => {
      const input = 'Tëst Földer Ñame';
      const result = service.sanitizeFolderName(input);
      expect(result).toBe('Tëst Földer Ñame');
    });

    it('should handle emoji in folder names', () => {
      const input = 'Test 📁 Folder';
      const result = service.sanitizeFolderName(input);
      expect(result).toBe('Test 📁 Folder');
    });

    it('should handle mixed valid and invalid characters', () => {
      const input = 'Test-Folder_Name<>:*?';
      const result = service.sanitizeFolderName(input);
      expect(result).toBe('Test-Folder_Name_____');
    });

    it('should handle paths with trailing slashes', () => {
      const zendeskPath = 'Category/Section/';
      const result = service.mapZendeskToSharePoint(zendeskPath);
      expect(result).toBe('Category/Section');
    });

    it('should handle paths with leading slashes', () => {
      const zendeskPath = '/Category/Section';
      const result = service.mapZendeskToSharePoint(zendeskPath);
      expect(result).toBe('Category/Section');
    });
  });
});
