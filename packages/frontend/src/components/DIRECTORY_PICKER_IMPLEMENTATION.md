# Directory Selector Implementation

## Overview

The DirectorySelector component provides a user interface for entering the local export directory path. Due to the application's client-server architecture and browser security restrictions, users must enter the full absolute path manually.

## Architectural Constraint

### Why No Native Directory Picker?

This application has a **client-server architecture**:
- **Frontend**: React app running in the browser
- **Backend**: Node.js server that writes files to the file system

**The Problem**: 
- The browser (frontend) collects the directory path
- The Node.js backend needs an absolute file system path to write files
- Browser security prevents exposing absolute file system paths to web applications

### File System Access API Limitation

The modern [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API) provides native directory pickers, but:

1. **No Absolute Paths**: For security, browsers don't expose the full file system path
2. **Handle-Based**: The API provides file/directory handles, not paths
3. **Browser-Only**: File operations must happen in the browser, not on a separate server

**Example**:
```javascript
// File System Access API
const dirHandle = await window.showDirectoryPicker();
console.log(dirHandle.name); // Only shows "MyFolder", not "C:\Users\Me\MyFolder"
```

### Why This Matters

Our backend service (`LocalExportService`) needs an absolute path:

```typescript
// Backend expects this:
exportPath: "C:\\Users\\Me\\Documents\\Export"

// File System Access API can only provide this:
dirHandle.name: "Export"  // No full path!
```

## Current Solution: Manual Path Entry

The component provides an enhanced manual entry experience:

### Features

1. **OS-Specific Examples**: Shows relevant path examples based on detected OS
   - Windows: `C:\Users\YourName\Downloads\ZendeskExport`
   - macOS: `/Users/YourName/Downloads/ZendeskExport`
   - Linux: `/home/username/Downloads/ZendeskExport`

2. **Quick Example Button**: "Use Example Path" button fills in a template path

3. **Real-Time Validation**: Backend validates the path for:
   - Directory existence
   - Write permissions
   - Path format

4. **Clear Feedback**: Visual indicators for valid/invalid paths

5. **Keyboard Support**: Press Enter to validate

### User Experience Flow

1. User sees OS-specific path examples
2. User can click "Use Example Path" to fill in a template
3. User edits the path to match their desired location
4. User presses Enter or clicks "Validate"
5. Backend validates the path
6. Success/error message is displayed

## Alternative Architectures

If native directory picking is required, consider these alternatives:

### Option 1: Electron Application

Convert to an Electron app for true native file system access:

**Pros**:
- Native directory picker dialog
- Full file system access
- Desktop application experience

**Cons**:
- Requires packaging and distribution
- Larger application size
- Platform-specific builds

**Implementation**:
```javascript
// Electron main process
const { dialog } = require('electron');
const result = await dialog.showOpenDialog({
  properties: ['openDirectory']
});
// result.filePaths[0] = "C:\\Users\\Me\\Documents\\Export"
```

### Option 2: Browser-Only Architecture

Move file writing to the browser using File System Access API:

**Pros**:
- Native directory picker
- No backend file system access needed

**Cons**:
- All file operations in browser
- Requires significant architecture changes
- Limited to modern browsers

**Implementation**:
```javascript
// All file operations in browser
const dirHandle = await window.showDirectoryPicker();
const fileHandle = await dirHandle.getFileHandle('article.html', { create: true });
const writable = await fileHandle.createWritable();
await writable.write(content);
await writable.close();
```

### Option 3: Hybrid Approach

Use File System Access API for selection, then ask user to confirm path:

**Pros**:
- Native picker for UX
- User confirms/edits the path

**Cons**:
- Still requires manual path entry
- More complex UX

## Current Implementation Details

### Component Features

```typescript
interface DirectorySelectorProps {
  selectedPath: string | null;
  onPathSelected: (path: string) => void;
  onValidationError: (error: string) => void;
}
```

### OS Detection

```typescript
const isWindows = navigator.platform.toLowerCase().includes('win');
const isMac = navigator.platform.toLowerCase().includes('mac');
```

### Validation Flow

1. User enters path
2. Frontend sends path to `/api/export/validate-directory`
3. Backend checks:
   - Directory exists
   - Write permissions
   - Path format
4. Result displayed to user

## Acceptance Criteria

The original requirement stated:
> "WHEN a user clicks the Directory_Selector, THE Migration_Application SHALL open a native directory picker dialog"

**Current Status**: ❌ Not fully met due to architectural constraints

**Reason**: Client-server architecture with Node.js backend requires absolute paths, which browser security prevents from being exposed.

**Mitigation**: Enhanced manual entry with:
- OS-specific examples
- Quick-fill button
- Real-time validation
- Clear instructions

## Recommendations

### Short Term
1. ✅ Current implementation with enhanced UX
2. Add video/GIF showing how to find directory paths on each OS
3. Add "Copy Path" instructions for each OS

### Long Term
1. Consider Electron conversion for true desktop app experience
2. Or restructure to browser-only architecture with File System Access API
3. Or add a lightweight desktop agent that provides path resolution

## Related Files

- `DirectorySelector.tsx` - Main component
- `DirectorySelector.css` - Styling
- `LocalExportService.ts` - Backend service that needs absolute paths
- `/api/export/validate-directory` - Validation endpoint

## References

- [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API)
- [Electron Dialog API](https://www.electronjs.org/docs/latest/api/dialog)
- [Browser Security Model](https://developer.mozilla.org/en-US/docs/Web/Security)
