# Zendesk to SharePoint Knowledge Base Migration

A web-based application that enables selective migration of help articles from Zendesk's "Quinn" knowledge base to SharePoint, converting content to LLM-friendly markdown format while preserving hierarchical structure.

## Features

- 📚 **Article Retrieval**: Fetch and display Zendesk articles in hierarchical format
- ✅ **Selective Migration**: Choose specific articles using an intuitive checkbox interface
- 🔄 **Content Conversion**: Transform HTML content to LLM-optimized markdown with metadata
- 📁 **Hierarchy Preservation**: Maintain folder structure from Zendesk to SharePoint
- 📊 **Progress Tracking**: Real-time migration progress with detailed error reporting
- 🔐 **Secure Authentication**: Support for Zendesk API tokens and SharePoint OAuth

## Architecture

This is a monorepo containing:

- **Frontend** (`packages/frontend`): React-based user interface with TypeScript
- **Backend** (`packages/backend`): Express.js API server with TypeScript

## Quick Start

### Prerequisites

- Node.js 18+ and npm 9+
- Zendesk account with API access
- SharePoint site with appropriate permissions

### Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd zendesk-sharepoint-migration
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   # Backend configuration
   cp packages/backend/.env.example packages/backend/.env
   # Edit packages/backend/.env with your API credentials
   
   # Frontend configuration
   cp packages/frontend/.env.example packages/frontend/.env
   # Edit packages/frontend/.env with your settings
   ```

4. Start the development servers:
   ```bash
   npm run dev
   ```

   This will start:
   - Backend API server on http://localhost:3001
   - Frontend development server on http://localhost:5173

## Development

### Project Structure

```
zendesk-sharepoint-migration/
├── packages/
│   ├── backend/                 # Express.js API server
│   │   ├── src/
│   │   │   ├── config/         # Configuration management
│   │   │   ├── types/          # TypeScript type definitions
│   │   │   ├── services/       # Business logic services
│   │   │   ├── routes/         # API route handlers
│   │   │   └── test/           # Test utilities
│   │   ├── jest.config.js      # Jest configuration
│   │   └── tsconfig.json       # TypeScript configuration
│   └── frontend/               # React frontend application
│       ├── src/
│       │   ├── components/     # Reusable React components
│       │   ├── pages/          # Page components
│       │   ├── types/          # TypeScript type definitions
│       │   ├── hooks/          # Custom React hooks
│       │   └── test/           # Test utilities
│       ├── jest.config.js      # Jest configuration
│       ├── vite.config.ts      # Vite configuration
│       └── tsconfig.json       # TypeScript configuration
├── package.json                # Root package.json with workspaces
└── tsconfig.json              # Root TypeScript configuration
```

### Available Scripts

#### Root Level
- `npm run dev` - Start both frontend and backend in development mode
- `npm run build` - Build both packages for production
- `npm run test` - Run tests for all packages
- `npm run lint` - Lint all packages

#### Backend (`packages/backend`)
- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run test` - Run Jest tests
- `npm run test:watch` - Run tests in watch mode
- `npm run test:coverage` - Run tests with coverage report

#### Frontend (`packages/frontend`)
- `npm run dev` - Start Vite development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run test` - Run Jest tests
- `npm run test:watch` - Run tests in watch mode

### Testing Strategy

The project uses a dual testing approach:

#### Unit Testing
- **Framework**: Jest with ts-jest
- **Frontend**: React Testing Library for component tests
- **Backend**: Supertest for API endpoint tests
- **Coverage**: Comprehensive coverage reporting

#### Property-Based Testing
- **Framework**: fast-check for generating test inputs
- **Purpose**: Validate universal properties across all scenarios
- **Configuration**: Minimum 100 iterations per property test
- **Integration**: Seamlessly integrated with Jest

### Environment Configuration

#### Backend Environment Variables

```bash
# Server Configuration
PORT=3001
HOST=localhost
CORS_ORIGINS=http://localhost:5173

# Zendesk API Configuration
ZENDESK_SUBDOMAIN=your-subdomain
ZENDESK_EMAIL=your-email@example.com
ZENDESK_API_TOKEN=your-api-token
ZENDESK_KNOWLEDGE_BASE_NAME=Quinn

# SharePoint API Configuration
SHAREPOINT_TENANT_ID=your-tenant-id
SHAREPOINT_CLIENT_ID=your-client-id
SHAREPOINT_CLIENT_SECRET=your-client-secret
SHAREPOINT_SITE_URL=https://your-tenant.sharepoint.com/sites/your-site
SHAREPOINT_LIBRARY_NAME=Documents

# Migration Configuration
MIGRATION_TEMP_DIRECTORY=./temp
MIGRATION_MAX_FILE_SIZE=10485760
MIGRATION_SUPPORTED_LOCALES=en-us,en-gb,fr,de,es
```

#### Frontend Environment Variables

```bash
# API Configuration
VITE_API_BASE_URL=http://localhost:3001
VITE_WS_URL=ws://localhost:3001

# Application Configuration
VITE_APP_TITLE=Zendesk to SharePoint Migration
VITE_ENABLE_DEBUG_MODE=false
```

## API Documentation

### Endpoints

- `GET /health` - Health check endpoint
- `GET /api/articles` - Fetch Zendesk articles hierarchy
- `POST /api/migration` - Start migration process
- `GET /api/migration/:id/progress` - Get migration progress
- `POST /api/migration/:id/retry` - Retry failed articles

### WebSocket Events

- `progress` - Real-time migration progress updates
- `error` - Migration error notifications
- `completion` - Migration completion summary

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Make your changes and add tests
4. Run the test suite: `npm run test`
5. Run the linter: `npm run lint`
6. Commit your changes: `git commit -am 'Add your feature'`
7. Push to the branch: `git push origin feature/your-feature`
8. Submit a pull request

### Code Style

- TypeScript for all code
- ESLint for code linting
- Prettier for code formatting
- Conventional commits for commit messages

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions:

1. Check the documentation in the `/docs` folder
2. Review existing issues in the GitHub repository
3. Create a new issue with detailed information about your problem

## Roadmap

- [x] Project structure and core interfaces
- [ ] Authentication manager service
- [ ] Article fetcher service
- [ ] Content converter service
- [ ] SharePoint uploader service
- [ ] React frontend components
- [ ] Real-time progress tracking
- [ ] End-to-end integration
- [ ] Performance optimization
- [ ] Advanced error handling