# Zendesk API Debug Instructions

## Changes Made

1. **Added Pagination Support**: Updated `fetchCategories()` and `fetchSections()` methods to handle pagination (they were only fetching the first page before)
2. **Added Debug Endpoint**: Created `/api/articles/debug/dump` endpoint to dump raw Zendesk API responses
3. **Updated .gitignore**: Added `debug/` directory to gitignore

## How to Use the Debug Endpoint

### Step 1: Start the Backend Server

```bash
cd packages/backend
npm run dev
```

### Step 2: Call the Debug Endpoint

Open your browser or use curl to call:

```
http://localhost:3001/api/articles/debug/dump
```

Or with curl:

```bash
curl http://localhost:3001/api/articles/debug/dump
```

### Step 3: Check the Debug Files

The endpoint will create 4 JSON files in the `packages/backend/debug/` directory with timestamps:

- `zendesk-categories-<timestamp>.json` - All categories from Zendesk
- `zendesk-sections-<timestamp>.json` - All sections from Zendesk  
- `zendesk-articles-<timestamp>.json` - All articles from Zendesk
- `zendesk-hierarchy-<timestamp>.json` - The built hierarchy tree

### Step 4: Analyze the Data

Look through these files to find:

1. **Is the missing article in the articles file?**
   - Search for article ID `38292249995547` or title "Hearst Training Learning"
   
2. **Is the missing section in the sections file?**
   - Search for "ai courses & learning paths" or similar

3. **Check the hierarchy file** to see how the tree is being built

## What to Look For

The missing article you mentioned:
- URL: `https://quinn.cds-global.com/hc/en-us/articles/38292249995547-Hearst-Training-Learning`
- Expected path: resources / ai resources / ai courses & learning paths / hearst training & learning

Check if:
1. The article exists in the articles JSON
2. The section "ai courses & learning paths" exists in the sections JSON
3. The section is properly linked to the category in the hierarchy

## Pagination Fix

The issue was likely that categories or sections were being paginated by Zendesk, and we were only fetching the first page. Now all pages are fetched with:

- 100 items per page
- Automatic pagination until `next_page` is null
- Rate limit delays between requests

This should capture all your Zendesk content.
