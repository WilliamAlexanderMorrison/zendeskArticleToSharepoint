# Design Document: Local File Export v1.1.1 - Real-Time Progress Updates

## Overview

This enhancement addresses a critical UX gap in the Local File Export feature (v1.1.0) by implementing real-time progress updates during local file export operations. While the infrastructure for progress tracking exists (MigrationService event emitters, WebSocket communication, and ProgressDisplay UI components), the backend currently does not emit progress events frequently enough during local export operations.

The core issue is that the MigrationService's `processArticle` method updates the `progress.localExport` counters but only emits progress events at batch boundaries (every 10 articles by default), not after each individual article export. This results in users seeing static progress bars and no real-time feedback during local export.

The solution involves modifying the MigrationService to emit progress events immediately after each local export operation completes, ensuring the same real-time feedback that SharePoint upload operations currently provide. This requires minimal code changes - primarily adding `this.emit('progress', this.progress)` calls at strategic points in the export workflow.

## Architecture

### Current Architecture (v1.1.0)

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant WebSocket
    participant MigrationService
    participant LocalExportService
    
    User->>Frontend: Start Migration
    Frontend->>MigrationService: startMigration()
    MigrationService->>WebSocket: Register for updates
    
    loop For Each Batch (10 articles)
        loop For Each Article in Batch
            MigrationService->>LocalExportService: exportArticle()
            LocalExportService-->>MigrationService: ExportResult
            Note over MigrationService: Update counters<br/>NO EVENT EMITTED
        end
        Note over MigrationService: Batch complete
        MigrationService->>WebSocket: emit('progress')
        WebSocket->>Frontend: Broadcast progress
        Frontend->>User: Update UI (every 10 articles)
    end
```

### Enhanced Architecture (v1.1.1)

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant WebSocket
    participant MigrationService
    participant LocalExportService
    
    User->>Frontend: Start Migration
    Frontend->>MigrationService: startMigration()
    MigrationService->>WebSocket: Register for updates
    
    loop For Each Article
        Note over MigrationService: Set currentOperation
        MigrationService->>WebSocket: emit('progress')
        WebSocket->>Frontend: Broadcast progress
        Frontend->>User: Show "Exporting: Article Title"
        
        MigrationService->>LocalExportService: exportArticle()
        LocalExportService-->>MigrationService: ExportResult
        
        Note over MigrationService: Update counters
        MigrationService->>WebSocket: emit('progress')
        WebSocket->>Frontend: Broadcast progress
        Frontend->>User: Update counts & progress bar
    end
```

### Component Interaction

```mermaid
graph TB
    subgraph "Backend"
        MS[MigrationService]
        LES[LocalExportService]
        WSS[WebSocketServer]
    end
    
    subgraph "Frontend"
        PD[ProgressDisplay]
        OC[OperationCard]
        PB[ProgressBar]
    end
    
    MS -->|1. Set currentOperation| MS
    MS -->|2. emit progress| WSS
    MS -->|3. Call exportArticle| LES
    LES -->|4. Return result| MS
    MS -->|5. Update counters| MS
    MS -->|6. emit progress| WSS
    WSS -->|7. Broadcast| PD
    PD -->|8. Update| OC
    PD -->|9. Update| PB
    
    style MS fill:#e1f5ff
    style WSS fill:#e1f5ff
    style PD fill:#ffe1f5
```

## Components and Interfaces

### Modified Backend Components

#### MigrationService (Enhanced)

**Changes Required:**
- Add progress event emission after each local export operation
- Update `currentOperation` field before starting export
- Clear `currentOperation` field after export completes
- Ensure progress events include complete state snapshots

**Modified Methods:**

```typescript
interface MigrationService {
  // Existing methods remain unchanged
  
  /**
   * Process a single article (MODIFIED)
   * Now emits progress events after each local export operation
   */
  private async processArticle(
    articleId: string,
    options: MigrationOptions
  ): Promise<void>;
  
  /**
   * Emit progress event (NEW HELPER METHOD)
   * Centralizes progress event emission logic
   */
  private emitProgress(): void;
}
```

**Implementation Changes:**

