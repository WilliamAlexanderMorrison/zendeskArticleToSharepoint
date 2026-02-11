# Hierarchy Manager Service

## Overview

The Hierarchy Manager Service maintains folder structure consistency between Zendesk and SharePoint systems. It handles path mapping, folder creation, and naming sanitization to ensure SharePoint-compatible folder structures.

## Features

### 1. Path Mapping
- Maps Zendesk category/section paths to SharePoint folder paths
- Caches path mappings for performance
- Validates total path length (max 400 characters)

### 2. Folder Name Sanitization
- Removes SharePoint-invalid characters: `~"#%&*:<>?/\{|}`
- Handles reserved Windows names (CON, PRN, AUX, etc.)
- Removes leading/trailing dots and spaces
- Truncates long names (max 128 characters)
- Preserves Unicode and emoji characters

### 3. Folder Structure Management
- Builds folder structures from article hierarchies
- Tracks created folders
- Validates folder hierarchies before upload

### 4. Validation
- Detects duplicate folder paths
- Validates path lengths
- Warns about suspicious patterns (consecutive dots)
- Checks for empty folder names

## Usage

```typescript
import { HierarchyManagerService } from './services/hierarchy';

const hierarchyManager = new HierarchyManagerService();

// Map a Zendesk path to SharePoint
const sharePointPath = hierarchyManager.mapZendeskToSharePoint('Category/Section');

// Sanitize a folder name
const sanitized = hierarchyManager.sanitizeFolderName('Test<Folder>Name');
// Result: 'Test_Folder_Name'

// Create folder path from hierarchy
const path = await hierarchyManager.createFolderPath(['Category', 'Section', 'Subsection']);
// Result: 'Category/Section/Subsection'

// Build folder structure from article hierarchy
const folderStructure = hierarchyManager.buildFolderStructure(categories);

// Validate hierarchy before upload
const validation = hierarchyManager.validateHierarchy(folderStructure);
if (!validation.isValid) {
  console.error('Validation errors:', validation.errors);
}

// Get article path
const articlePath = hierarchyManager.getArticlePath(articleNode, flatMap);
```

## SharePoint Restrictions

### Invalid Characters
The following characters are not allowed in SharePoint folder names:
- `~` (tilde)
- `"` (double quote)
- `#` (hash)
- `%` (percent)
- `&` (ampersand)
- `*` (asterisk)
- `:` (colon)
- `<` `>` (angle brackets)
- `?` (question mark)
- `/` `\` (slashes)
- `{` `}` (braces)
- `|` (pipe)

### Reserved Names
Windows reserved names are handled by appending `_folder`:
- CON, PRN, AUX, NUL
- COM1-COM9
- LPT1-LPT9
- _vti_, .lock, desktop.ini

### Length Limits
- Maximum folder name length: 128 characters
- Maximum path length: 400 characters

## Testing

The service includes comprehensive unit tests covering:
- Folder name sanitization (10 tests)
- Path mapping (6 tests)
- Folder creation (5 tests)
- Structure building (2 tests)
- Hierarchy validation (6 tests)
- Article path resolution (3 tests)
- Cache management (3 tests)
- Edge cases (5 tests)

Run tests:
```bash
npm test -- HierarchyManagerService.test.ts
```

## Implementation Details

### Caching Strategy
- Path mappings are cached to avoid redundant sanitization
- Created folders are tracked to prevent duplicate creation
- Cache can be cleared with `clearCache()`

### Sanitization Process
1. Trim whitespace
2. Replace invalid characters with underscores
3. Remove leading/trailing dots
4. Handle reserved names
5. Truncate if exceeds max length
6. Fallback to 'unnamed_folder' if empty

### Validation Process
1. Check for duplicate paths (case-insensitive)
2. Validate path lengths
3. Check for empty names
4. Warn about suspicious patterns
5. Recursively validate children

## Requirements Validation

This implementation satisfies **Requirement 4.2**:
> WHEN uploading articles, THE Hierarchy_Manager SHALL create the same folder structure in SharePoint that exists in the Zendesk knowledge base

The service ensures:
- ✅ Zendesk hierarchy is mapped to SharePoint folders
- ✅ Folder names are sanitized for SharePoint compatibility
- ✅ Folder structure is validated before upload
- ✅ Path mappings are cached for performance
- ✅ Comprehensive error handling and validation
