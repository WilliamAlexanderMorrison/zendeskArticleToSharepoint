# Design Document: Local File Export

## Overview

The Local File Export feature extends the existing Zendesk to SharePoint migration application by adding the capability to export migrated articles to the user's local file system. This feature provides users with flexibility to create local backups, review content offline, or use the exported files independently of SharePoint.

The design integrates seamlessly with the existing migration architecture by adding a new Local Export Service that operates in parallel with the SharePoint Uploader Service. The feature maintains the same hierarchical folder structure that would be created in SharePoint, ensuring consistency between local and cloud storage representations.

The implementation follows the existing client-server architecture pattern, with React-based UI controls in the frontend and a Node.js service in the backend handling file system operations. The design emphasizes user experience through clear progress feedback, robust error handling, and flexible operation modes (local-only, SharePoint-only, or both).

## Architecture

### System Architecture with Local Export

```mermaid
graph TB
    subgraph "Frontend Layer"
        UI[React UI Controller]
        Toggle[Export Toggle Component]
        DirPicker[Directory Selector Component]
        Progress[Progress Display]
    end
    
    subgraph "Backend Layer"
        API[Express API Server]
        MigrationService[Migration Service]
        Converter[Content Converter Service]
        Uploader[SharePoint Uploader Service]
        LocalExporter[Local Export Service]
        Hierarchy[Hierarchy Manager Service]
        Validator[File System Validator]
    end
    
    subgraph "External Systems"
        SharePoint[SharePoint REST API]
        FileSystem[Local File System]
    end
    
    UI --> Toggle
    UI --> DirPicker
    Toggle --> API
    DirPicker --> API
    Progress --> API
    
    API --> MigrationService
    MigrationService --> Converter
    MigrationService --> Uploader
    MigrationService --> LocalExporter
    
    LocalExporter --> Hierarchy
    LocalExporter --> Validator
    LocalExporter --> FileSystem
    Uploader --> SharePoint
    
    Validator --> FileSystem
```

### Export Flow Sequence

```mermaid
sequenceDiagram
    participant User
    participant UI
    participant Backend
    participant LocalExporter
    participant FileSystem
    
    User->>UI: Enable Export Toggle
    UI->>UI: Show Directory Selector
    User->>UI: Select Export Directory
    UI->>Backend: Validate Directory
    Backend->>FileSystem: Check Write Permissions
    FileSystem-->>Backend: Validation Result
    Backend-->>UI: Directory Valid
    
    User->>UI: Start Migration
    UI->>Backend: Start Migration (with export enabled)
    
    loop For Each Selected Article
        Backend->>Backend: Convert Content
        par Parallel Operations
            Backend->>LocalExporter: Export to Local
            LocalExporter->>FileSystem: Create Folders
            LocalExporter->>FileSystem: Write File
            FileSystem-->>LocalExporter: Write Success
            LocalExporter-->>Backend: Export Complete
        and
            Backend->>Backend: Upload to SharePoint (if enabled)
        end
        Backend->>UI: Update Progress
    end
    
    Backend-->>UI: Migration Complete
    UI->>User: Show Summary Report
```

## Components and Interfaces

### Frontend Components

#### Export Toggle Component
- **Purpose**: UI control to enable/disable local file export functionality
- **Responsibilities**:
  - Render checkbox or toggle switch for export option
  - Manage toggle state and communicate changes to parent component
  - Show/hide Directory Selector based on toggle state
  - Persist toggle state during session
- **Props Interface**:
  ```typescript
  interface ExportToggleProps {
    enabled: boolean;
    onChange: (enabled: boolean) => void;
    disabled?: boolean;
  }
  ```

#### Directory Selector Component
- **Purpose**: Allow users to choose local export destination directory
- **Responsibilities**:
  - Trigger native directory picker dialog
  - Display selected directory path
  - Validate directory accessibility
  - Show validation errors
  - Persist selected path during session
- **Props Interface**:
  ```typescript
  interface DirectorySelectorProps {
    selectedPath: string | null;
    onPathSelected: (path: string) => void;
    onValidationError: (error: string) => void;
  }
  ```
- **Key Methods**:
  ```typescript
  interface DirectorySelector {
    openDirectoryPicker(): Promise<string | null>;
    validateDirectory(path: string): Promise<ValidationResult>;
    displayPath(path: string): string;
  }
  ```

