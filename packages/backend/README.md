# Backend - Zendesk to SharePoint Migration API

Express.js backend service that handles Zendesk API integration, content conversion, and SharePoint uploads for the migration application.

## Architecture

The backend follows a service-oriented architecture with the following components:

- **Authentication Manager**: Handles secure API authentication for both Zendesk and SharePoint
- **Article Fetcher**: Retrieves articles from Zendesk Help Center API
- **Content Converter**: Transforms HTML content to LLM-optimized markdown
- **SharePoint Uploader**: Manages file uploads to SharePoint with integrity verification
- **Hierarchy Manager**: Maintains folder structure consistency between systems

## API Endpoints

### Health Check
```
GET /health
```
Returns server health status and version information.

### Articles
```
GET /api/articles
```
Fetches the complete article hierarchy from Zendesk.

### Migration
```
POST /api/migration
Content-Type: application/json

{
  "selectedArticleIds": ["123", "456"],
  "options": {
    "preserveHierarchy": true,
    "includeMetadata": true,
    "overwriteExisting": false
  }
}
```
Starts a new migration process.

```
GET /api/migration/:id/progress
```
Gets real-time progress for an active migration.

```
POST /api/migration/:id/retry
Content-Type: application/json

{
  "articleIds": ["123", "456"]
}
```
Retries failed articles in an existing migration.

## Configuration

### Required Environment Variables

```bash
# Zendesk Configuration
ZENDESK_SUBDOMAIN=your-subdomain
ZENDESK_EMAIL=your-email@example.com
ZENDESK_API_TOKEN=your-api-token

# SharePoint Configuration
SHAREPOINT_TENANT_ID=your-tenant-id
SHAREPOINT_CLIENT_ID=your-client-id
SHAREPOINT_CLIENT_SECRET=your-client-secret
SHAREPOINT_SITE_URL=https://your-tenant.sharepoint.com/sites/your-site
SHAREPOINT_LIBRARY_NAME=Documents
```

### Optional Environment Variables

```bash
# Server Configuration
PORT=3001
HOST=localhost
CORS_ORIGINS=http://localhost:5173

# Rate Limiting
ZENDESK_RATE_LIMIT_DELAY=1000
ZENDESK_MAX_RETRIES=3

# Migration Settings
MIGRATION_TEMP_DIRECTORY=./temp
MIGRATION_MAX_FILE_SIZE=10485760
MIGRATION_CLEANUP_AFTER_MIGRATION=true
```

## Development

### Setup

```bash
cd packages/backend
npm install
cp .env.example .env
# Edit .env with your configuration
npm run dev
```

### Testing

```bash
# Run all tests
npm run test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run property-based tests
npm run test -- --testNamePattern="Property"
```

### Building

```bash
# Build for production
npm run build

# Start production server
npm run start
```

## Services

### Authentication Manager

Handles secure authentication with external APIs:

```typescript
interface AuthenticationManager {
  authenticateZendesk(credentials: ZendeskCredentials): Promise<AuthResult>;
  authenticateSharePoint(credentials: SharePointCredentials): Promise<AuthResult>;
  refreshToken(service: 'zendesk' | 'sharepoint'): Promise<string>;
  isAuthenticated(service: 'zendesk' | 'sharepoint'): boolean;
}
```

### Article Fetcher

Retrieves and processes Zendesk articles:

```typescript
interface ArticleFetcher {
  fetchAllArticles(knowledgeBaseName: string): Promise<ArticleHierarchy>;
  fetchArticleContent(articleId: string): Promise<ArticleContent>;
  buildHierarchy(articles: ZendeskArticleResponse): ArticleHierarchy;
}
```

### Content Converter

Converts HTML to markdown with metadata:

```typescript
interface ContentConverter {
  convertToMarkdown(htmlContent: string, metadata: ArticleMetadata): Promise<string>;
  addMetadataAnnotations(content: string, metadata: ArticleMetadata): string;
  validateMarkdown(content: string): ValidationResult;
}
```

### SharePoint Uploader

Manages file uploads to SharePoint:

```typescript
interface SharePointUploader {
  uploadFile(filePath: string, content: string, metadata: FileMetadata): Promise<UploadResult>;
  createFolderStructure(hierarchy: FolderStructure): Promise<void>;
  verifyUpload(filePath: string, checksum: string): Promise<boolean>;
}
```

## Error Handling

The backend implements comprehensive error handling:

- **API Communication Errors**: Retry logic with exponential backoff
- **Authentication Errors**: Clear error messages with remediation guidance
- **Content Processing Errors**: Graceful degradation with detailed logging
- **File System Errors**: Robust handling of storage and permission issues

## Security

- **Credential Management**: Secure storage and handling of API credentials
- **Input Validation**: Comprehensive validation of all API inputs
- **Rate Limiting**: Respect for external API rate limits
- **CORS Configuration**: Proper cross-origin resource sharing setup
- **Helmet Integration**: Security headers for all responses

## Monitoring

- **Health Checks**: Endpoint for monitoring service health
- **Logging**: Structured logging with configurable levels
- **Error Tracking**: Comprehensive error logging and reporting
- **Performance Metrics**: Request timing and resource usage tracking

## Deployment

### Production Build

```bash
npm run build
npm run start
```

### Docker Support

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist ./dist
EXPOSE 3001
CMD ["npm", "start"]
```

### Environment Variables for Production

Ensure all required environment variables are set in your production environment. Use a secrets management system for sensitive credentials.

## Troubleshooting

### Common Issues

1. **Authentication Failures**
   - Verify API credentials are correct
   - Check token expiration dates
   - Ensure proper permissions are granted

2. **Rate Limiting**
   - Increase `ZENDESK_RATE_LIMIT_DELAY`
   - Reduce concurrent operations
   - Monitor API usage quotas

3. **File Upload Errors**
   - Check SharePoint permissions
   - Verify folder structure exists
   - Monitor file size limits

### Debug Mode

Enable debug logging by setting:
```bash
LOG_LEVEL=debug
```

This will provide detailed information about API calls, processing steps, and error conditions.