# Implementation Plan: Local File Export

## Overview

This implementation plan breaks down the Local File Export feature into discrete, incremental coding tasks. The approach follows a bottom-up strategy: starting with backend services (file system operations), then adding frontend UI controls, and finally integrating everything into the existing migration workflow. Each task builds on previous work and includes validation through testing.

The implementation maintains compatibility with the existing Zendesk to SharePoint migration architecture while adding new capabilities for local file export.

## Tasks

- [ ] 1. Set up Local Export Service foundation
  - Create `LocalExportService` class in backend with core structure
  - Define TypeScript interfaces for export configuration, results, and errors
  - Set up file system utilities using Node.js `fs.promises` API
  - _Requirements: 3.1, 4.1_

- [ ] 1.1 Write property test for path sanitization
  - **Property 9: Folder Name Sanitization**
  - **Validates: Requirements 3.2**

- [ ] 2. Implement file and folder name sanitization
  - [ ] 2.1 Implement `sanitizeFileName()` method
    - Remove/replace invalid characters for Windows, macOS, and Linux
    - Handle reserved names (CON, PRN, AUX, etc. on Windows)
    - Preserve readability while ensuring validity
    - _Requirements: 4.2_
  
  - [ ] 2.2 Implement `sanitizeFolderName()` method
    - Apply same sanitization rules as filenames
    - Handle edge cases (empty names, all-invalid-characters)
    - _Requirements: 3.2_
  
  - [ ] 2.3 Write property test for filename sanitization
    - **Property 13: Filename Sanitization and Generation**
    - **Validates: Requirements 4.2**

- [ ] 3. Implement hierarchical folder structure creation
  - [ ] 3.1 Implement `createFolderStructure()` method
    - Accept hierarchy array (category, section) and base path
    - Create nested folders recursively using `fs.mkdir({ recursive: true })`
    - Return full path to deepest folder
    - Handle folder creation errors gracefully
    - _Requirements: 3.1, 3.3, 3.4, 3.5_
  
  - [ ] 3.2 Write property test for hierarchy preservation
    - **Property 8: Hierarchy Structure Preservation**
    - **Validates: Requirements 3.1**
  
  - [ ] 3.3 Write property test for folder creation order
    - **Property 10: Hierarchical Folder Creation Order**
    - **Validates: Requirements 3.3, 3.4, 3.5**
  
  - [ ] 3.4 Write unit tests for folder creation error handling
    - Test permission errors, invalid paths, disk space issues
    - _Requirements: 3.6_

- [ ] 4. Implement file export operations
  - [ ] 4.1 Implement `exportArticle()` method
    - Accept article content, hierarchy, and export path
    - Create folder structure if needed
    - Generate sanitized filename from article title
    - Write file to appropriate location
    - Return ExportResult with success/failure details
    - _Requirements: 4.1, 4.2, 4.3_
  
  - [ ] 4.2 Implement `handleFileConflict()` method
    - Detect existing files with same name
    - Append unique identifier (timestamp or counter)
    - Return unique filename
    - _Requirements: 4.4_
  
  - [ ] 4.3 Implement `verifyFileWrite()` method
    - Check file exists at expected path
    - Verify file size matches expected content size
    - Return verification result
    - _Requirements: 4.5, 8.1, 8.2_
  
  - [ ] 4.4 Write property test for file placement accuracy
    - **Property 12: File Placement Accuracy**
    - **Validates: Requirements 4.1**
  
  - [ ] 4.5 Write property test for filename conflict resolution
    - **Property 15: Filename Conflict Resolution**
    - **Validates: Requirements 4.4**
  
  - [ ] 4.6 Write property test for file write verification
    - **Property 16: File Write Verification**
    - **Validates: Requirements 4.5, 8.1, 8.2**

- [ ] 5. Implement File System Validator
  - [ ] 5.1 Create `FileSystemValidator` class
    - Implement `validateDirectory()` method to check existence and accessibility
    - Implement `checkWritePermission()` method using test file creation
    - Implement `checkDiskSpace()` method to verify sufficient space
    - Implement `validatePathFormat()` method for path validation
    - _Requirements: 2.3, 7.1, 7.2_
  
  - [ ] 5.2 Write property test for directory validation
    - **Property 5: Directory Validation Correctness**
    - **Validates: Requirements 2.3**
  
  - [ ] 5.3 Write unit tests for edge cases
    - Test insufficient disk space detection
    - Test permission error detection
    - Test invalid path handling
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

