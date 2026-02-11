/**
 * Hierarchy Manager Service
 * Maintains folder structure consistency between Zendesk and SharePoint
 * Handles path mapping, folder creation, and naming sanitization
 */

import {
  HierarchyManager,
  FolderStructure,
  ArticleNode,
  MigrationError
} from '../../types';

interface PathMapping {
  zendeskPath: string;
  sharePointPath: string;
  sanitizedNames: string[];
}

interface FolderValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export class HierarchyManagerService implements HierarchyManager {
  private pathCache: Map<string, string> = new Map();
  private createdFolders: Set<string> = new Set();
  
  // SharePoint folder name restrictions
  private readonly INVALID_CHARS = /[~"#%&*:<>?/\\{|}]/g;
  private readonly RESERVED_NAMES = [
    'CON', 'PRN', 'AUX', 'NUL',
    'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
    'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9',
    '_vti_', '.lock', 'desktop.ini'
  ];
  private readonly MAX_NAME_LENGTH = 128;
  private readonly MAX_PATH_LENGTH = 400;

  constructor() {}

  /**
   * Map Zendesk category/section path to SharePoint folder path
   * Example: "Category/Section" -> "Category/Section"
   */
  mapZendeskToSharePoint(zendeskPath: string): string {
    // Check cache first
    if (this.pathCache.has(zendeskPath)) {
      return this.pathCache.get(zendeskPath)!;
    }

    // Split path into components
    const pathComponents = zendeskPath.split('/').filter(c => c.trim().length > 0);
    
    // Sanitize each component
    const sanitizedComponents = pathComponents.map(component => 
      this.sanitizeFolderName(component)
    );

    // Join back into path
    const sharePointPath = sanitizedComponents.join('/');

    // Validate total path length
    if (sharePointPath.length > this.MAX_PATH_LENGTH) {
      throw new MigrationError(
        `SharePoint path exceeds maximum length of ${this.MAX_PATH_LENGTH} characters: ${sharePointPath}`,
        'PATH_TOO_LONG'
      );
    }

    // Cache the mapping
    this.pathCache.set(zendeskPath, sharePointPath);

    return sharePointPath;
  }

  /**
   * Create folder path in SharePoint from hierarchy array
   * Example: ["Category", "Section"] -> "Category/Section"
   */
  async createFolderPath(hierarchy: string[]): Promise<string> {
    if (!hierarchy || hierarchy.length === 0) {
      throw new MigrationError('Hierarchy array cannot be empty', 'INVALID_HIERARCHY');
    }

    // Sanitize each level
    const sanitizedHierarchy = hierarchy.map(level => this.sanitizeFolderName(level));

    // Build path incrementally
    let currentPath = '';
    
    for (const folderName of sanitizedHierarchy) {
      currentPath = currentPath ? `${currentPath}/${folderName}` : folderName;
      
      // Mark folder as created (in real implementation, this would create in SharePoint)
      this.createdFolders.add(currentPath);
    }

    return currentPath;
  }

  /**
   * Sanitize folder name to be SharePoint-compatible
   * Removes invalid characters and handles reserved names
   */
  sanitizeFolderName(name: string): string {
    if (!name || name.trim().length === 0) {
      throw new MigrationError('Folder name cannot be empty', 'INVALID_FOLDER_NAME');
    }

    let sanitized = name.trim();

    // Replace invalid characters with underscores
    sanitized = sanitized.replace(this.INVALID_CHARS, '_');

    // Remove leading/trailing dots and spaces (SharePoint restriction)
    sanitized = sanitized.replace(/^[.\s]+|[.\s]+$/g, '');

    // Handle reserved names by appending underscore
    const upperName = sanitized.toUpperCase();
    if (this.RESERVED_NAMES.some(reserved => upperName === reserved || upperName.startsWith(reserved))) {
      sanitized = `${sanitized}_folder`;
    }

    // Truncate if too long, but preserve some of the original name
    if (sanitized.length > this.MAX_NAME_LENGTH) {
      sanitized = sanitized.substring(0, this.MAX_NAME_LENGTH - 3) + '...';
    }

    // Ensure we still have a valid name after sanitization
    if (sanitized.length === 0) {
      sanitized = 'unnamed_folder';
    }

    return sanitized;
  }

  /**
   * Build folder structure from article hierarchy
   */
  buildFolderStructure(categories: ArticleNode[]): FolderStructure[] {
    return categories.map(category => this.buildFolderNode(category));
  }

  /**
   * Build a single folder node recursively
   */
  private buildFolderNode(node: ArticleNode): FolderStructure {
    const sanitizedName = this.sanitizeFolderName(node.title);
    
    return {
      path: sanitizedName,
      name: sanitizedName,
      children: node.children
        .filter(child => child.type !== 'article') // Only include categories and sections
        .map(child => this.buildFolderNode(child))
    };
  }

  /**
   * Validate folder hierarchy before upload
   */
  validateHierarchy(hierarchy: FolderStructure[]): FolderValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const seenPaths = new Set<string>();

    const validateNode = (node: FolderStructure, parentPath: string = ''): void => {
      const fullPath = parentPath ? `${parentPath}/${node.path}` : node.path;

      // Check for duplicate paths
      if (seenPaths.has(fullPath.toLowerCase())) {
        errors.push(`Duplicate folder path detected: ${fullPath}`);
      }
      seenPaths.add(fullPath.toLowerCase());

      // Check path length
      if (fullPath.length > this.MAX_PATH_LENGTH) {
        errors.push(`Path exceeds maximum length (${this.MAX_PATH_LENGTH}): ${fullPath}`);
      }

      // Check for empty names
      if (!node.name || node.name.trim().length === 0) {
        errors.push(`Empty folder name at path: ${parentPath}`);
      }

      // Check for suspicious characters that might have been missed
      if (node.name.includes('..')) {
        warnings.push(`Folder name contains consecutive dots: ${node.name}`);
      }

      // Recursively validate children
      for (const child of node.children) {
        validateNode(child, fullPath);
      }
    };

    // Validate each top-level folder
    for (const folder of hierarchy) {
      validateNode(folder);
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Get the full path for an article based on its hierarchy
   */
  getArticlePath(articleNode: ArticleNode, flatMap: Map<string, ArticleNode>): string {
    const pathComponents: string[] = [];
    let currentNode: ArticleNode | undefined = articleNode;

    // Walk up the hierarchy to build the path
    while (currentNode && currentNode.parentId) {
      const parent = flatMap.get(currentNode.parentId);
      if (parent) {
        pathComponents.unshift(parent.title);
        currentNode = parent;
      } else {
        break;
      }
    }

    // Sanitize and join
    const sanitizedPath = pathComponents.map(c => this.sanitizeFolderName(c)).join('/');
    return sanitizedPath;
  }

  /**
   * Clear the path cache
   */
  clearCache(): void {
    this.pathCache.clear();
    this.createdFolders.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { pathMappings: number; createdFolders: number } {
    return {
      pathMappings: this.pathCache.size,
      createdFolders: this.createdFolders.size
    };
  }

  /**
   * Check if a folder has been created
   */
  isFolderCreated(path: string): boolean {
    return this.createdFolders.has(path);
  }

  /**
   * Get all created folder paths
   */
  getCreatedFolders(): string[] {
    return Array.from(this.createdFolders);
  }
}
