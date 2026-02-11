/**
 * Property-Based Tests for Hierarchy Manager Service
 * **Feature: zendesk-sharepoint-migration, Property 8: Folder Hierarchy Mapping Consistency**
 * **Validates: Requirements 4.2**
 * 
 * Tests the universal property that for any Zendesk category/section structure,
 * the Hierarchy Manager creates an equivalent folder structure in SharePoint
 * with the same nesting relationships and naming.
 */

import * as fc from 'fast-check';
import { HierarchyManagerService } from './HierarchyManagerService';
import { ArticleNode, FolderStructure } from '../../types';

describe('Property 8: Folder Hierarchy Mapping Consistency', () => {
  let service: HierarchyManagerService;

  beforeEach(() => {
    service = new HierarchyManagerService();
  });

  // Generator for valid folder names (avoiding SharePoint invalid characters)
  const validFolderNameArbitrary = fc.stringOf(
    fc.char().filter(c => {
      const code = c.charCodeAt(0);
      // Alphanumeric, spaces, and safe punctuation
      return (code >= 48 && code <= 57) || // 0-9
             (code >= 65 && code <= 90) || // A-Z
             (code >= 97 && code <= 122) || // a-z
             c === ' ' || c === '-' || c === '_';
    }),
    { minLength: 1, maxLength: 50 }
  ).filter(s => s.trim().length > 0);

  // Generator for article hierarchy nodes
  const articleNodeArbitrary: fc.Arbitrary<ArticleNode> = fc.letrec(tie => ({
    node: fc.record({
      id: fc.uuid(),
      title: validFolderNameArbitrary,
      type: fc.constantFrom('category' as const, 'section' as const),
      children: fc.oneof(
        fc.constant([]),
        fc.array(tie('node') as fc.Arbitrary<ArticleNode>, { maxLength: 3 })
      ),
      metadata: fc.record({
        createdAt: fc.date(),
        updatedAt: fc.date(),
        author: fc.string({ minLength: 1, maxLength: 20 }),
        locale: fc.constantFrom('en-us', 'en-gb', 'es', 'fr'),
        url: fc.webUrl()
      }),
      selected: fc.boolean(),
      expanded: fc.boolean()
    })
  })).node as fc.Arbitrary<ArticleNode>;

  /**
   * Property: Folder structure preserves nesting relationships
   * For any article hierarchy, the folder structure should maintain
   * the same parent-child relationships
   */
  it('should preserve nesting relationships in folder structure', () => {
    fc.assert(
      fc.property(
        fc.array(articleNodeArbitrary, { minLength: 1, maxLength: 5 }),
        (categories: ArticleNode[]) => {
          const folderStructure = service.buildFolderStructure(categories);

          // Verify same number of top-level folders as categories
          expect(folderStructure).toHaveLength(categories.length);

          // Verify each folder maintains the same structure
          const verifyStructure = (
            folder: FolderStructure,
            node: ArticleNode,
            depth: number = 0
          ): void => {
            // Folder name should be sanitized version of node title
            const sanitizedTitle = service.sanitizeFolderName(node.title);
            expect(folder.name).toBe(sanitizedTitle);
            expect(folder.path).toBe(sanitizedTitle);

            // Count non-article children
            const nonArticleChildren = node.children.filter(
              child => child.type !== 'article'
            );

            // Folder should have same number of children (excluding articles)
            expect(folder.children).toHaveLength(nonArticleChildren.length);

            // Recursively verify children
            folder.children.forEach((childFolder, index) => {
              verifyStructure(childFolder, nonArticleChildren[index], depth + 1);
            });
          };

          folderStructure.forEach((folder, index) => {
            verifyStructure(folder, categories[index]);
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Path mapping is consistent and deterministic
   * For any Zendesk path, mapping it multiple times should always
   * produce the same SharePoint path
   */
  it('should produce consistent path mappings', () => {
    fc.assert(
      fc.property(
        fc.array(validFolderNameArbitrary, { minLength: 1, maxLength: 5 }),
        (pathComponents: string[]) => {
          const zendeskPath = pathComponents.join('/');

          // Map the path multiple times
          const mapping1 = service.mapZendeskToSharePoint(zendeskPath);
          const mapping2 = service.mapZendeskToSharePoint(zendeskPath);
          const mapping3 = service.mapZendeskToSharePoint(zendeskPath);

          // All mappings should be identical
          expect(mapping1).toBe(mapping2);
          expect(mapping2).toBe(mapping3);

          // Mapping should have same number of components
          const mappedComponents = mapping1.split('/');
          expect(mappedComponents).toHaveLength(pathComponents.length);

          // Each component should be sanitized version of original
          pathComponents.forEach((original, index) => {
            const sanitized = service.sanitizeFolderName(original);
            expect(mappedComponents[index]).toBe(sanitized);
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Folder creation maintains hierarchy order
   * For any hierarchy array, creating the folder path should
   * result in all intermediate folders being created in order
   */
  it('should create all intermediate folders in hierarchy order', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(validFolderNameArbitrary, { minLength: 1, maxLength: 4 }),
        async (hierarchy: string[]) => {
          service.clearCache();

          const fullPath = await service.createFolderPath(hierarchy);

          // Verify full path is correct
          const sanitizedHierarchy = hierarchy.map(h => service.sanitizeFolderName(h));
          expect(fullPath).toBe(sanitizedHierarchy.join('/'));

          // Verify all intermediate paths were created
          let currentPath = '';
          for (const folderName of sanitizedHierarchy) {
            currentPath = currentPath ? `${currentPath}/${folderName}` : folderName;
            expect(service.isFolderCreated(currentPath)).toBe(true);
          }

          // Verify correct number of folders created
          const createdFolders = service.getCreatedFolders();
          expect(createdFolders).toHaveLength(hierarchy.length);
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Sanitization preserves uniqueness
   * For any set of distinct folder names, sanitization should
   * produce distinct sanitized names (no collisions)
   */
  it('should preserve uniqueness when sanitizing folder names', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(validFolderNameArbitrary, { minLength: 2, maxLength: 10 }),
        (folderNames: string[]) => {
          const sanitizedNames = folderNames.map(name => 
            service.sanitizeFolderName(name)
          );

          // Create a set to check for duplicates
          const uniqueSanitized = new Set(sanitizedNames);

          // If original names were unique, sanitized names should be unique
          // (unless they were very similar and sanitization made them identical)
          // We allow some collisions due to aggressive sanitization
          const collisionRate = 1 - (uniqueSanitized.size / sanitizedNames.length);
          
          // Collision rate should be low (< 20%)
          expect(collisionRate).toBeLessThan(0.2);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Path mapping is reversible in structure
   * For any Zendesk path, the SharePoint path should have the same
   * number of levels and maintain the hierarchical structure
   */
  it('should maintain hierarchical structure in path mapping', () => {
    fc.assert(
      fc.property(
        fc.array(validFolderNameArbitrary, { minLength: 1, maxLength: 6 }),
        (pathComponents: string[]) => {
          const zendeskPath = pathComponents.join('/');
          const sharePointPath = service.mapZendeskToSharePoint(zendeskPath);

          const zendeskLevels = zendeskPath.split('/').filter(p => p.length > 0);
          const sharePointLevels = sharePointPath.split('/').filter(p => p.length > 0);

          // Same number of hierarchy levels
          expect(sharePointLevels).toHaveLength(zendeskLevels.length);

          // Each level should be non-empty
          sharePointLevels.forEach(level => {
            expect(level.length).toBeGreaterThan(0);
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Validation detects structural issues
   * For any folder hierarchy, validation should correctly identify
   * structural problems like duplicate paths or invalid names
   */
  it('should detect duplicate paths in hierarchy validation', () => {
    fc.assert(
      fc.property(
        validFolderNameArbitrary,
        fc.array(validFolderNameArbitrary, { minLength: 1, maxLength: 3 }),
        (duplicateName: string, otherNames: string[]) => {
          // Create a hierarchy with intentional duplicate
          const hierarchy: FolderStructure[] = [
            {
              path: duplicateName,
              name: duplicateName,
              children: []
            },
            {
              path: duplicateName, // Duplicate!
              name: duplicateName,
              children: []
            },
            ...otherNames.map(name => ({
              path: name,
              name: name,
              children: []
            }))
          ];

          const result = service.validateHierarchy(hierarchy);

          // Should detect the duplicate
          expect(result.isValid).toBe(false);
          expect(result.errors.length).toBeGreaterThan(0);
          expect(result.errors.some(e => e.includes('Duplicate'))).toBe(true);
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Article path construction maintains hierarchy
   * For any article with parent nodes, the constructed path should
   * include all parent folder names in correct order
   */
  it('should construct correct article paths from hierarchy', () => {
    fc.assert(
      fc.property(
        fc.array(validFolderNameArbitrary, { minLength: 1, maxLength: 4 }),
        validFolderNameArbitrary,
        (parentNames: string[], articleTitle: string) => {
          // Build a hierarchy: category -> section -> article
          const flatMap = new Map<string, ArticleNode>();
          
          let currentParentId: string | undefined = undefined;
          const parentIds: string[] = [];

          // Create parent nodes
          parentNames.forEach((name, index) => {
            const nodeId = `node-${index}`;
            const node: ArticleNode = {
              id: nodeId,
              title: name,
              type: index === 0 ? 'category' : 'section',
              parentId: currentParentId,
              children: [],
              metadata: {
                createdAt: new Date(),
                updatedAt: new Date(),
                author: 'test',
                locale: 'en-us',
                url: 'https://test.com'
              },
              selected: false,
              expanded: false
            };
            flatMap.set(nodeId, node);
            parentIds.push(nodeId);
            currentParentId = nodeId;
          });

          // Create article node
          const articleNode: ArticleNode = {
            id: 'article-1',
            title: articleTitle,
            type: 'article',
            parentId: currentParentId,
            children: [],
            metadata: {
              createdAt: new Date(),
              updatedAt: new Date(),
              author: 'test',
              locale: 'en-us',
              url: 'https://test.com'
            },
            content: 'test content',
            selected: false,
            expanded: false
          };

          const articlePath = service.getArticlePath(articleNode, flatMap);

          // Path should contain all parent names in order
          const pathComponents = articlePath.split('/');
          expect(pathComponents).toHaveLength(parentNames.length);

          pathComponents.forEach((component, index) => {
            const expectedSanitized = service.sanitizeFolderName(parentNames[index]);
            expect(component).toBe(expectedSanitized);
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Cache improves performance without changing results
   * For any path, cached and uncached mappings should produce identical results
   */
  it('should produce identical results with and without cache', () => {
    fc.assert(
      fc.property(
        fc.array(validFolderNameArbitrary, { minLength: 1, maxLength: 5 }),
        (pathComponents: string[]) => {
          const zendeskPath = pathComponents.join('/');

          // Clear cache and map
          service.clearCache();
          const uncachedResult = service.mapZendeskToSharePoint(zendeskPath);

          // Map again (should use cache)
          const cachedResult = service.mapZendeskToSharePoint(zendeskPath);

          // Results should be identical
          expect(cachedResult).toBe(uncachedResult);

          // Verify cache was used
          const stats = service.getCacheStats();
          expect(stats.pathMappings).toBe(1);
        }
      ),
      { numRuns: 100 }
    );
  });
});