- [ ] 6. Checkpoint - Backend services complete
  - Ensure all backend tests pass
  - Verify LocalExportService can create folders and export files
  - Ask the user if questions arise

- [ ] 7. Implement frontend Export Toggle component
  - [ ] 7.1 Create `ExportToggle` React component
    - Render checkbox/toggle control
    - Handle state changes and call onChange callback
    - Support disabled state
    - Apply appropriate styling consistent with existing UI
    - _Requirements: 1.1, 1.4_
  
  - [ ] 7.2 Write property test for toggle state persistence
    - **Property 2: Toggle State Persistence**
    - **Validates: Requirements 1.4**
  
  - [ ] 7.3 Write property test for toggle independence
    - **Property 3: Export Toggle Independence**
    - **Validates: Requirements 1.5**

- [ ] 8. Implement frontend Directory Selector component
  - [ ] 8.1 Create `DirectorySelector` React component
    - Render button to open directory picker
    - Display selected path
    - Show validation errors
    - Integrate with Electron dialog API for native directory picker
    - _Requirements: 2.1, 2.2, 2.6_
  
  - [ ] 8.2 Implement directory validation in component
    - Call backend validation API when directory selected
    - Display validation errors to user
    - Prevent migration start if directory invalid
    - _Requirements: 2.3, 2.4_
  
  - [ ] 8.3 Write property test for toggle controls selector visibility
    - **Property 1: Toggle State Controls Directory Selector Visibility**
    - **Validates: Requirements 1.2, 1.3**
  
  - [ ] 8.4 Write property test for path display consistency
    - **Property 4: Selected Path Display Consistency**
    - **Validates: Requirements 2.2**
  
  - [ ] 8.5 Write property test for path persistence
    - **Property 6: Export Path Persistence**
    - **Validates: Requirements 2.5**

- [ ] 9. Enhance Progress Display component
  - [ ] 9.1 Update `ProgressDisplay` component to show local export progress
    - Add separate progress indicators for local export and SharePoint upload
    - Display current operation for each
    - Show success/failure counts for each operation
    - Ensure visual distinction between operations
    - _Requirements: 6.1, 6.2, 6.4, 6.5_
  
  - [ ] 9.2 Write property test for export progress accuracy
    - **Property 22: Export Progress Accuracy**
    - **Validates: Requirements 6.1, 6.2**
  
  - [ ] 9.3 Write property test for error progress reporting
    - **Property 24: Error Progress Reporting**
    - **Validates: Requirements 6.5**

- [ ] 10. Integrate export controls into Migration Page
  - [ ] 10.1 Add ExportToggle and DirectorySelector to MigrationPage
    - Place controls in appropriate location in UI
    - Wire up state management for export configuration
    - Persist export settings in session state
    - Update migration start validation to check export configuration
    - _Requirements: 1.1, 1.2, 1.3, 2.5_
  
  - [ ] 10.2 Write integration tests for UI controls
    - Test toggle and selector interaction
    - Test state persistence across UI operations
    - _Requirements: 1.4, 2.5, 2.6_

- [ ] 11. Enhance Migration Service for dual operations
  - [ ] 11.1 Update `MigrationService` to accept export configuration
    - Extend MigrationConfig interface to include ExportConfiguration
    - Update service initialization to handle export settings
    - _Requirements: 5.1, 5.2, 5.3_
  
  - [ ] 11.2 Implement dual operation orchestration
    - Modify article processing to perform both export and upload when enabled
    - Ensure content conversion happens only once per article
    - Handle operation mode selection (local only, SharePoint only, both)
    - Implement error isolation between operations
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_
  
  - [ ] 11.3 Write property test for dual operation execution
    - **Property 18: Dual Operation Execution**
    - **Validates: Requirements 5.1**
  
  - [ ] 11.4 Write property test for operation mode selectivity
    - **Property 19: Operation Mode Selectivity**
    - **Validates: Requirements 5.2, 5.3**
  
  - [ ] 11.5 Write property test for content conversion efficiency
    - **Property 20: Content Conversion Efficiency**
    - **Validates: Requirements 5.4**
  
  - [ ] 11.6 Write property test for operation failure isolation
    - **Property 21: Operation Failure Isolation**
    - **Validates: Requirements 5.5, 5.6**

