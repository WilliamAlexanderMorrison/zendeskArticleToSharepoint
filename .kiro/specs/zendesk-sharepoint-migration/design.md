# Design Document: Zendesk to SharePoint Knowledge Base Migration

## Overview

The Zendesk to SharePoint Knowledge Base Migration Application is a web-based tool that enables selective migration of help articles from Zendesk's "Quinn" knowledge base to SharePoint document libraries. The system retrieves articles via Zendesk's Help Center API, presents them in a hierarchical interface for user selection, converts content to LLM-optimized markdown format, and uploads to SharePoint while preserving the original organizational structure.

The application follows a client-server architecture with a React-based frontend for user interaction and a Node.js backend handling API integrations, content processing, and file operations. The system emphasizes data integrity, user experience, and secure API authentication throughout the migration process.

## Architecture

### System Architecture

```mermaid
graph TB
    subgraph "Frontend Layer"
        UI[React UI Controller]
        Tree[Hierarchical Tree Component]
        Progress[Progress Display]
        Selection[Selection Manager]
    end
    
    subgraph "Backend Layer"
        API[Express API Server]
        Auth[Authentication Manager]
        Fetcher[Article Fetcher Service]
        Converter[Content Converter Service]
        Uploader[SharePoint Uploader Service]
        Hierarchy[Hierarchy Manager Service]
    end
    
    subgraph "External APIs"
        Zendesk[Zendesk Help Center API]
        SharePoint[SharePoint REST API]
    end
    
    subgraph "Data Storage"
        Cache[In-Memory Cache]
        Temp[Temporary File Storage]
    end
    
    UI --> API
    Tree --> Selection
    Selection --> API
    Progress --> API
    
    API --> Auth
    API --> Fetcher
    API --> Converter
    API --> Uploader
    API --> Hierarchy
    
    Fetcher --> Zendesk
    Uploader --> SharePoint
    Auth --> Zendesk
    Auth --> SharePoint
    
    Fetcher --> Cache
    Converter --> Temp
    Hierarchy --> Cache
```

### Authentication Flow

```mermaid
sequenceDiagram
    participant Client
    participant Backend
    participant Zendesk
    participant SharePoint
    
    Client->>Backend: Initialize Migration
    Backend->>Zendesk: Authenticate (API Token)
    Zendesk-->>Backend: Authentication Success
    Backend->>SharePoint: Authenticate (OAuth 2.0)
    SharePoint-->>Backend: Access Token
    Backend-->>Client: Ready for Migration
```

## Components and Interfaces

### Frontend Components

#### UI Controller (React)
- **Purpose**: Main application orchestrator managing user interactions and state
- **Responsibilities**: 
  - Application initialization and routing
  - State management for migration process
  - Error handling and user feedback
  - Communication with backend services

#### Hierarchical Tree Component
- **Purpose**: Display Zendesk articles in tree structure with selection capabilities
- **Key Features**:
  - Recursive rendering of categories, sections, and articles
  - Visual indentation reflecting hierarchy depth
  - Checkbox selection with parent-child relationship handling
  - Lazy loading for large knowledge bases
- **Props Interface**:
  ```typescript
  interface TreeProps {
    articles: ArticleNode[];
    selectedIds: Set<string>;
    onSelectionChange: (id: string, selected: boolean) => void;
    expandedNodes: Set<string>;
    onNodeToggle: (id: string) => void;
  }
  ```

#### Selection Manager
- **Purpose**: Handle article selection logic and state management
- **Key Features**:
  - Cascading selection (parent selects all children)
  - Partial selection indicators for parent nodes
  - Selection persistence during session
  - Bulk selection operations

#### Progress Display Component
- **Purpose**: Real-time migration progress visualization
- **Features**:
  - Progress bar with percentage completion
  - Current operation status display
  - Success/failure counters
  - Detailed error reporting

### Backend Services

#### Article Fetcher Service
- **Purpose**: Retrieve articles from Zendesk Help Center API
- **Key Methods**:
  ```typescript
  interface ArticleFetcher {
    fetchAllArticles(knowledgeBaseName: string): Promise<ArticleHierarchy>;
    fetchArticleContent(articleId: string): Promise<ArticleContent>;
    buildHierarchy(articles: ZendeskArticle[]): ArticleHierarchy;
  }
  ```
