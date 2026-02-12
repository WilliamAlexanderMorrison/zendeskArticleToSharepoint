/**
 * Article routes for fetching Zendesk articles
 */

import { Router, Request, Response, NextFunction } from 'express';
import { ArticleFetcherService } from '../../services/fetcher/ArticleFetcherService';
import { AuthenticationManager } from '../../services/auth/AuthenticationManager';
import { appConfig } from '../../config';
import * as fs from 'fs/promises';
import * as path from 'path';

const router = Router();

/**
 * GET /api/articles
 * Fetch all articles from Zendesk knowledge base
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { knowledgeBase = appConfig.zendesk.knowledgeBaseName } = req.query;

    // Initialize services
    const authManager = new AuthenticationManager();
    const articleFetcher = new ArticleFetcherService(authManager);

    // Fetch articles
    const hierarchy = await articleFetcher.fetchAllArticles(knowledgeBase as string);

    res.json({
      success: true,
      data: {
        knowledgeBaseName: hierarchy.knowledgeBaseName,
        totalArticles: hierarchy.totalArticles,
        categories: hierarchy.categories,
        lastUpdated: hierarchy.lastUpdated,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/articles/:id
 * Fetch a specific article by ID
 */
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    // Initialize services
    const authManager = new AuthenticationManager();
    const articleFetcher = new ArticleFetcherService(authManager);

    // Fetch article content
    const article = await articleFetcher.fetchArticleContent(id);

    res.json({
      success: true,
      data: article,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/articles/debug/dump
 * Debug endpoint to dump raw Zendesk API responses to files
 */
router.get('/debug/dump', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { knowledgeBase = appConfig.zendesk.knowledgeBaseName } = req.query;

    // Initialize services
    const authManager = new AuthenticationManager();
    const articleFetcher = new ArticleFetcherService(authManager);

    // Fetch and dump raw data
    const dumpResult = await articleFetcher.dumpRawZendeskData(knowledgeBase as string);

    res.json({
      success: true,
      data: dumpResult,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
