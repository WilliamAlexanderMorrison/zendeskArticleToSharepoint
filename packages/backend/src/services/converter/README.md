# Content Converter Service

## Overview

The Content Converter Service transforms Zendesk HTML content into LLM-optimized markdown format with proper metadata annotations and sanitization. This service is a critical component of the Zendesk to SharePoint migration system.

## Features

- **HTML to Markdown Conversion**: Uses turndown.js to convert HTML content to clean markdown
- **Metadata Annotations**: Adds YAML frontmatter with article metadata (ID, dates, category, etc.)
- **Content Sanitization**: Removes Zendesk-specific widgets, scripts, and formatting
- **Markdown Validation**: Ensures output is properly formatted and complete
- **LLM Optimization**: Produces clean, readable markdown suitable for LLM consumption

## Requirements Addressed

- **Requirement 3.1**: Transform Zendesk HTML content to plain-text markdown format
- **Requirement 3.2**: Preserve text formatting including headers, lists, links, and emphasis
- **Requirement 3.3**: Add metadata annotations including article ID, creation date, last modified date, and category information
- **Requirement 3.4**: Strip out Zendesk-specific formatting and widgets that are not relevant for LLM consumption
- **Requirement 3.5**: Validate that the markdown output is properly formatted and readable

## Usage

```typescript
import { ContentConverterService } from './services/converter/ContentConverterService';
import { ArticleMetadata } from './types';

const converter = new ContentConverterService();

const metadata: ArticleMetadata = {
  id: '12345',
  title: 'Getting Started Guide',
  author: 'John Doe',
  createdAt: new Date('2023-01-01'),
  updatedAt: new Date('2023-12-01'),
  category: 'Documentation',
  section: 'Getting Started',
  locale: 'en-us',
  sourceUrl: 'https://example.zendesk.com/articles/12345',
  tags: ['guide', 'tutorial'],
};

const htmlContent = '<h1>Getting Started</h1><p>Welcome to our guide...</p>';

// Convert HTML to markdown with metadata
const markdown = await converter.convertToMarkdown(htmlContent, metadata);

// Validate markdown
const validation = converter.validateMarkdown(markdown);
if (!validation.isValid) {
  console.error('Validation errors:', validation.errors);
}
```

## Output Format

The service produces markdown files with YAML frontmatter:

```markdown
---
id: "12345"
title: "Getting Started Guide"
author: "John Doe"
created: "2023-01-01T00:00:00.000Z"
modified: "2023-12-01T00:00:00.000Z"
category: "Documentation"
section: "Getting Started"
locale: "en-us"
source_url: "https://example.zendesk.com/articles/12345"
tags:
  - "guide"
  - "tutorial"
---

# Getting Started

Welcome to our guide...
```

## Sanitization Rules

The service removes the following elements:

- Script tags and inline JavaScript
- Style tags and inline CSS
- Zendesk-specific widgets and elements (classes/IDs containing 'zendesk', 'zd-', 'widget')
- iframes (often used for embedded widgets)
- Form elements (input, button, select, textarea)
- Empty paragraphs and divs
- Zendesk-specific data attributes

## Validation

The service validates:

- Presence of frontmatter
- Required metadata fields (id, title, author, created, modified, category, section, locale, source_url)
- Content after frontmatter
- Properly closed code blocks
- Markdown link formatting
- Line length (warnings for lines > 500 characters)

## Custom Turndown Rules

The service includes custom rules for:

- **Zendesk Widget Removal**: Automatically removes Zendesk-specific elements
- **Table Optimization**: Simplifies or removes complex tables for LLM optimization
- **Image Handling**: Preserves alt text and titles for better context

## Testing

The service includes comprehensive tests:

- Unit tests for conversion edge cases
- Property-based tests for content integrity
- Validation tests for metadata completeness
- Sanitization tests for Zendesk-specific elements

## Error Handling

The service throws descriptive errors for:

- Invalid HTML input
- Conversion failures
- Validation failures
- Missing required metadata fields

All errors include context about what failed and why.
