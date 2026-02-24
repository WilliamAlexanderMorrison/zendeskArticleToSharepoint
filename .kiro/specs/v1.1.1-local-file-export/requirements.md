# Requirements Document: Local File Export v1.1.1 - Real-Time Progress Updates

## Introduction

This enhancement addresses a UX gap in the Local File Export feature (v1.1.0). While the backend correctly tracks local export progress and the frontend has UI components to display it, progress updates are not being emitted frequently enough during local file export operations. This results in users seeing empty or static progress bars with no visual feedback about which files are being exported, success/failure counts, or completion status.

The v1.1.0 implementation successfully generates files locally even when SharePoint connection fails, but the progress tracking infrastructure (MigrationService event emitters and WebSocket communication) is not being utilized during local export operations. This enhancement ensures that local export progress is communicated to the frontend in real-time, matching the existing SharePoint upload UX.

## Glossary

- **Migration_Service**: Backend service that orchestrates migration operations and emits progress events
- **WebSocket_Server**: Real-time communication server that broadcasts progress updates to connected clients
- **Progress_Event**: Event emitted by Migration_Service containing current progress state
- **Local_Export_Service**: Backend service responsible for writing files to the local file system
- **Progress_Display**: Frontend React component that visualizes migration progress
- **Real_Time_Update**: Progress information pushed to the frontend immediately as operations complete
- **Current_Operation**: The specific file or operation currently being processed
- **Operation_Card**: UI component displaying progress for a specific operation (local export or SharePoint upload)

## Requirements

### Requirement 1: Real-Time Progress Event Emission

**User Story:** As a developer, I want the Migration Service to emit progress events after each local export operation, so that the frontend receives timely updates.

#### Acceptance Criteria

1. WHEN a file is successfully exported locally, THE Migration_Service SHALL emit a progress event immediately after the export completes
2. WHEN a file export fails, THE Migration_Service SHALL emit a progress event immediately after the failure is detected
3. WHEN emitting a progress event, THE Migration_Service SHALL include updated counts for localExport.successful and localExport.failed
4. WHEN emitting a progress event, THE Migration_Service SHALL include the current article title in localExport.currentOperation
5. THE Migration_Service SHALL emit progress events for local export with the same frequency as SharePoint upload events
6. WHEN both local export and SharePoint upload are enabled, THE Migration_Service SHALL emit a single progress event after both operations complete for an article

### Requirement 2: Current Operation Tracking

**User Story:** As a user, I want to see which file is currently being exported, so that I can track progress in real-time.

#### Acceptance Criteria

1. WHEN starting to export a file, THE Migration_Service SHALL update progress.localExport.currentOperation with the article title
2. WHEN a file export completes, THE Migration_Service SHALL clear progress.localExport.currentOperation or update it to the next file
3. WHEN local export is idle, THE progress.localExport.currentOperation SHALL be undefined or empty
4. THE currentOperation field SHALL contain only the article title, not the full file path
5. WHEN displaying currentOperation, THE Progress_Display SHALL show the value in the "Current:" field of the local export operation card

### Requirement 3: Progress Counter Updates

**User Story:** As a user, I want to see success and failure counts update in real-time, so that I know how many files have been exported successfully.

#### Acceptance Criteria

1. WHEN a file is exported successfully, THE Migration_Service SHALL increment progress.localExport.successful before emitting the progress event
2. WHEN a file export fails, THE Migration_Service SHALL increment progress.localExport.failed before emitting the progress event
3. WHEN displaying progress, THE Progress_Display SHALL show the current values of successful and failed counts
4. THE successful and failed counts SHALL be accurate at all times during the migration
5. WHEN migration completes, THE final counts SHALL match the total number of articles processed

### Requirement 4: WebSocket Progress Broadcasting

**User Story:** As a user, I want progress updates to appear in the UI immediately, so that I have real-time feedback during local export.

#### Acceptance Criteria

