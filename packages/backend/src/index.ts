/**
 * Main entry point for the Zendesk to SharePoint migration backend
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { appConfig, validateConfig } from './config';
import articlesRouter from './api/routes/articles';
import migrationRouter, { setWebSocketServer } from './api/routes/migration';
import exportRouter from './api/routes/export';
import { errorHandler, notFoundHandler } from './api/middleware/errorHandler';
import { MigrationWebSocketServer } from './api/websocket/MigrationWebSocket';

// Validate configuration on startup
validateConfig();

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(cors({
  origin: appConfig.server.corsOrigins,
  credentials: true,
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging middleware (development only)
if (process.env.NODE_ENV === 'development') {
  app.use((req, _res, next) => {
    console.log(`${req.method} ${req.path}`);
    next();
  });
}

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
  });
});

// API root endpoint
app.get('/api', (_req, res) => {
  res.json({
    message: 'Zendesk to SharePoint Migration API',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      articles: '/api/articles',
      migration: '/api/migration',
      export: '/api/export',
      websocket: 'ws://localhost:3000/ws/migration',
    },
  });
});

// API routes
app.use('/api/articles', articlesRouter);
app.use('/api/migration', migrationRouter);
app.use('/api/export', exportRouter);

// Error handling middleware
app.use(errorHandler);

// 404 handler (must be last)
app.use(notFoundHandler);

// Start server
const server = app.listen(appConfig.server.port, appConfig.server.host, () => {
  console.log(`🚀 Server running on http://${appConfig.server.host}:${appConfig.server.port}`);
  console.log(`📚 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔧 API endpoints available at http://${appConfig.server.host}:${appConfig.server.port}/api`);
  console.log(`🔌 WebSocket server available at ws://${appConfig.server.host}:${appConfig.server.port}/ws/migration`);
});

// Initialize WebSocket server
const wsServer = new MigrationWebSocketServer(server);
console.log('✅ WebSocket server initialized');

// Pass WebSocket server to migration routes
setWebSocketServer(wsServer);

// Graceful shutdown
const shutdown = () => {
  console.log('Shutting down gracefully...');
  
  // Close WebSocket server
  wsServer.close();
  
  // Close HTTP server
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });

  // Force shutdown after 10 seconds
  setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export default app;