- [ ] 12. Implement error handling and logging
  - [ ] 12.1 Add comprehensive error logging
    - Log all file system errors with timestamps and context
    - Log validation failures with details
    - Implement structured logging for troubleshooting
    - _Requirements: 7.6_
  
  - [ ] 12.2 Implement error reporting to UI
    - Display file system errors with actionable guidance
    - Show validation failure details
    - Provide error summary in completion report
    - _Requirements: 7.1, 7.2, 7.4, 8.3_
  
  - [ ] 12.3 Write property test for error logging
    - **Property 25: File System Error Logging**
    - **Validates: Requirements 7.6**
  
  - [ ] 12.4 Write property test for validation failure handling
    - **Property 26: Export Validation Failure Handling**
    - **Validates: Requirements 8.3**

- [ ] 13. Implement export summary and retry functionality
  - [ ] 13.1 Create export summary report
    - Aggregate successful and failed export counts
    - Display export path in completion message
    - Show detailed error list for failed exports
    - _Requirements: 6.3, 6.4, 8.4_
  
  - [ ] 13.2 Implement selective retry capability
    - Track failed exports separately from successful ones
    - Provide UI option to retry failed exports
    - Re-process only failed articles on retry
    - _Requirements: 8.5_
  
  - [ ] 13.3 Write property test for export summary completeness
    - **Property 27: Export Summary Completeness**
    - **Validates: Requirements 8.4**
  
  - [ ] 13.4 Write property test for selective retry
    - **Property 28: Selective Retry Capability**
    - **Validates: Requirements 8.5**

- [ ] 14. Add API endpoints for export operations
  - [ ] 14.1 Create POST `/api/export/validate-directory` endpoint
    - Accept directory path in request body
    - Call FileSystemValidator to validate directory
    - Return validation result
    - _Requirements: 2.3_
  
  - [ ] 14.2 Create POST `/api/export/start` endpoint
    - Accept export configuration and selected articles
    - Initialize LocalExportService
    - Start export process
    - Return initial response with operation ID
    - _Requirements: 5.1, 5.2, 5.3_
  
  - [ ] 14.3 Create GET `/api/export/progress/:operationId` endpoint
    - Return current export progress
    - Include success/failure counts and current operation
    - _Requirements: 6.1, 6.2_
  
  - [ ] 14.4 Write integration tests for API endpoints
    - Test validation endpoint with various paths
    - Test export endpoint with different configurations
    - Test progress endpoint during active export
    - _Requirements: 2.3, 5.1, 6.1_

- [ ] 15. Final checkpoint and integration testing
  - Ensure all unit and property tests pass
  - Test complete end-to-end flow: toggle enable → directory select → migration with export
  - Test all operation modes: local only, SharePoint only, both
  - Test error scenarios: invalid directory, insufficient space, permission errors
  - Verify progress reporting accuracy
  - Verify export summary and retry functionality
  - Ask the user if questions arise

- [ ] 16. Cross-platform testing and validation
  - [ ] 16.1 Test on Windows
    - Verify path sanitization handles Windows-specific rules
    - Test with Windows reserved names
    - Verify long path handling
    - _Requirements: 3.2, 4.2_
  
  - [ ] 16.2 Test on macOS
    - Verify path sanitization handles macOS-specific rules
    - Test with HFS+ and APFS file systems
    - _Requirements: 3.2, 4.2_
  
  - [ ] 16.3 Test on Linux
    - Verify path sanitization handles Linux-specific rules
    - Test with ext4 file system
    - _Requirements: 3.2, 4.2_
  
  - [ ] 16.4 Write cross-platform property tests
    - Test sanitization across different OS rules
    - Test file operations on different file systems
    - _Requirements: 3.2, 4.2_

## Notes

- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties
- Unit tests validate specific examples and edge cases
- The implementation follows a bottom-up approach: backend services first, then frontend, then integration
- Cross-platform testing ensures compatibility across Windows, macOS, and Linux
