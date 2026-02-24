#!/usr/bin/env node

/**
 * Sync version from root package.json to workspace packages
 * This ensures all packages use the same version number
 */

const fs = require('fs');
const path = require('path');

// Read root package.json
const rootPackagePath = path.join(__dirname, '..', 'package.json');
const rootPackage = JSON.parse(fs.readFileSync(rootPackagePath, 'utf8'));
const version = rootPackage.version;

console.log(`Syncing version ${version} to workspace packages...`);

// Workspace packages to update
const workspaces = ['packages/backend', 'packages/frontend'];

let updated = 0;
let skipped = 0;

workspaces.forEach(workspace => {
  const packagePath = path.join(__dirname, '..', workspace, 'package.json');
  
  if (!fs.existsSync(packagePath)) {
    console.log(`⚠️  Skipping ${workspace} - package.json not found`);
    skipped++;
    return;
  }
  
  const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  
  if (packageJson.version === version) {
    console.log(`✓ ${workspace} already at version ${version}`);
    skipped++;
    return;
  }
  
  packageJson.version = version;
  fs.writeFileSync(packagePath, JSON.stringify(packageJson, null, 2) + '\n', 'utf8');
  console.log(`✓ Updated ${workspace} to version ${version}`);
  updated++;
});

console.log(`\nDone! Updated ${updated} package(s), skipped ${skipped} package(s)`);