#### Enhanced Progress Display Component
- **Purpose**: Show progress for both local export and SharePoint upload
- **Enhancements to Existing Component**:
  - Separate progress indicators for local export and SharePoint upload
  - Visual distinction between operation types
  - Combined success/failure counters
  - Export-specific error messages
- **Props Interface**:
  ```typescript
  interface EnhancedProgressProps {
    localExport: {
      enabled: boolean;
      processed: number;
      successful: number;
      failed: number;
      currentFile?: string;
    };
    sharePointUpload: {
      enabled: boolean;
      processed: number;
      successful: number;
      failed: number;
      currentFile?: string;
    };
    totalArticles: number;
  }
  ```

### Backend Services

#### Local Export Service
- **Purpose**: Handle all local file system export operations
- **Responsibilities**:
  - Create hierarchical folder structures
  - Write article files to local file system
  - Sanitize file and folder names for file system compatibility
  - Validate file system operations
  - Handle file conflicts and errors
  - Track export progress and results
- **Key Methods**:
  ```typescript
  interface LocalExportService {
    exportArticle(
      article: ArticleContent,
      hierarchy: string[],
      exportPath: string
    ): Promise<ExportResult>;
    
    createFolderStructure(
      hierarchy: string[],
      basePath: string
    ): Promise<string>;
    
    sanitizeFileName(name: string): string;
    
    sanitizeFolderName(name: string): string;
    
    validateExportPath(path: string): Promise<ValidationResult>;
    
    verifyFileWrite(filePath: string, expectedSize: number): Promise<boolean>;
    
    handleFileConflict(filePath: string): string;
  }
  ```
- **Implementation Details**:
  - Uses Node.js `fs.promises` API for async file operations
  - Implements recursive folder creation with `fs.mkdir({ recursive: true })`
  - Sanitizes names by removing/replacing invalid characters for Windows, macOS, and Linux
  - Generates unique filenames using timestamp or counter for conflicts
  - Validates write operations by checking file existence and size

#### File System Validator
- **Purpose**: Validate file system paths and permissions before operations
- **Responsibilities**:
  - Check directory existence and accessibility
  - Verify write permissions
  - Estimate and check available disk space
  - Validate path format and length
  - Detect and report file system limitations
- **Key Methods**:
  ```typescript
  interface FileSystemValidator {
    validateDirectory(path: string): Promise<ValidationResult>;
    
    checkWritePermission(path: string): Promise<boolean>;
    
    checkDiskSpace(path: string, requiredBytes: number): Promise<SpaceCheckResult>;
    
    validatePathFormat(path: string): ValidationResult;
    
    getFileSystemType(path: string): Promise<FileSystemType>;
  }
  ```
- **Validation Checks**:
  - Directory exists and is accessible
  - Current user has write permissions
  - Sufficient disk space available (with buffer)
  - Path length within OS limits
  - No invalid characters in path
  - Path is absolute (not relative)

#### Enhanced Migration Service
- **Purpose**: Orchestrate both local export and SharePoint upload operations
- **Enhancements to Existing Service**:
  - Accept export configuration alongside SharePoint configuration
  - Coordinate parallel export and upload operations
  - Aggregate progress from both operations
  - Handle partial failures gracefully
  - Provide unified error reporting
- **Key Methods**:
  ```typescript
  interface EnhancedMigrationService {
    startMigration(config: MigrationConfig): Promise<MigrationResult>;
    
    processArticle(
      article: ArticleNode,
      config: MigrationConfig
    ): Promise<ArticleProcessingResult>;
    
    aggregateProgress(): MigrationProgress;
    
    handleOperationFailure(
      operation: 'export' | 'upload',
      article: ArticleNode,
      error: Error
    ): void;
  }
  ```

## Data Models

### Export Configuration

```typescript
interface ExportConfiguration {
  enabled: boolean;
  exportPath: string;
  fileFormat: 'html' | 'markdown';
  overwriteExisting: boolean;
  validateAfterWrite: boolean;
}
```

### Migration Configuration (Enhanced)

```typescript
interface MigrationConfig {
  selectedArticles: string[];
  sharePointUpload: {
    enabled: boolean;
    siteUrl?: string;
    libraryName?: string;
    credentials?: SharePointCredentials;
  };
  localExport: ExportConfiguration;
}
```

### Export Result

```typescript
interface ExportResult {
  success: boolean;
  filePath?: string;
  fileSize?: number;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  timestamp: Date;
}
```

### Article Processing Result

