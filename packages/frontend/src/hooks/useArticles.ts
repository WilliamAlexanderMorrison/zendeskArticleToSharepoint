/**
 * Custom hook for fetching and managing articles
 */

import { useState, useEffect, useCallback } from 'react';
import { ArticleHierarchy } from '../types';
import { apiClient } from '../services/apiClient';

interface UseArticlesOptions {
  knowledgeBase?: string;
  autoFetch?: boolean;
}

export function useArticles(options: UseArticlesOptions = {}) {
  const { knowledgeBase = 'Quinn', autoFetch = true } = options;
  
  const [articles, setArticles] = useState<ArticleHierarchy | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  /**
   * Fetch articles from the API
   */
  const fetchArticles = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      const hierarchy = await apiClient.fetchArticles(knowledgeBase);
      setArticles(hierarchy);
      
      return hierarchy;
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to fetch articles');
      setError(error);
      throw error;
    } finally {
      setLoading(false);
    }
  }, [knowledgeBase]);

  /**
   * Refresh articles
   */
  const refresh = useCallback(() => {
    return fetchArticles();
  }, [fetchArticles]);

  /**
   * Auto-fetch on mount if enabled
   */
  useEffect(() => {
    if (autoFetch) {
      fetchArticles();
    }
  }, [autoFetch, fetchArticles]);

  return {
    articles,
    loading,
    error,
    fetchArticles,
    refresh,
  };
}
