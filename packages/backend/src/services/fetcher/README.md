# Article Fetcher Service

## Overview

The Article Fetcher Service is responsible for retrieving articles from Zendesk's Help Center API and building a hierarchical structure for display and migration. It implements robust error handling, retry logic, and caching to ensure reliable operation.

## Features

### 1. Zendesk API Integration
- **Authentication**: Integrates with AuthenticationManager for secure API access
- **Multiple Endpoints**: Fetches categories, sections, and articles from Zendesk
- **Pagination Support**: Handles paginated responses for large knowledge bases
- **Rate Limiting**: Respects API rate limits with configurable delays

### 2. Hierarchy Building
- **Structured Data**: Converts flat API responses into hierarchical tree structure
- **Sorting**: Maintains proper ordering based on position fields
- **Relationships**: Preserves parent-child relationships between categories, sections, and articles
- **Fast Lookup**: Provides flatMap for O(1) node lookups by ID

### 3. Error Handling and Retry Logic
- **Exponential Backoff**: Implements exponential backoff for retries
- **Smart Retry**: Only retries on transient errors (rate limiting, server errors, network issues)
- **Configurable**: Retry behavior configurable via app config
- **Descriptive Errors**: Provides clear error messages with context

### 4. Caching
- **In-Memory Cache**: Caches API responses to reduce redundant calls
- **TTL Support**: Automatic cache expiration after 5 minutes
- **Cache Management**: Methods to clear cache and view statistics

## Usage

```typescript
import { ArticleFetcherService } from './services/fetcher';
import { AuthenticationManager } from './services/auth';

// Create service instance
const authManager = new AuthenticationManager();
const fetcher = new ArticleFetcherService(authManager);

// Fetch all articles and build hierarchy
const hierarchy = await fetcher.fetchAllArticles('Quinn');

// Access articles by category
hierarchy.categories.forEach(category => {
  console.log(`Category: ${category.title}`);
  category.children.forEach(section => {
    console.log(`  Section: ${section.title}`);
    section.children.forEach(article => {
      console.log(`    Article: ${article.title}`);
    });
  });
});

// Fetch specific article content
const content = await fetcher.fetchArticleContent('100');
console.log(content.htmlContent);
console.log(content.metadata);

// Manage cache
const stats = fetcher.getCacheStats();
console.log(`Cache size: ${stats.size}`);
fetcher.clearCache();
```

## API Methods

### `fetchAllArticles(knowledgeBaseName: string): Promise<ArticleHierarchy>`
Fetches all articles from the specified Zendesk knowledge base and builds a hierarchical structure.

**Parameters:**
- `knowledgeBaseName`: Name of the knowledge base (e.g., "Quinn")

**Returns:** ArticleHierarchy object containing:
- `knowledgeBaseName`: Name of the knowledge base
- `totalArticles`: Total number of articles
- `categories`: Array of top-level category nodes
- `flatMap`: Map for quick node lookups by ID
- `lastUpdated`: Timestamp of when data was fetched

### `fetchArticleContent(articleId: string): Promise<ArticleContent>`
Fetches detailed content for a specific article including metadata.

**Parameters:**
- `articleId`: ID of the article to fetch

**Returns:** ArticleContent object containing:
- `id`: Article ID
- `title`: Article title
- `htmlContent`: Full HTML content
- `metadata`: Complete metadata (author, dates, category, section, etc.)

### `buildHierarchy(response: ZendeskArticleResponse): ArticleHierarchy`
Builds a hierarchical structure from flat API responses.

**Parameters:**
- `response`: Zendesk API response containing categories, sections, and articles

**Returns:** ArticleHierarchy object

### `clearCache(): void`
Clears all cached data.

### `getCacheStats(): { size: number; keys: string[] }`
Returns cache statistics including size and cached keys.

## Error Handling

The service throws `MigrationError` for various failure scenarios:

- **FETCH_FAILED**: General fetch operation failure
- **ARTICLE_FETCH_FAILED**: Specific article fetch failure
- **ARTICLE_NOT_FOUND**: Article ID not found (404)
- **SECTION_NOT_FOUND**: Section ID not found (404)
- **CATEGORY_NOT_FOUND**: Category ID not found (404)

All errors include descriptive messages and original error details.

## Retry Logic

The service implements intelligent retry logic:

- **Retryable Errors**:
  - Network errors (ECONNREFUSED, ENOTFOUND)
  - Timeout errors (ETIMEDOUT, ECONNABORTED)
  - Rate limiting (429)
  - Server errors (5xx)

- **Non-Retryable Errors**:
  - Client errors (4xx except 429)
  - Authentication failures (401, 403)

- **Retry Configuration**:
  - Max retries: Configurable via `ZENDESK_MAX_RETRIES` (default: 3)
  - Initial delay: Configurable via `ZENDESK_RATE_LIMIT_DELAY` (default: 1000ms)
  - Backoff multiplier: 2x
  - Max delay: 30 seconds

## Testing

The service includes comprehensive test coverage:

### Unit Tests (`ArticleFetcherService.test.ts`)
- Hierarchy building with various structures
- API fetching with mocked responses
- Pagination handling
- Retry logic for different error types
- Caching behavior
- Error handling scenarios

### Integration Tests (`ArticleFetcherService.integration.test.ts`)
- Realistic knowledge base structures
- Large-scale hierarchy building
- Performance testing
- Content and metadata preservation
- Cache management

Run tests:
```bash
npm test -- ArticleFetcherService
```

## Configuration

The service uses the following configuration from `appConfig`:

```typescript
zendesk: {
  subdomain: string;           // Zendesk subdomain
  email: string;               // API user email
  apiToken: string;            // API token
  knowledgeBaseName: string;   // Knowledge base name
  rateLimitDelay: number;      // Delay between requests (ms)
  maxRetries: number;          // Maximum retry attempts
}
```

## Requirements Satisfied

This implementation satisfies the following requirements:

- **Requirement 1.1**: Retrieves all articles from Quinn knowledge base via Zendesk API
- **Requirement 1.5**: Returns descriptive error messages and retry mechanisms on failure
- **Requirement 6.3**: Implements rate limiting and retry logic for API calls

## Architecture

```
ArticleFetcherService
├── AuthenticationManager (dependency)
├── Axios Client (HTTP)
├── Cache (in-memory)
└── Retry Logic (exponential backoff)
```

## Future Enhancements

Potential improvements for future iterations:

1. **Persistent Cache**: Use Redis or similar for cache persistence
2. **Incremental Updates**: Fetch only changed articles since last sync
3. **Parallel Fetching**: Fetch multiple articles in parallel with concurrency control
4. **Webhook Support**: Listen for Zendesk webhooks for real-time updates
5. **Metrics**: Add detailed metrics for monitoring and debugging
