# Implementation Plan: Local File Export v1.1.1 - Real-Time Progress Updates

## Overview

This implementation plan focuses on adding real-time progress updates to the local file export feature. The changes are minimal and concentrated in the MigrationService's `processArticle` method, where we'll add progress event emissions after each local export operation. The existing WebSocket infrastructure and frontend components already support these updates - we just need to emit the events.

## Tasks

- [x] 1. Add progress event emission for local export operations
  - [x] 1.1 Modify MigrationService.processArticle to set currentOperation before export
    - Update `progress.localExport.currentOperation` with article title before calling `exportArticle()`
    - Emit progress event to show current file being exported
    - _Requirements: 1.4, 2.1_
  
  - [x] 1.2 Modify MigrationService.processArticle to emit progress after successful export
    - Increment `progress.localExport.successful` counter
    - Clear `progress.localExport.currentOperation`
    - Emit progress event with updated state
    - _Requirements: 1.1, 1.3, 3.1_
  
  - [x] 1.3 Modify MigrationService.processArticle to emit progress after failed export
    - Increment `progress.localExport.failed` counter
    - Add error to `progress.localExport.errors` array
    - Clear `progress.localExport.currentOperation`
    - Emit progress event with updated state
    - _Requirements: 1.2, 1.3, 3.2, 7.1_
  
  - [x] 1.4 Modify MigrationService.processArticle to emit progress after export errors
    - Handle exceptions during export
    - Update error counters and error array
    - Clear `progress.localExport.currentOperation`
    - Emit progress event with error state
    - _Requirements: 1.2, 7.1_

- [x] 2. Ensure progress event consistency
  - [x] 2.1 Verify progress events include complete state snapshots
    - Review `getProgress()` method to ensure it returns complete MigrationProgress object
    - Verify all required fields are populated
    - Ensure Date objects are properly serialized
    - _Requirements: 9.1, 9.4_
  
  - [x] 2.2 Add progress state validation (optional)
    - Create helper method to validate progress state consistency
    - Check that counter invariants hold (successful + failed <= processedArticles)
    - Log warnings if inconsistencies detected
    - _Requirements: 9.2_

- [x] 3. Update dual operation coordination
  - [x] 3.1 Ensure single progress event per article in dual mode
    - Review current event emission logic for dual operations
    - Verify that progress event is emitted only after both operations complete
    - Ensure both localExport and sharePointUpload fields are updated
    - _Requirements: 1.6, 8.2_

- [x] 4. Checkpoint - Verify backend changes
  - Ensure all tests pass
  - Manually test with local export enabled
  - Verify progress events are emitted in backend logs
  - Ask the user if questions arise

- [x] 5. Write property tests for progress event emission
  - [x] 5.1 Write property test for progress event emission after export operations
    - **Property 1: Progress Event Emission After Export Operations**
    - **Validates: Requirements 1.1, 1.2**
  
  - [x] 5.2 Write property test for progress event counter updates
    - **Property 2: Progress Event Contains Updated Counters**
    - **Validates: Requirements 1.3, 3.1, 3.2**
  
  - [x] 5.3 Write property test for current operation tracking
    - **Property 3: Current Operation Tracking**
    - **Validates: Requirements 1.4, 2.1, 2.2, 2.3**
  
  - [x] 5.4 Write property test for current operation format
    - **Property 4: Current Operation Format**
    - **Validates: Requirements 2.4**
  
  - [x] 5.5 Write property test for event emission frequency parity
    - **Property 5: Event Emission Frequency Parity**
    - **Validates: Requirements 1.5**
  
  - [x] 5.6 Write property test for single event per article in dual mode
    - **Property 6: Single Event Per Article in Dual Mode**
    - **Validates: Requirements 1.6**

- [x] 6. Write property tests for counter accuracy
  - [x] 6.1 Write property test for counter accuracy invariant
    - **Property 7: Counter Accuracy Invariant**
    - **Validates: Requirements 3.4, 3.5, 9.2**

- [ ] 7. Write property tests for WebSocket and frontend integration
  - [ ] 7.1 Write property test for WebSocket broadcasting
    - **Property 8: WebSocket Broadcasting**
    - **Validates: Requirements 4.1, 9.5**
  
  - [ ] 7.2 Write property test for frontend state update
    - **Property 9: Frontend State Update**
    - **Validates: Requirements 4.2**
  
  - [ ] 7.3 Write property test for progress event payload completeness
    - **Property 10: Progress Event Payload Completeness**
    - **Validates: Requirements 4.5, 9.1**

