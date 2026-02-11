/**
 * WebSocket handler for real-time migration progress updates
 */

import { WebSocket, WebSocketServer } from 'ws';
import { Server } from 'http';
import { MigrationService } from '../services/MigrationService';

interface WebSocketClient extends WebSocket {
  migrationId?: string;
  isAlive?: boolean;
}

export class MigrationWebSocketServer {
  private wss: WebSocketServer;
  private clients: Map<string, Set<WebSocketClient>>;
  private migrations: Map<string, MigrationService>;
  private heartbeatInterval?: NodeJS.Timeout;

  constructor(server: Server) {
    this.wss = new WebSocketServer({ 
      server,
      path: '/ws/migration',
    });
    this.clients = new Map();
    this.migrations = new Map();

    this.setupWebSocketServer();
    this.startHeartbeat();
  }

  /**
   * Setup WebSocket server and event handlers
   */
  private setupWebSocketServer(): void {
    this.wss.on('connection', (ws: WebSocketClient, req) => {
      console.log('WebSocket client connected');

      // Mark client as alive
      ws.isAlive = true;

      // Handle pong responses
      ws.on('pong', () => {
        ws.isAlive = true;
      });

      // Handle messages from client
      ws.on('message', (data: Buffer) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleClientMessage(ws, message);
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
          ws.send(JSON.stringify({
            type: 'error',
            message: 'Invalid message format',
          }));
        }
      });

      // Handle client disconnect
      ws.on('close', () => {
        console.log('WebSocket client disconnected');
        this.removeClient(ws);
      });

      // Handle errors
      ws.on('error', (error) => {
        console.error('WebSocket error:', error);
        this.removeClient(ws);
      });

      // Send welcome message
      ws.send(JSON.stringify({
        type: 'connected',
        message: 'Connected to migration WebSocket server',
      }));
    });
  }

  /**
   * Handle messages from WebSocket clients
   */
  private handleClientMessage(ws: WebSocketClient, message: any): void {
    const { type, migrationId } = message;

    switch (type) {
      case 'subscribe':
        this.subscribeToMigration(ws, migrationId);
        break;

      case 'unsubscribe':
        this.unsubscribeFromMigration(ws, migrationId);
        break;

      case 'ping':
        ws.send(JSON.stringify({ type: 'pong' }));
        break;

      default:
        ws.send(JSON.stringify({
          type: 'error',
          message: `Unknown message type: ${type}`,
        }));
    }
  }

  /**
   * Subscribe client to migration updates
   */
  private subscribeToMigration(ws: WebSocketClient, migrationId: string): void {
    if (!migrationId) {
      ws.send(JSON.stringify({
        type: 'error',
        message: 'Migration ID is required',
      }));
      return;
    }

    // Store client subscription
    ws.migrationId = migrationId;

    if (!this.clients.has(migrationId)) {
      this.clients.set(migrationId, new Set());
    }
    this.clients.get(migrationId)!.add(ws);

    // Send confirmation
    ws.send(JSON.stringify({
      type: 'subscribed',
      migrationId,
    }));

    console.log(`Client subscribed to migration ${migrationId}`);
  }

  /**
   * Unsubscribe client from migration updates
   */
  private unsubscribeFromMigration(ws: WebSocketClient, migrationId: string): void {
    if (!migrationId) {
      return;
    }

    const clients = this.clients.get(migrationId);
    if (clients) {
      clients.delete(ws);
      if (clients.size === 0) {
        this.clients.delete(migrationId);
      }
    }

    ws.migrationId = undefined;

    ws.send(JSON.stringify({
      type: 'unsubscribed',
      migrationId,
    }));

    console.log(`Client unsubscribed from migration ${migrationId}`);
  }

  /**
   * Remove client from all subscriptions
   */
  private removeClient(ws: WebSocketClient): void {
    if (ws.migrationId) {
      this.unsubscribeFromMigration(ws, ws.migrationId);
    }
  }

  /**
   * Register a migration service for progress updates
   */
  registerMigration(migrationService: MigrationService): void {
    const migrationId = migrationService.getMigrationId();
    this.migrations.set(migrationId, migrationService);

    // Listen for progress updates
    migrationService.on('progress', (progress) => {
      this.broadcastToMigration(migrationId, {
        type: 'progress',
        data: progress,
      });
    });

    // Listen for completion
    migrationService.on('completed', (progress) => {
      this.broadcastToMigration(migrationId, {
        type: 'completed',
        data: progress,
      });
    });

    // Listen for errors
    migrationService.on('error', (error) => {
      this.broadcastToMigration(migrationId, {
        type: 'error',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    });

    // Listen for cancellation
    migrationService.on('cancelled', () => {
      this.broadcastToMigration(migrationId, {
        type: 'cancelled',
      });
    });

    // Listen for audit logs
    migrationService.on('log', (logEntry) => {
      this.broadcastToMigration(migrationId, {
        type: 'log',
        data: logEntry,
      });
    });
  }

  /**
   * Broadcast message to all clients subscribed to a migration
   */
  private broadcastToMigration(migrationId: string, message: any): void {
    const clients = this.clients.get(migrationId);
    if (!clients) {
      return;
    }

    const messageStr = JSON.stringify(message);

    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(messageStr);
      }
    });
  }

  /**
   * Start heartbeat to detect dead connections
   */
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      this.wss.clients.forEach((ws: WebSocket) => {
        const client = ws as WebSocketClient;

        if (client.isAlive === false) {
          console.log('Terminating dead WebSocket connection');
          this.removeClient(client);
          return client.terminate();
        }

        client.isAlive = false;
        client.ping();
      });
    }, 30000); // 30 seconds
  }

  /**
   * Cleanup and close WebSocket server
   */
  close(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }

    this.wss.clients.forEach((client) => {
      client.close();
    });

    this.wss.close();
  }
}