```typescript
// In processArticle method, after local export section:

if (this.migrationConfig.localExport.enabled && this.localExportService) {
  try {
    // SET CURRENT OPERATION BEFORE EXPORT
    if (this.progress.localExport) {
      this.progress.localExport.currentOperation = `Exporting ${article.title}`;
    }
    
    // EMIT PROGRESS TO SHOW CURRENT FILE
    this.emit('progress', this.getProgress());
    
    const exportResult = await this.localExportService.exportArticle(
      {
        id: article.id,
        title: article.title,
        content: markdown,
        format: this.migrationConfig.localExport.fileFormat
      },
      hierarchy
    );

    if (exportResult.success) {
      localExportSuccess = true;
      if (this.progress.localExport) {
        this.progress.localExport.successful++;
        // CLEAR CURRENT OPERATION AFTER SUCCESS
        this.progress.localExport.currentOperation = undefined;
      }
      this.addAuditLog('info', `Article ${articleId} exported successfully to ${exportResult.filePath}`, articleId);
    } else {
      if (this.progress.localExport) {
        this.progress.localExport.failed++;
        // CLEAR CURRENT OPERATION AFTER FAILURE
        this.progress.localExport.currentOperation = undefined;
        this.progress.localExport.errors.push({
          articleId,
          articleTitle: article.title,
          errorCode: exportResult.error?.code || 'EXPORT_FAILED',
          errorMessage: exportResult.error?.message || 'Export failed',
          filePath: exportResult.filePath,
          timestamp: exportResult.timestamp,
          recoverable: true
        });
      }
      this.addAuditLog('error', `Article ${articleId} export failed: ${exportResult.error?.message}`, articleId);
    }
    
    // EMIT PROGRESS AFTER EXPORT COMPLETES
    this.emit('progress', this.getProgress());
    
  } catch (error) {
    // ... existing error handling ...
    
    // EMIT PROGRESS AFTER ERROR
    this.emit('progress', this.getProgress());
  }
}
```

#### WebSocketServer (No Changes Required)

The existing WebSocketServer implementation already handles progress event broadcasting correctly. No modifications needed.

**Existing Behavior:**
- Listens for 'progress' events from MigrationService
- Broadcasts progress to all subscribed clients
- Maintains client subscriptions and heartbeat

### Frontend Components (No Changes Required)

The frontend components already support real-time progress updates. The ProgressDisplay component has all necessary UI elements:

- Operation cards with current file display
- Success/failure counters
- Progress bar
- Error display

**Existing ProgressDisplay Features:**
- `progress.localExport.currentOperation` → Displayed in "Current:" field
- `progress.localExport.successful` → Displayed in "Successful:" stat
- `progress.localExport.failed` → Displayed in "Failed:" stat
- `progress.localExport.errors` → Displayed in error list

## Data Models

### MigrationProgress (Existing - No Changes)

```typescript
export interface MigrationProgress {
  totalArticles: number;
  processedArticles: number;
  successfulUploads: number;
  failedUploads: number;
  currentOperation: string;
  errors: MigrationErrorInfo[];
  startTime: Date;
  estimatedCompletion?: Date;
  localExport?: {
    enabled: boolean;
    successful: number;
    failed: number;
    currentOperation?: string;  // ← Already exists, just needs to be populated
    errors: ExportError[];
  };
  sharePointUpload?: {
    enabled: boolean;
    successful: number;
    failed: number;
    currentOperation?: string;
    hasAuthError?: boolean;
  };
}
```

**Key Fields for v1.1.1:**
- `localExport.currentOperation`: Set before export starts, cleared after completion
- `localExport.successful`: Incremented after successful export
- `localExport.failed`: Incremented after failed export
- `localExport.errors`: Array of export errors with details

### Progress Event Flow

