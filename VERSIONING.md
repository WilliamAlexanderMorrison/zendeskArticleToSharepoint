# Version Management

This project uses a centralized versioning approach where all packages (backend and frontend) share the same version number.

## How It Works

- The **root `package.json`** is the single source of truth for the version number
- Workspace packages (`packages/backend` and `packages/frontend`) inherit this version
- A sync script automatically updates workspace packages when the root version changes

## Updating the Version

To update the version for the entire project:

```bash
# Use npm version command (automatically syncs to workspaces)
npm version patch   # 1.1.1 -> 1.1.2
npm version minor   # 1.1.1 -> 1.2.0
npm version major   # 1.1.1 -> 2.0.0

# Or manually update root package.json and run:
npm run version:sync
```

## Manual Sync

If you manually edit the version in the root `package.json`, run:

```bash
npm run version:sync
```

This will update `packages/backend/package.json` and `packages/frontend/package.json` to match.

## Current Version

The current version is: **1.1.1**

## Version History

- **1.1.1** - Real-time progress updates for local file export, progress screen UX improvements
- **1.1.0** - Local file export feature
- **1.0.0** - Initial Zendesk to SharePoint migration