1. WHEN the Migration_Service emits a progress event, THE WebSocket_Server SHALL broadcast the event to all subscribed clients
2. WHEN the frontend receives a progress event, THE Progress_Display SHALL update immediately to reflect the new state
3. THE WebSocket_Server SHALL broadcast local export progress events with the same priority as SharePoint upload events
4. WHEN a client subscribes to a migration, THE WebSocket_Server SHALL send the current progress state immediately
5. THE progress event payload SHALL include all fields from the MigrationProgress interface

### Requirement 5: Progress Bar Animation

**User Story:** As a user, I want the progress bar to fill as files are exported, so that I can see visual progress.

#### Acceptance Criteria

1. WHEN articles are processed, THE Progress_Display SHALL calculate percentage based on processedArticles / totalArticles
2. WHEN the percentage changes, THE ProgressBar component SHALL animate to the new percentage
3. THE progress bar SHALL update after each article is processed, not just at completion
4. WHEN local export is the only enabled operation, THE progress bar SHALL reflect local export progress
5. WHEN both operations are enabled, THE progress bar SHALL reflect overall article processing progress

### Requirement 6: Completion Feedback

**User Story:** As a user, I want clear confirmation when local export completes, so that I know the operation finished successfully.

#### Acceptance Criteria

1. WHEN local export completes successfully, THE Migration_Service SHALL emit a completed event with final progress state
2. WHEN displaying completion, THE Progress_Display SHALL show the export path where files were saved
3. WHEN displaying completion, THE Progress_Display SHALL show total successful and failed export counts
4. WHEN local export completes with failures, THE Progress_Display SHALL display error details with retry options
5. WHEN local export completes, THE Progress_Display SHALL show the total duration of the operation

### Requirement 7: Error Visibility

**User Story:** As a user, I want to see export errors in real-time, so that I can identify issues as they occur.

#### Acceptance Criteria

1. WHEN a file export fails, THE Migration_Service SHALL add the error to progress.localExport.errors before emitting the progress event
2. WHEN displaying errors, THE Progress_Display SHALL show the error count in the operation card
3. WHEN errors occur, THE Progress_Display SHALL display detailed error information in the errors section
4. THE error information SHALL include article title, error message, and timestamp
5. WHEN errors are retryable, THE Progress_Display SHALL provide a retry button for failed exports

### Requirement 8: Dual Operation Progress Coordination

**User Story:** As a user, I want to see progress for both local export and SharePoint upload when both are enabled, so that I can track each operation independently.

#### Acceptance Criteria

1. WHEN both operations are enabled, THE Progress_Display SHALL show separate operation cards for local export and SharePoint upload
2. WHEN both operations are enabled, THE Migration_Service SHALL update both localExport and sharePointUpload progress fields
3. WHEN one operation completes before the other, THE Progress_Display SHALL show the completed operation's final state
4. THE operation cards SHALL visually distinguish between local export (💾 icon) and SharePoint upload (☁️ icon)
5. WHEN both operations are enabled, THE overall progress bar SHALL reflect total articles processed, not individual operation progress

### Requirement 9: Progress State Consistency

**User Story:** As a developer, I want progress state to remain consistent across all updates, so that the UI displays accurate information.

#### Acceptance Criteria

1. WHEN emitting a progress event, THE Migration_Service SHALL include all required fields in the MigrationProgress interface
2. WHEN updating progress counters, THE Migration_Service SHALL ensure processedArticles equals the sum of completed operations
3. WHEN a progress event is received, THE frontend SHALL validate the progress state before updating the UI
4. THE progress state SHALL be immutable - each event SHALL contain a complete snapshot of current progress
5. WHEN multiple clients are subscribed, THE WebSocket_Server SHALL broadcast identical progress state to all clients

### Requirement 10: Performance and Responsiveness

**User Story:** As a user, I want progress updates to appear without noticeable delay, so that the UI feels responsive.

#### Acceptance Criteria

1. WHEN a file export completes, THE progress event SHALL be emitted within 100ms
2. WHEN a progress event is emitted, THE WebSocket_Server SHALL broadcast it within 50ms
3. WHEN the frontend receives a progress event, THE UI SHALL update within 100ms
4. THE total latency from export completion to UI update SHALL be less than 250ms
5. THE progress update mechanism SHALL not significantly impact migration performance (less than 5% overhead)