```typescript
// Event emitted by MigrationService
interface ProgressEvent {
  type: 'progress';
  data: MigrationProgress;
}

// Broadcast by WebSocketServer
interface WebSocketMessage {
  type: 'progress';
  migrationId: string;
  data: MigrationProgress;
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Progress Event Emission After Export Operations
*For any* local export operation (successful or failed), a progress event should be emitted immediately after the operation completes
**Validates: Requirements 1.1, 1.2**

### Property 2: Progress Event Contains Updated Counters
*For any* progress event emitted after a local export operation, the event should contain updated values for localExport.successful or localExport.failed that reflect the completed operation
**Validates: Requirements 1.3, 3.1, 3.2**

### Property 3: Current Operation Tracking
*For any* local export operation in progress, the progress.localExport.currentOperation field should contain the article title being exported, and should be cleared or updated when the operation completes
**Validates: Requirements 1.4, 2.1, 2.2, 2.3**

### Property 4: Current Operation Format
*For any* value in progress.localExport.currentOperation, the value should contain only the article title without file path separators (/, \)
**Validates: Requirements 2.4**

### Property 5: Event Emission Frequency Parity
*For any* migration with both local export and SharePoint upload enabled, the number of progress events emitted for local export operations should equal the number emitted for SharePoint upload operations
**Validates: Requirements 1.5**

### Property 6: Single Event Per Article in Dual Mode
*For any* article when both local export and SharePoint upload are enabled, exactly one progress event should be emitted after both operations complete (not separate events for each operation)
**Validates: Requirements 1.6**

### Property 7: Counter Accuracy Invariant
*For any* progress state at any point during migration, the sum of localExport.successful and localExport.failed should equal the number of articles that have completed local export processing
**Validates: Requirements 3.4, 3.5, 9.2**

### Property 8: WebSocket Broadcasting
*For any* progress event emitted by MigrationService, all subscribed WebSocket clients should receive the event with identical progress data
**Validates: Requirements 4.1, 9.5**

### Property 9: Frontend State Update
*For any* progress event received by the frontend, the ProgressDisplay component should update its state to match the received progress data
**Validates: Requirements 4.2**

### Property 10: Progress Event Payload Completeness
*For any* progress event emitted, the event payload should include all required fields from the MigrationProgress interface
**Validates: Requirements 4.5, 9.1**

### Property 11: Progress Percentage Calculation
*For any* progress state, the displayed percentage should equal (processedArticles / totalArticles) * 100, rounded to the nearest integer
**Validates: Requirements 5.1**

### Property 12: Progress Bar Update Frequency
*For any* migration, the progress bar should update after each article is processed, not only at completion
**Validates: Requirements 5.3**

### Property 13: Progress Bar Data Source Selection
*For any* migration configuration, the progress bar should reflect local export progress when only local export is enabled, and overall article processing progress when both operations are enabled
**Validates: Requirements 5.4, 5.5, 8.5**

### Property 14: Completion Event Emission
*For any* migration where all local exports complete, a 'completed' event should be emitted with the final progress state
**Validates: Requirements 6.1**

### Property 15: Completion UI Display
*For any* completed migration, the ProgressDisplay should render the export path, final success/failed counts, and total duration
**Validates: Requirements 6.2, 6.3, 6.5**

### Property 16: Error Tracking in Progress Events
*For any* failed local export operation, the error should be added to progress.localExport.errors before the progress event is emitted
**Validates: Requirements 7.1**

### Property 17: Error Display Completeness
*For any* error in progress.localExport.errors, the ProgressDisplay should render the article title, error message, and timestamp
**Validates: Requirements 7.2, 7.3, 7.4**

### Property 18: Retry Button for Retryable Errors
*For any* error marked as recoverable in progress.localExport.errors, the ProgressDisplay should render a retry button
**Validates: Requirements 7.5**

### Property 19: Dual Operation UI Structure
*For any* migration with both local export and SharePoint upload enabled, the ProgressDisplay should render separate operation cards for each operation with distinct icons (💾 for local export, ☁️ for SharePoint upload)
**Validates: Requirements 8.1, 8.4**

### Property 20: Dual Operation Progress Updates
*For any* progress event when both operations are enabled, the event should contain updated values for both localExport and sharePointUpload fields
**Validates: Requirements 8.2**

### Property 21: Progress State Immutability
*For any* progress event, the event should contain a complete snapshot of the current progress state, not requiring previous events to reconstruct the full state
**Validates: Requirements 9.4**

## Error Handling

### Error Scenarios

#### Progress Event Emission Failures

**Scenario:** Progress event emission fails due to EventEmitter error

**Handling:**
- Log the error with context (article ID, operation type)
- Continue processing remaining articles
- Do not block export operations due to progress tracking failures
- Ensure migration can complete even if progress updates fail

**Implementation:**
```typescript
private emitProgress(): void {
  try {
    this.emit('progress', this.getProgress());
  } catch (error) {
    console.error('Failed to emit progress event:', error);
    // Log but don't throw - progress tracking should not block migration
  }
}
```

#### WebSocket Connection Failures

**Scenario:** WebSocket connection drops during migration

**Handling:**
- Frontend WebSocket client automatically attempts reconnection (existing behavior)
- Backend continues emitting progress events (they'll be delivered when connection restores)
- Frontend can poll `/api/migration/:id/status` as fallback
- No impact on migration execution

#### Progress State Inconsistencies

**Scenario:** Progress counters become inconsistent due to race conditions

**Handling:**
- Use atomic counter updates (no concurrent modifications)
- Validate counter invariants before emitting events
- Log warnings if inconsistencies detected
- Provide manual refresh option in UI

**Validation:**
```typescript
private validateProgressState(): boolean {
  const { localExport, processedArticles } = this.progress;
  
  if (localExport && localExport.enabled) {
    const totalExports = localExport.successful + localExport.failed;
    if (totalExports > processedArticles) {
      console.warn('Progress state inconsistency detected:', {
        totalExports,
        processedArticles
      });
      return false;
    }
  }
  
  return true;
}
```

### Error Recovery

#### Graceful Degradation

If real-time progress updates fail:
1. Migration continues to completion
2. Frontend can poll for status updates
3. Final completion event still emitted
4. User sees final results even if intermediate updates were missed

#### Retry Mechanism

For failed exports:
- Errors tracked in `progress.localExport.errors`
- Each error marked as `recoverable: true`
- UI provides retry button
- Retry calls existing `retryFailedExports()` method

## Testing Strategy

### Dual Testing Approach

The testing strategy employs both unit testing and property-based testing to ensure comprehensive coverage and correctness validation.

#### Unit Testing Focus Areas

**Backend Unit Tests:**
- Progress event emission after successful export
- Progress event emission after failed export
- Current operation field updates
- Counter increments
- Error tracking
- WebSocket message broadcasting

**Frontend Unit Tests:**
- ProgressDisplay rendering with various progress states
- Operation card visibility based on configuration
- Progress bar percentage calculation
- Error list rendering
- Retry button functionality

**Integration Tests:**
- End-to-end progress update flow
- WebSocket connection and subscription
- Multiple client subscriptions
- Progress state consistency across clients

#### Property-Based Testing Configuration

Property-based tests will use **fast-check** (for TypeScript/JavaScript) to generate comprehensive test inputs and validate universal properties across all scenarios.

**Configuration Requirements:**
- Minimum 100 iterations per property test
- Each property test references its corresponding design document property
- Tag format: **Feature: local-file-export-v1.1.1, Property {number}: {property_text}**

**Key Property Test Areas:**

1. **Progress Event Emission** (Properties 1, 2, 5, 6):
   - Generate random article sets with varying success/failure outcomes
   - Verify progress events are emitted after each operation
   - Verify event frequency matches between operations
   - Verify single event per article in dual mode

2. **Current Operation Tracking** (Properties 3, 4):
   - Generate random article titles (including special characters)
   - Verify currentOperation is set before export
   - Verify currentOperation is cleared after export
   - Verify currentOperation contains no path separators

3. **Counter Accuracy** (Property 7):
   - Generate random sequences of successful and failed exports
   - Verify counter invariant holds at all times
   - Verify final counts match total articles

4. **WebSocket Broadcasting** (Properties 8, 9):
   - Generate random progress states
   - Verify all subscribed clients receive identical data
   - Verify frontend state updates match received data

5. **Progress Calculation** (Properties 11, 12, 13):
   - Generate random progress states with varying configurations
   - Verify percentage calculation accuracy
   - Verify progress bar data source selection
   - Verify update frequency

6. **Error Handling** (Properties 16, 17, 18):
   - Generate random export failures
   - Verify errors are tracked before event emission
   - Verify error display completeness
   - Verify retry button presence for recoverable errors

7. **Dual Operations** (Properties 19, 20):
   - Generate random configurations (single/dual operations)
   - Verify UI structure matches configuration
   - Verify both operation fields are updated

8. **State Consistency** (Properties 10, 21):
   - Generate random progress states
   - Verify payload completeness
   - Verify state immutability (snapshots)

#### Edge Case Testing

The following edge cases should be explicitly tested:

1. **Empty Migration**: Zero articles selected
2. **Single Article**: Migration with only one article
3. **All Failures**: All exports fail
4. **All Successes**: All exports succeed
5. **Mixed Results**: Random mix of successes and failures
6. **WebSocket Disconnect**: Connection drops during migration
7. **Rapid Operations**: Very fast export operations (< 10ms each)
8. **Slow Operations**: Very slow export operations (> 5s each)
9. **Large Article Count**: Migration with 1000+ articles
10. **Special Characters**: Article titles with Unicode, emojis, path separators

### Test Data Management

#### Mock Data Generation

**Article Generation:**
```typescript
// Generate random articles for testing
function generateRandomArticles(count: number): ArticleContent[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `article-${i}`,
    title: fc.sample(fc.string({ minLength: 1, maxLength: 100 }), 1)[0],
    content: fc.sample(fc.lorem(), 1)[0],
    metadata: {
      category: fc.sample(fc.string(), 1)[0],
      section: fc.sample(fc.string(), 1)[0],
      // ... other metadata
    }
  }));
}
```

**Progress State Generation:**
```typescript
// Generate random progress states for testing
const progressStateArbitrary = fc.record({
  totalArticles: fc.nat({ max: 1000 }),
  processedArticles: fc.nat({ max: 1000 }),
  localExport: fc.record({
    enabled: fc.boolean(),
    successful: fc.nat({ max: 1000 }),
    failed: fc.nat({ max: 1000 }),
    currentOperation: fc.option(fc.string(), { nil: undefined }),
    errors: fc.array(exportErrorArbitrary)
  })
});
```

#### Test Environment Configuration

**Backend Tests:**
- Mock LocalExportService for controlled export results
- Mock WebSocketServer for event capture
- Use in-memory event emitters
- Isolated test instances of MigrationService

**Frontend Tests:**
- Mock WebSocket client for controlled message delivery
- Mock API client for status polling
- Use React Testing Library for component tests
- Isolated component rendering with test props

**Integration Tests:**
- Use real WebSocket connections (localhost)
- Use temporary directories for file exports
- Clean up test artifacts after completion
- Run in isolated test environment

### Performance Testing

While property-based tests focus on correctness, performance should be validated separately:

**Performance Benchmarks:**
- Measure event emission latency (target: < 100ms)
- Measure WebSocket broadcast latency (target: < 50ms)
- Measure UI update latency (target: < 100ms)
- Measure total overhead (target: < 5% of migration time)

**Performance Test Approach:**
- Use separate performance test suite
- Run with realistic article counts (100, 500, 1000)
- Measure with real file I/O operations
- Compare v1.1.0 vs v1.1.1 performance
- Ensure progress updates don't significantly slow migration

## Implementation Notes

### Minimal Code Changes

The enhancement requires minimal code changes, primarily in the `MigrationService.processArticle()` method:

**Changes Required:**
1. Set `currentOperation` before export (1 line)
2. Emit progress event before export (1 line)
3. Clear `currentOperation` after export (2 lines - success and failure paths)
4. Emit progress event after export (2 lines - success and failure paths)

**Total:** ~6-8 lines of code changes

### Backward Compatibility

This enhancement is fully backward compatible:
- No API changes
- No data model changes
- No breaking changes to existing functionality
- Frontend already supports all required fields
- WebSocket protocol unchanged

### Performance Considerations

**Event Emission Overhead:**
- Each progress event: ~1-2ms overhead
- For 100 articles: ~100-200ms total overhead
- For 1000 articles: ~1-2s total overhead
- Overhead is < 1% for typical migrations (file I/O dominates)

**WebSocket Bandwidth:**
- Each progress event: ~500-1000 bytes JSON
- For 100 articles: ~50-100 KB total
- For 1000 articles: ~500 KB - 1 MB total
- Negligible bandwidth impact

**UI Rendering:**
- React efficiently handles frequent state updates
- ProgressDisplay uses memoization for performance
- No performance issues expected

### Migration Path

**Deployment:**
1. Deploy backend changes (MigrationService)
2. No frontend changes required (already compatible)
3. No database migrations required
4. No configuration changes required

**Rollback:**
- Simply revert backend code changes
- No data cleanup required
- No breaking changes to rollback

## Future Enhancements

### Potential Improvements (Out of Scope for v1.1.1)

1. **Progress Persistence**: Save progress state to database for recovery after server restart
2. **Progress History**: Track historical progress data for analytics
3. **Adaptive Update Frequency**: Reduce event frequency for very large migrations
4. **Progress Streaming**: Use Server-Sent Events (SSE) as alternative to WebSocket
5. **Progress Compression**: Compress progress events for large migrations
6. **Progress Aggregation**: Aggregate multiple rapid updates into single event

These enhancements are not required for v1.1.1 but could be considered for future versions if needed.
