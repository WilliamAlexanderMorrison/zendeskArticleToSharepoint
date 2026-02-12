/**
 * Custom hook for managing migration operations
 * Handles API calls and WebSocket updates
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { MigrationProgress } from '../types';
import { apiClient } from '../services/apiClient';
import { websocketClient } from '../services/websocketClient';

interface UseMigrationOptions {
  onProgress?: (progress: MigrationProgress) => void;
  onComplete?: (progress: MigrationProgress) => void;
  onError?: (error: Error) => void;
  onCancel?: () => void;
}

export function useMigration(options: UseMigrationOptions = {}) {
  const [migrationId, setMigrationId] = useState<string | null>(null);
  const [progress, setProgress] = useState<MigrationProgress | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [logs, setLogs] = useState<any[]>([]);
  
  const unsubscribeRefs = useRef<(() => void)[]>([]);

  /**
   * Start a new migration
   */
  const startMigration = useCallback(async (
    config: {
      selectedArticles: string[];
      sharePointUpload: {
        enabled: boolean;
      };
      localExport: {
        enabled: boolean;
        path?: string;
      };
      options?: {
        verifyIntegrity?: boolean;
        maxRetries?: number;
        batchSize?: number;
      };
    }
  ) => {
    try {
      setError(null);
      setIsActive(true);
      setLogs([]);

      // Start migration via API
      const response = await apiClient.startMigration(config);
      setMigrationId(response.migrationId);

      // Subscribe to WebSocket updates
      await websocketClient.subscribe(response.migrationId);

      // Register WebSocket handlers
      const progressUnsubscribe = websocketClient.on('progress', (message) => {
        if (message.data) {
          const progressData = {
            ...message.data,
            startTime: new Date(message.data.startTime),
            estimatedCompletion: message.data.estimatedCompletion 
              ? new Date(message.data.estimatedCompletion) 
              : undefined,
            errors: message.data.errors.map((err: any) => ({
              ...err,
              timestamp: new Date(err.timestamp),
            })),
          };
          setProgress(progressData);
          options.onProgress?.(progressData);
        }
      });

      const completedUnsubscribe = websocketClient.on('completed', (message) => {
        if (message.data) {
          const progressData = {
            ...message.data,
            startTime: new Date(message.data.startTime),
            estimatedCompletion: message.data.estimatedCompletion 
              ? new Date(message.data.estimatedCompletion) 
              : undefined,
            errors: message.data.errors.map((err: any) => ({
              ...err,
              timestamp: new Date(err.timestamp),
            })),
          };
          setProgress(progressData);
          setIsActive(false);
          options.onComplete?.(progressData);
        }
      });

      const errorUnsubscribe = websocketClient.on('error', (message) => {
        const err = new Error(message.message || 'Migration error');
        setError(err);
        setIsActive(false);
        options.onError?.(err);
      });

      const cancelledUnsubscribe = websocketClient.on('cancelled', () => {
        setIsActive(false);
        options.onCancel?.();
      });

      const logUnsubscribe = websocketClient.on('log', (message) => {
        if (message.data) {
          setLogs(prev => [...prev, {
            ...message.data,
            timestamp: new Date(message.data.timestamp),
          }]);
        }
      });

      // Store unsubscribe functions
      unsubscribeRefs.current = [
        progressUnsubscribe,
        completedUnsubscribe,
        errorUnsubscribe,
        cancelledUnsubscribe,
        logUnsubscribe,
      ];

    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to start migration');
      setError(error);
      setIsActive(false);
      options.onError?.(error);
      throw error;
    }
  }, [options]);

  /**
   * Cancel the current migration
   */
  const cancelMigration = useCallback(async () => {
    if (!migrationId) {
      return;
    }

    try {
      await apiClient.cancelMigration(migrationId);
      setIsActive(false);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to cancel migration');
      setError(error);
      throw error;
    }
  }, [migrationId]);

  /**
   * Retry failed articles
   */
  const retryFailedArticles = useCallback(async () => {
    if (!migrationId) {
      return;
    }

    try {
      setError(null);
      await apiClient.retryFailedArticles(migrationId);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to retry migration');
      setError(error);
      throw error;
    }
  }, [migrationId]);

  /**
   * Get current migration status
   */
  const refreshStatus = useCallback(async () => {
    if (!migrationId) {
      return;
    }

    try {
      const status = await apiClient.getMigrationStatus(migrationId);
      setProgress(status);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to get migration status');
      setError(error);
    }
  }, [migrationId]);

  /**
   * Cleanup on unmount
   */
  useEffect(() => {
    return () => {
      // Unsubscribe from all WebSocket handlers
      unsubscribeRefs.current.forEach(unsubscribe => unsubscribe());
      unsubscribeRefs.current = [];
      
      // Unsubscribe from migration updates
      if (migrationId) {
        websocketClient.unsubscribe(migrationId);
      }
    };
  }, [migrationId]);

  /**
   * Reset migration state
   */
  const reset = useCallback(() => {
    setMigrationId(null);
    setProgress(null);
    setIsActive(false);
    setError(null);
    setLogs([]);
    
    // Unsubscribe from all handlers
    unsubscribeRefs.current.forEach(unsubscribe => unsubscribe());
    unsubscribeRefs.current = [];
  }, []);

  return {
    migrationId,
    progress,
    isActive,
    error,
    logs,
    startMigration,
    cancelMigration,
    retryFailedArticles,
    refreshStatus,
    reset,
  };
}