```typescript
interface ArticleProcessingResult {
  articleId: string;
  articleTitle: string;
  localExport?: ExportResult;
  sharePointUpload?: SharePointUploadResponse;
  overallSuccess: boolean;
}
```

### Validation Result

```typescript
interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}
```

### Space Check Result

```typescript
interface SpaceCheckResult {
  available: number;
  required: number;
  sufficient: boolean;
  percentageAvailable: number;
}
```

### File System Type

```typescript
type FileSystemType = 'NTFS' | 'FAT32' | 'exFAT' | 'APFS' | 'HFS+' | 'ext4' | 'ext3' | 'unknown';
```

### Enhanced Migration Progress

```typescript
interface MigrationProgress {
  totalArticles: number;
  processedArticles: number;
  
  localExport: {
    enabled: boolean;
    successful: number;
    failed: number;
    currentOperation?: string;
    errors: ExportError[];
  };
  
  sharePointUpload: {
    enabled: boolean;
    successful: number;
    failed: number;
    currentOperation?: string;
    errors: UploadError[];
  };
  
  startTime: Date;
  estimatedCompletion?: Date;
}
```

### Export Error

```typescript
interface ExportError {
  articleId: string;
  articleTitle: string;
  errorCode: string;
  errorMessage: string;
  filePath?: string;
  timestamp: Date;
  recoverable: boolean;
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*


### Property 1: Toggle State Controls Directory Selector Visibility
*For any* Export_Toggle state (checked or unchecked), the Directory_Selector component should be visible if and only if the toggle is checked
**Validates: Requirements 1.2, 1.3**

### Property 2: Toggle State Persistence
*For any* sequence of toggle state changes during a session, the Export_Toggle state should persist and remain consistent across all UI operations until the session ends
**Validates: Requirements 1.4**

### Property 3: Export Toggle Independence
*For any* combination of Export_Toggle and SharePoint upload settings, changing one setting should not affect the state or functionality of the other
**Validates: Requirements 1.5**

### Property 4: Selected Path Display Consistency
*For any* valid directory path selected by the user, the displayed Export_Path in the UI should exactly match the selected path
**Validates: Requirements 2.2**

### Property 5: Directory Validation Correctness
*For any* directory path, the validation should return true if and only if the directory exists and the application has write permissions
**Validates: Requirements 2.3**

### Property 6: Export Path Persistence
*For any* valid directory selection during a session, the Export_Path should persist and remain unchanged across all UI operations until a new directory is selected or the session ends
**Validates: Requirements 2.5**

### Property 7: Directory Selection Mutability
*For any* sequence of directory selections before migration starts, the most recently selected valid directory should be used as the Export_Path
**Validates: Requirements 2.6**

### Property 8: Hierarchy Structure Preservation
*For any* set of articles with Zendesk category and section organization, the created local folder structure should mirror the exact hierarchical relationships (parent-child, nesting depth) of the source organization
**Validates: Requirements 3.1**

### Property 9: Folder Name Sanitization
*For any* folder name containing file system invalid characters, the sanitized name should be valid for the target file system while preserving readability and uniqueness
**Validates: Requirements 3.2**

### Property 10: Hierarchical Folder Creation Order
*For any* nested folder structure, parent folders should be created before any child folders or files are placed within them
**Validates: Requirements 3.3, 3.4, 3.5**

### Property 11: Folder Creation Error Handling
*For any* folder creation failure, the error should be logged with context and reported to the user, and the migration should continue processing other articles
**Validates: Requirements 3.6**

### Property 12: File Placement Accuracy
*For any* article being exported, the file should be created in the folder path that corresponds to its Zendesk category and section hierarchy
**Validates: Requirements 4.1**

### Property 13: Filename Sanitization and Generation
*For any* article title, the generated filename should use the sanitized title as the base name and be valid for the target file system
**Validates: Requirements 4.2**

### Property 14: File Format Consistency
*For any* article being exported, the file format (HTML or markdown) should match the format that would be used for SharePoint upload
**Validates: Requirements 4.3**

### Property 15: Filename Conflict Resolution
*For any* filename conflict (file already exists), the new file should be created with a unique identifier appended, preventing any overwrites
**Validates: Requirements 4.4**

### Property 16: File Write Verification
*For any* file export operation, the system should verify the file exists at the expected path and has the correct size before marking the export as successful
**Validates: Requirements 4.5, 8.1, 8.2**

### Property 17: File Write Error Isolation
*For any* file write failure, the error should be logged and reported, and the system should continue processing remaining articles
**Validates: Requirements 4.6**

### Property 18: Dual Operation Execution
*For any* article when both local export and SharePoint upload are enabled, both operations should be performed for that article
**Validates: Requirements 5.1**

### Property 19: Operation Mode Selectivity
*For any* migration configuration, only the enabled operations (local export, SharePoint upload) should be performed, and disabled operations should be completely skipped
**Validates: Requirements 5.2, 5.3**

### Property 20: Content Conversion Efficiency
*For any* article being processed, content conversion should occur exactly once, and the converted content should be reused for all enabled operations (local export and/or SharePoint upload)
**Validates: Requirements 5.4**

### Property 21: Operation Failure Isolation
*For any* article where one operation (local export or SharePoint upload) fails, the other enabled operation should still be attempted and should not be affected by the failure
**Validates: Requirements 5.5, 5.6**

### Property 22: Export Progress Accuracy
*For any* local export operation in progress, the displayed progress count should accurately reflect the number of files successfully exported at any given time
**Validates: Requirements 6.1, 6.2**

### Property 23: Export Completion Reporting
*For any* completed local export operation, the final display should show the Export_Path and accurate counts of successful and failed exports
**Validates: Requirements 6.4**

### Property 24: Error Progress Reporting
*For any* local export errors encountered during migration, the error count and details should be displayed in the progress display and updated in real-time
**Validates: Requirements 6.5**

### Property 25: File System Error Logging
*For any* file system error (disk space, permissions, path issues), the error should be logged with timestamp, error type, affected path, and relevant context
**Validates: Requirements 7.6**

### Property 26: Export Validation Failure Handling
*For any* article where export validation fails (file doesn't exist or size mismatch), the article should be marked as failed and included in the error report with specific validation failure details
**Validates: Requirements 8.3**

### Property 27: Export Summary Completeness
*For any* completed migration with local export enabled, the summary report should contain accurate counts of total articles processed, successful exports, and failed exports
**Validates: Requirements 8.4**

### Property 28: Selective Retry Capability
*For any* retry operation after failed exports, only articles that previously failed should be re-processed, and successfully exported articles should not be re-exported
**Validates: Requirements 8.5**

## Error Handling

### Error Categories and Responses

#### File System Validation Errors
- **Invalid Directory Path**: Display clear error message indicating the path is invalid or doesn't exist
- **Insufficient Permissions**: Show specific error about write permission requirements and the affected directory
- **Path Too Long**: Detect OS path length limits and provide guidance on selecting a shorter path
- **Invalid Characters in Path**: Sanitize automatically where possible, or guide user to select different path

#### Disk Space Errors
- **Insufficient Space Detection**: Check available disk space before starting export
- **Space Exhaustion During Export**: Monitor disk space during export and pause if space becomes insufficient
- **Space Estimation**: Provide estimated space requirements based on article count and average size
- **Graceful Degradation**: Allow partial export completion and clear reporting of space-related failures

#### File Write Errors
- **Permission Denied**: Report specific file/folder where permission was denied
- **File Locked**: Detect locked files and provide guidance on resolving locks
- **Path Becomes Invalid**: Handle cases where export path becomes unavailable during migration (network drive disconnect, USB removal)
- **Write Verification Failures**: Detect and report when written files don't match expected size or are corrupted

#### Folder Creation Errors
- **Parent Folder Creation Failure**: Report specific folder path that failed to create
- **Naming Conflicts**: Handle cases where sanitized names create conflicts
- **Nested Path Limits**: Detect and handle OS limits on folder nesting depth
- **Concurrent Access Issues**: Handle cases where multiple processes access the same folders

#### Integration Errors
- **Content Conversion Failures**: Ensure conversion errors don't block export attempts
- **Configuration Errors**: Validate export configuration before starting migration
- **State Synchronization Issues**: Maintain consistent state between UI and backend during errors

### Error Recovery Strategies

#### Graceful Degradation
- Continue exporting remaining articles when individual articles fail
- Maintain accurate tracking of successes and failures
- Preserve system stability during error conditions
- Allow partial completion with clear reporting

#### User Notification and Guidance
- Real-time error notifications with severity indicators
- Actionable error messages with specific remediation steps
- Clear distinction between recoverable and non-recoverable errors
- Detailed error logs for troubleshooting

#### Retry Mechanisms
- Allow selective retry of failed exports without re-processing successful ones
- Implement exponential backoff for transient errors
- Provide manual retry option for user-correctable errors
- Track retry attempts and prevent infinite retry loops

#### State Preservation
- Maintain export progress state during errors
- Allow resumption of interrupted exports
- Preserve error history for reporting and analysis
- Ensure no data loss during error conditions

## Testing Strategy

### Dual Testing Approach

The testing strategy employs both unit testing and property-based testing to ensure comprehensive coverage and correctness validation.

#### Unit Testing Focus Areas
- **UI Component Behavior**: Test Export Toggle and Directory Selector components with various states
- **Directory Validation**: Test specific validation scenarios (valid paths, invalid paths, permission issues)
- **File System Operations**: Test folder creation, file writing, and verification with mocked file system
- **Error Handling**: Simulate specific error conditions and verify appropriate responses
- **Integration Points**: Test coordination between local export and SharePoint upload operations
- **Progress Tracking**: Verify progress updates with specific article counts and states

#### Property-Based Testing Configuration

Property-based tests will use **fast-check** (for TypeScript/JavaScript) to generate comprehensive test inputs and validate universal properties across all scenarios.

**Configuration Requirements**:
- Minimum 100 iterations per property test
- Each property test references its corresponding design document property
- Tag format: **Feature: local-file-export, Property {number}: {property_text}**

**Key Property Test Areas**:

1. **UI State Management** (Properties 1-3, 6-7):
   - Generate random sequences of toggle state changes
   - Generate random directory selections
   - Verify state persistence and independence

2. **Path and Name Sanitization** (Properties 9, 13):
   - Generate random strings with invalid file system characters
   - Test across different OS file system rules (Windows, macOS, Linux)
   - Verify sanitized names are valid and unique

3. **Hierarchy Preservation** (Properties 8, 10, 12):
   - Generate random article hierarchies with varying depths
   - Verify folder structure matches source hierarchy
   - Verify files are placed in correct folders

4. **File Operations** (Properties 15-17):
   - Generate random article content and filenames
   - Simulate file conflicts and verify unique naming
   - Simulate write failures and verify error isolation

5. **Operation Modes** (Properties 18-21):
   - Generate random operation configurations (local only, SharePoint only, both)
   - Simulate failures in one operation and verify isolation
   - Verify content conversion efficiency

6. **Progress and Reporting** (Properties 22-24, 27):
   - Generate random article sets and track progress
   - Simulate various success/failure combinations
   - Verify accurate reporting at all stages

7. **Error Handling** (Properties 11, 17, 25-26):
   - Generate various error conditions
   - Verify proper logging and reporting
   - Verify continued processing after errors

#### Integration Testing Strategy

- **End-to-End Export Flows**: Test complete export scenarios with real file system operations in isolated test directories
- **Dual Operation Testing**: Verify local export works correctly alongside SharePoint upload
- **Error Scenario Testing**: Test system behavior during various failure conditions
- **Cross-Platform Testing**: Verify functionality on Windows, macOS, and Linux file systems
- **Large Dataset Testing**: Test with large article sets to verify performance and memory usage

#### Edge Case Testing

The following edge cases should be explicitly tested:

1. **Insufficient Disk Space**: Simulate low disk space conditions
2. **Permission Errors**: Test with read-only directories and permission-denied scenarios
3. **Invalid Path Characters**: Test with paths containing OS-specific invalid characters
4. **Path Unavailability**: Simulate network drive disconnection during export
5. **Very Long Paths**: Test with paths approaching OS limits
6. **Very Deep Hierarchies**: Test with deeply nested category/section structures
7. **Filename Conflicts**: Test with multiple articles having identical titles
8. **Empty Articles**: Test with articles containing no content
9. **Special Characters**: Test with article titles containing Unicode and special characters
10. **Concurrent Operations**: Test behavior when multiple migrations run simultaneously

### Test Data Management

#### Mock Data Generation
- **Realistic Article Hierarchies**: Generate test hierarchies mirroring real Zendesk structures
- **Diverse Content Types**: Include various content sizes and formats
- **Error Scenario Data**: Create test data that triggers specific error conditions
- **Cross-Platform Path Data**: Generate paths valid/invalid for different operating systems

#### Test Environment Configuration
- **Isolated Test Directories**: Use temporary directories for all file system tests
- **Mock File System Services**: Comprehensive mocking for unit tests
- **Cleanup Automation**: Automatic cleanup of test artifacts after test completion
- **Cross-Platform CI**: Run tests on Windows, macOS, and Linux in CI pipeline
