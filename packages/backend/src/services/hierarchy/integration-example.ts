/**
 * Integration Example: HierarchyManager with ArticleFetcher
 * Demonstrates how to use the HierarchyManager service with article hierarchies
 */

import { HierarchyManagerService } from './HierarchyManagerService';
import { ArticleNode, ArticleHierarchy } from '../../types';

/**
 * Example: Process article hierarchy and create folder structure
 */
export async function processArticleHierarchy(hierarchy: ArticleHierarchy): Promise<void> {
  const hierarchyManager = new HierarchyManagerService();

  console.log(`Processing ${hierarchy.totalArticles} articles from ${hierarchy.knowledgeBaseName}`);

  // Build folder structure from categories
  const folderStructure = hierarchyManager.buildFolderStructure(hierarchy.categories);
  
  // Validate the folder structure
  const validation = hierarchyManager.validateHierarchy(folderStructure);
  
  if (!validation.isValid) {
    console.error('Folder structure validation failed:');
    validation.errors.forEach(error => console.error(`  - ${error}`));
    throw new Error('Invalid folder structure');
  }

  if (validation.warnings.length > 0) {
    console.warn('Folder structure warnings:');
    validation.warnings.forEach(warning => console.warn(`  - ${warning}`));
  }

  // Process each article and determine its path
  const articlePaths = new Map<string, string>();
  
  for (const [nodeId, node] of hierarchy.flatMap.entries()) {
    if (node.type === 'article') {
      const path = hierarchyManager.getArticlePath(node, hierarchy.flatMap);
      articlePaths.set(nodeId, path);
      
      // Create the folder path if not already created
      if (path && !hierarchyManager.isFolderCreated(path)) {
        const pathComponents = path.split('/');
        await hierarchyManager.createFolderPath(pathComponents);
      }
    }
  }

  console.log(`Created ${hierarchyManager.getCacheStats().createdFolders} folders`);
  console.log(`Mapped ${articlePaths.size} articles to paths`);

  return;
}

/**
 * Example: Map a specific article to its SharePoint path
 */
export function getArticleSharePointPath(
  articleNode: ArticleNode,
  flatMap: Map<string, ArticleNode>
): string {
  const hierarchyManager = new HierarchyManagerService();
  
  // Get the path from the article's hierarchy
  const path = hierarchyManager.getArticlePath(articleNode, flatMap);
  
  // The article filename would be sanitized title + .md
  const filename = hierarchyManager.sanitizeFolderName(articleNode.title) + '.md';
  
  // Combine path and filename
  return path ? `${path}/${filename}` : filename;
}

/**
 * Example: Validate and sanitize a custom folder structure
 */
export function validateCustomStructure(categoryName: string, sectionName: string): {
  isValid: boolean;
  sanitizedPath: string;
  errors: string[];
} {
  const hierarchyManager = new HierarchyManagerService();
  
  try {
    // Sanitize individual components
    const sanitizedCategory = hierarchyManager.sanitizeFolderName(categoryName);
    const sanitizedSection = hierarchyManager.sanitizeFolderName(sectionName);
    
    // Build the path
    const path = `${sanitizedCategory}/${sanitizedSection}`;
    
    // Validate using mapZendeskToSharePoint (which includes length validation)
    const mappedPath = hierarchyManager.mapZendeskToSharePoint(path);
    
    return {
      isValid: true,
      sanitizedPath: mappedPath,
      errors: []
    };
  } catch (error) {
    return {
      isValid: false,
      sanitizedPath: '',
      errors: [error instanceof Error ? error.message : 'Unknown error']
    };
  }
}