- [ ] 8. Write property tests for progress bar behavior
  - [ ] 8.1 Write property test for progress percentage calculation
    - **Property 11: Progress Percentage Calculation**
    - **Validates: Requirements 5.1**
  
  - [ ] 8.2 Write property test for progress bar update frequency
    - **Property 12: Progress Bar Update Frequency**
    - **Validates: Requirements 5.3**
  
  - [ ] 8.3 Write property test for progress bar data source selection
    - **Property 13: Progress Bar Data Source Selection**
    - **Validates: Requirements 5.4, 5.5, 8.5**

- [ ] 9. Write property tests for completion and error handling
  - [ ] 9.1 Write property test for completion event emission
    - **Property 14: Completion Event Emission**
    - **Validates: Requirements 6.1**
  
  - [ ] 9.2 Write property test for completion UI display
    - **Property 15: Completion UI Display**
    - **Validates: Requirements 6.2, 6.3, 6.5**
  
  - [ ] 9.3 Write property test for error tracking in progress events
    - **Property 16: Error Tracking in Progress Events**
    - **Validates: Requirements 7.1**
  
  - [ ] 9.4 Write property test for error display completeness
    - **Property 17: Error Display Completeness**
    - **Validates: Requirements 7.2, 7.3, 7.4**
  
  - [ ] 9.5 Write property test for retry button for retryable errors
    - **Property 18: Retry Button for Retryable Errors**
    - **Validates: Requirements 7.5**

- [ ] 10. Write property tests for dual operation mode
  - [ ] 10.1 Write property test for dual operation UI structure
    - **Property 19: Dual Operation UI Structure**
    - **Validates: Requirements 8.1, 8.4**
  
  - [ ] 10.2 Write property test for dual operation progress updates
    - **Property 20: Dual Operation Progress Updates**
    - **Validates: Requirements 8.2**
  
  - [ ] 10.3 Write property test for progress state immutability
    - **Property 21: Progress State Immutability**
    - **Validates: Requirements 9.4**

- [x] 11. Write unit tests for edge cases
  - [x] 11.1 Write unit test for empty migration (zero articles)
    - Test that progress events are handled correctly with no articles
    - _Requirements: 9.1_
  
  - [x] 11.2 Write unit test for single article migration
    - Test progress updates for single article
    - _Requirements: 1.1, 1.2, 1.3_
  
  - [x] 11.3 Write unit test for all failures scenario
    - Test that all exports fail and counters are correct
    - _Requirements: 3.2, 7.1_
  
  - [x] 11.4 Write unit test for all successes scenario
    - Test that all exports succeed and counters are correct
    - _Requirements: 3.1_
  
  - [x] 11.5 Write unit test for special characters in article titles
    - Test currentOperation with Unicode, emojis, path separators
    - _Requirements: 2.4_

- [ ] 12. Write integration tests for end-to-end flow
  - [ ] 12.1 Write integration test for complete progress update flow
    - Test full flow from export to WebSocket broadcast to frontend update
    - _Requirements: 4.1, 4.2_
  
  - [ ] 12.2 Write integration test for multiple client subscriptions
    - Test that multiple WebSocket clients receive identical progress updates
    - _Requirements: 9.5_
  
  - [ ] 12.3 Write integration test for WebSocket reconnection
    - Test that progress updates resume after WebSocket reconnection
    - _Requirements: 4.1_

- [x] 13. Final checkpoint - Verify all functionality
  - Run all tests (unit, property, integration)
  - Manually test with various configurations (local only, SharePoint only, both)
  - Verify progress updates appear in real-time in the UI
  - Test with different article counts (1, 10, 100)
  - Verify error handling and retry functionality
  - Ensure all tests pass, ask the user if questions arise

## Notes

- The core implementation (tasks 1-4) requires only ~6-8 lines of code changes
- All changes are in the backend MigrationService - no frontend changes needed
- The existing WebSocket infrastructure and UI components already support these updates
- Property tests validate universal correctness properties across all scenarios
- Unit tests validate specific examples and edge cases
- Integration tests validate end-to-end functionality