- **API Integration**: Uses Zendesk Help Center Search API with locale filtering
- **Caching Strategy**: In-memory caching of article metadata with TTL

#### Content Converter Service
- **Purpose**: Transform Zendesk HTML content to LLM-optimized markdown
- **Conversion Process**:
  1. Parse HTML content using cheerio/jsdom
  2. Convert to markdown using turndown.js
  3. Add metadata annotations (frontmatter)
  4. Clean up Zendesk-specific elements
  5. Validate markdown output
- **Key Methods**:
  ```typescript
  interface ContentConverter {
    convertToMarkdown(htmlContent: string, metadata: ArticleMetadata): Promise<string>;
    addMetadataAnnotations(content: string, metadata: ArticleMetadata): string;
    validateMarkdown(content: string): ValidationResult;
  }
  ```

#### SharePoint Uploader Service
- **Purpose**: Upload converted files to SharePoint document libraries
- **Upload Strategy**:
  - Batch processing with configurable concurrency
  - Retry logic for failed uploads
  - File conflict resolution
  - Progress tracking and reporting
- **Key Methods**:
  ```typescript
  interface SharePointUploader {
    uploadFile(filePath: string, content: string, metadata: FileMetadata): Promise<UploadResult>;
    createFolderStructure(hierarchy: FolderStructure): Promise<void>;
    verifyUpload(filePath: string, checksum: string): Promise<boolean>;
  }
  ```

#### Hierarchy Manager Service
- **Purpose**: Maintain folder structure consistency between systems
- **Responsibilities**:
  - Map Zendesk categories/sections to SharePoint folders
  - Handle folder creation and path resolution
  - Manage naming conflicts and character sanitization
- **Key Methods**:
  ```typescript
  interface HierarchyManager {
    mapZendeskToSharePoint(zendeskPath: string): string;
    createFolderPath(hierarchy: string[]): Promise<string>;
    sanitizeFolderName(name: string): string;
  }
  ```

#### Authentication Manager
- **Purpose**: Handle secure authentication with external APIs
- **Features**:
  - Zendesk API token management
  - SharePoint OAuth 2.0 flow handling
  - Token refresh and expiration management
  - Secure credential storage

## Data Models

### Core Data Structures

#### Article Node
```typescript
interface ArticleNode {
  id: string;
  title: string;
  type: 'category' | 'section' | 'article';
  parentId?: string;
  children: ArticleNode[];
  metadata: {
    createdAt: Date;
    updatedAt: Date;
    author: string;
    locale: string;
    url: string;
  };
  content?: string; // Only populated for articles
  selected: boolean;
  expanded: boolean;
}
```

#### Article Hierarchy
```typescript
interface ArticleHierarchy {
  knowledgeBaseName: string;
  totalArticles: number;
  categories: ArticleNode[];
  flatMap: Map<string, ArticleNode>; // For quick lookups
  lastUpdated: Date;
}
```

#### Migration Progress
```typescript
interface MigrationProgress {
  totalArticles: number;
  processedArticles: number;
  successfulUploads: number;
  failedUploads: number;
  currentOperation: string;
  errors: MigrationError[];
  startTime: Date;
  estimatedCompletion?: Date;
}
```

#### SharePoint File Metadata
```typescript
interface SharePointFileMetadata {
  originalId: string;
  title: string;
  author: string;
  createdDate: Date;
  modifiedDate: Date;
  sourceUrl: string;
  category: string;
  section: string;
  tags: string[];
}
```

### API Response Models

#### Zendesk Article Response
```typescript
interface ZendeskArticleResponse {
  articles: {
    id: number;
    title: string;
    body: string;
    section_id: number;
    created_at: string;
    updated_at: string;
    author_id: number;
    html_url: string;
    locale: string;
  }[];
  sections: {
    id: number;
    name: string;
    category_id: number;
    position: number;
  }[];
  categories: {
    id: number;
    name: string;
    position: number;
  }[];
}
```

#### SharePoint Upload Response
```typescript
interface SharePointUploadResponse {
  success: boolean;
  fileUrl?: string;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  metadata: {
    size: number;
    checksum: string;
    uploadTime: Date;
  };
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Article Retrieval Completeness
*For any* Zendesk knowledge base, when the Article_Fetcher retrieves articles, all articles accessible via the API should be included in the returned hierarchy with correct metadata
**Validates: Requirements 1.1, 1.3**

### Property 2: Hierarchical Structure Preservation  
*For any* article hierarchy from Zendesk, the UI_Controller should display the same structural relationships (parent-child, sibling ordering) in the tree view as exist in the source system
**Validates: Requirements 1.2, 1.3**

### Property 3: Selection Cascade Consistency
*For any* hierarchical article structure, when a parent node is selected, all child nodes should be selected, and when all children of a parent are deselected, the parent should be deselected
**Validates: Requirements 2.3, 2.4**

### Property 4: Selection State Persistence
*For any* user session, selection states should remain unchanged throughout the session until migration completion, regardless of other UI operations performed
**Validates: Requirements 2.5**

### Property 5: Content Conversion Round-Trip Integrity
*For any* valid HTML article content, converting to markdown and then parsing the markdown should preserve all essential text content and structural elements (headers, lists, links, emphasis)
**Validates: Requirements 3.1, 3.2, 7.1**

### Property 6: Metadata Annotation Completeness
*For any* article with metadata, the converted markdown should contain all required metadata fields (article ID, creation date, modification date, category information) in the frontmatter
**Validates: Requirements 3.3**

### Property 7: Content Sanitization Effectiveness
*For any* HTML content containing Zendesk-specific elements, the converted markdown should not contain any Zendesk-specific widgets, formatting, or non-LLM-relevant elements
**Validates: Requirements 3.4**

### Property 8: Folder Hierarchy Mapping Consistency
*For any* Zendesk category/section structure, the Hierarchy_Manager should create an equivalent folder structure in SharePoint with the same nesting relationships and naming
**Validates: Requirements 4.2**

### Property 9: File Placement Accuracy
*For any* article being migrated, the converted markdown file should be placed in the SharePoint folder that corresponds to its original Zendesk category and section
**Validates: Requirements 4.3**

### Property 10: Upload Integrity Verification
*For any* file uploaded to SharePoint, the system should verify successful transfer through checksum validation or equivalent integrity checking mechanisms
**Validates: Requirements 4.4, 7.2**

### Property 11: Error Isolation During Batch Operations
*For any* batch migration operation, if individual articles fail to process or upload, the system should continue processing remaining articles and maintain accurate success/failure tracking
**Validates: Requirements 4.5, 5.4**

### Property 12: Progress Reporting Accuracy
*For any* migration operation, the progress indicators should accurately reflect the current state (processed count, remaining count, current operation) and update in real-time as articles are processed
**Validates: Requirements 5.1, 5.2, 5.3**

### Property 13: Authentication Method Selection
*For any* configured authentication method (API token, OAuth), the system should use the appropriate authentication flow for each service (Zendesk, SharePoint) as specified in the configuration
**Validates: Requirements 6.1, 6.2**

### Property 14: Rate Limiting and Retry Resilience
*For any* API rate limiting or temporary failure response, the system should implement appropriate backoff and retry logic without losing data or corrupting the migration process
**Validates: Requirements 6.3**

### Property 15: Credential Security
*For any* API credentials or authentication tokens, they should never appear in log files, error messages, or user interface elements
**Validates: Requirements 6.5**

### Property 16: Migration Audit Trail Completeness
*For any* migration operation, the system should create comprehensive audit logs containing all significant events (start, completion, errors, file transfers) with timestamps and relevant metadata
**Validates: Requirements 7.5**

### Property 17: Validation Failure Handling
*For any* content that fails validation checks, the system should prevent upload, flag the affected articles with specific error details, and allow the migration to continue with valid articles
**Validates: Requirements 7.4**

## Error Handling

### Error Categories and Responses

#### API Communication Errors
- **Zendesk API Failures**: Implement exponential backoff retry with maximum retry limits
- **SharePoint API Failures**: Handle authentication token expiration and service unavailability
- **Network Timeouts**: Configurable timeout values with graceful degradation
- **Rate Limiting**: Respect API rate limits with intelligent queuing and delay mechanisms

#### Content Processing Errors
- **HTML Parsing Failures**: Log specific parsing errors and attempt alternative parsing strategies
- **Markdown Conversion Issues**: Validate output and provide fallback conversion methods
- **File Size Limitations**: Handle oversized content with chunking or compression strategies
- **Character Encoding Problems**: Detect and handle various character encodings properly

#### Authentication and Authorization Errors
- **Invalid Credentials**: Provide clear guidance for credential configuration and renewal
- **Expired Tokens**: Implement automatic token refresh where possible
- **Insufficient Permissions**: Detailed error messages indicating required permissions
- **Multi-Factor Authentication**: Support for MFA-enabled accounts

#### File System and Storage Errors
- **SharePoint Storage Limits**: Monitor and report storage quota usage
- **Folder Creation Failures**: Handle naming conflicts and permission issues
- **File Upload Failures**: Retry mechanisms with different upload strategies
- **Concurrent Access Issues**: Handle multiple users or processes accessing the same resources

### Error Recovery Strategies

#### Graceful Degradation
- Continue migration with partial failures
- Provide detailed failure reports for manual intervention
- Maintain system stability during error conditions
- Preserve completed work during failures

#### User Notification and Guidance
- Real-time error notifications with severity levels
- Actionable error messages with suggested remediation steps
- Progress preservation during error recovery
- Detailed error logs for technical troubleshooting

## Testing Strategy

### Dual Testing Approach

The testing strategy employs both unit testing and property-based testing to ensure comprehensive coverage and correctness validation.

#### Unit Testing Focus Areas
- **API Integration Points**: Mock external API responses to test error handling and data processing
- **Content Conversion Edge Cases**: Test specific HTML structures and markdown conversion scenarios
- **Authentication Flows**: Verify correct authentication method selection and token handling
- **UI Component Behavior**: Test React components with various data states and user interactions
- **Error Conditions**: Simulate specific failure scenarios and verify appropriate responses

#### Property-Based Testing Configuration

Property-based tests will use **fast-check** (for JavaScript/TypeScript) to generate comprehensive test inputs and validate universal properties across all scenarios.

**Configuration Requirements**:
- Minimum 100 iterations per property test
- Each property test references its corresponding design document property
- Tag format: **Feature: zendesk-sharepoint-migration, Property {number}: {property_text}**

**Key Property Test Areas**:
- **Hierarchy Preservation**: Generate random article hierarchies and verify structural consistency
- **Selection Logic**: Test cascading selection with various tree structures and selection patterns
- **Content Conversion**: Generate diverse HTML inputs and verify markdown output quality
- **File Placement**: Test folder mapping with various category/section combinations
- **Error Handling**: Generate failure scenarios and verify system resilience

#### Integration Testing Strategy

- **End-to-End Migration Flows**: Test complete migration scenarios with mock APIs
- **Authentication Integration**: Verify authentication flows with test credentials
- **File System Operations**: Test folder creation and file upload operations
- **Progress Tracking**: Verify progress reporting accuracy during simulated migrations
- **Error Recovery**: Test system behavior during various failure and recovery scenarios

#### Performance and Load Testing

- **Large Knowledge Base Handling**: Test with knowledge bases containing thousands of articles
- **Concurrent User Scenarios**: Verify system behavior with multiple simultaneous migrations
- **Memory Usage Monitoring**: Ensure efficient memory usage during large migrations
- **API Rate Limit Compliance**: Verify proper rate limiting and queuing behavior

### Test Data Management

#### Mock Data Generation
- **Realistic Article Hierarchies**: Generate test data that mirrors real Zendesk structures
- **Diverse Content Types**: Include various HTML structures, formatting, and edge cases
- **Error Scenario Simulation**: Create test scenarios for various failure conditions
- **Performance Test Data**: Generate large datasets for load and performance testing

#### Test Environment Configuration
- **Isolated Test Environments**: Separate test instances for different testing phases
- **Mock API Services**: Comprehensive mocking of Zendesk and SharePoint APIs
- **Test Data Cleanup**: Automated cleanup of test artifacts and temporary files
- **Configuration Management**: Environment-specific configuration for different test scenarios