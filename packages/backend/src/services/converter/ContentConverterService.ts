/**
 * Content Converter Service
 * 
 * Transforms Zendesk HTML content to LLM-optimized markdown format with proper
 * metadata annotations and sanitization.
 * 
 * Requirements: 3.1, 3.2, 3.3, 3.4, 3.5
 */

import TurndownService from 'turndown';
import type { Node as TurndownNode } from 'turndown';
import * as cheerio from 'cheerio';
import {
  ContentConverter,
  ArticleMetadata,
  ValidationResult,
} from '../../types';

export class ContentConverterService implements ContentConverter {
  private turndownService: TurndownService;

  constructor() {
    this.turndownService = this.initializeTurndownService();
  }

  /**
   * Initialize and configure the Turndown service for HTML to Markdown conversion
   */
  private initializeTurndownService(): TurndownService {
    const turndown = new TurndownService({
      headingStyle: 'atx',
      codeBlockStyle: 'fenced',
      bulletListMarker: '-',
      emDelimiter: '*',
      strongDelimiter: '**',
      linkStyle: 'inlined',
      linkReferenceStyle: 'full',
    });

    // Add custom rules for better markdown conversion
    this.addCustomTurndownRules(turndown);

    return turndown;
  }

  /**
   * Add custom rules to handle specific HTML elements
   */
  private addCustomTurndownRules(turndown: TurndownService): void {
    // Remove Zendesk-specific elements
    turndown.addRule('removeZendeskWidgets', {
      filter: (node) => {
        if (node.nodeName === 'DIV' || node.nodeName === 'SPAN') {
          const element = node as any;
          const className = element.getAttribute?.('class') || '';
          const id = element.getAttribute?.('id') || '';
          
          // Remove Zendesk-specific classes and IDs
          return (
            className.includes('zendesk') ||
            className.includes('widget') ||
            className.includes('zd-') ||
            id.includes('zendesk') ||
            id.includes('zd-')
          );
        }
        return false;
      },
      replacement: () => '', // Remove these elements entirely
    });

    // Handle tables more gracefully
    turndown.addRule('preserveTables', {
      filter: 'table',
      replacement: (content, node) => {
        // For complex tables, preserve them as HTML comments with a note
        const element = node as any;
        const tableHtml = element.outerHTML || '';
        if (tableHtml.length > 500) {
          return '\n\n<!-- Complex table omitted for LLM optimization -->\n\n';
        }
        return '\n\n' + content + '\n\n';
      },
    });

    // Handle images with alt text
    turndown.addRule('optimizeImages', {
      filter: 'img',
      replacement: (content, node) => {
        const element = node as any;
        const alt = element.getAttribute?.('alt') || 'Image';
        const src = element.getAttribute?.('src') || '';
        const title = element.getAttribute?.('title');
        
        if (title) {
          return `![${alt}](${src} "${title}")`;
        }
        return `![${alt}](${src})`;
      },
    });
  }

  /**
   * Convert HTML content to markdown with metadata annotations
   * Requirement 3.1: Transform Zendesk HTML content to plain-text markdown format
   * Requirement 3.2: Preserve text formatting including headers, lists, links, and emphasis
   * Requirement 3.3: Add metadata annotations
   */
  async convertToMarkdown(
    htmlContent: string,
    metadata: ArticleMetadata
  ): Promise<string> {
    try {
      // Step 1: Sanitize HTML content (Requirement 3.4)
      const sanitizedHtml = this.sanitizeHtml(htmlContent);

      // Step 2: Convert to markdown
      const markdownContent = this.turndownService.turndown(sanitizedHtml);

      // Step 3: Clean up the markdown
      const cleanedMarkdown = this.cleanupMarkdown(markdownContent);

      // Step 4: Add metadata annotations (Requirement 3.3)
      const annotatedMarkdown = this.addMetadataAnnotations(
        cleanedMarkdown,
        metadata
      );

      // Step 5: Validate the output (Requirement 3.5)
      const validation = this.validateMarkdown(annotatedMarkdown);
      if (!validation.isValid) {
        throw new Error(
          `Markdown validation failed: ${validation.errors.join(', ')}`
        );
      }

      return annotatedMarkdown;
    } catch (error) {
      throw new Error(
        `Failed to convert HTML to markdown: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  /**
   * Sanitize HTML content by removing Zendesk-specific elements
   * Requirement 3.4: Strip out Zendesk-specific formatting and widgets
   */
  private sanitizeHtml(htmlContent: string): string {
    const $ = cheerio.load(htmlContent);

    // Remove script tags
    $('script').remove();

    // Remove style tags
    $('style').remove();

    // Remove Zendesk-specific elements by class
    $(
      '[class*="zendesk"], [class*="widget"], [class*="zd-"], [id*="zendesk"], [id*="zd-"]'
    ).remove();

    // Remove iframe elements (often used for widgets)
    $('iframe').remove();

    // Remove form elements (not relevant for LLM consumption)
    $('form, input, button, select, textarea').remove();

    // Remove empty paragraphs and divs
    $('p:empty, div:empty').remove();

    // Clean up inline styles that might interfere
    $('[style]').removeAttr('style');

    // Remove data attributes that are Zendesk-specific
    $('[data-zendesk], [data-zd]').each((_, elem) => {
      const element = $(elem);
      const attrs = element.attr();
      if (attrs) {
        Object.keys(attrs).forEach((attr) => {
          if (attr.startsWith('data-zendesk') || attr.startsWith('data-zd')) {
            element.removeAttr(attr);
          }
        });
      }
    });

    return $.html();
  }

  /**
   * Clean up markdown content for better readability
   */
  private cleanupMarkdown(markdown: string): string {
    let cleaned = markdown;

    // Remove excessive blank lines (more than 2 consecutive)
    cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

    // Trim whitespace from each line
    cleaned = cleaned
      .split('\n')
      .map((line) => line.trimEnd())
      .join('\n');

    // Remove trailing whitespace at the end of the document
    cleaned = cleaned.trim();

    // Ensure proper spacing around headers
    cleaned = cleaned.replace(/([^\n])\n(#{1,6} )/g, '$1\n\n$2');

    // Ensure proper spacing after headers
    cleaned = cleaned.replace(/(#{1,6} .+)\n([^\n#])/g, '$1\n\n$2');

    return cleaned;
  }

  /**
   * Add metadata annotations as frontmatter
   * Requirement 3.3: Add metadata annotations including article ID, creation date,
   * last modified date, and category information
   */
  addMetadataAnnotations(content: string, metadata: ArticleMetadata): string {
    const frontmatter = this.generateFrontmatter(metadata);
    return `${frontmatter}\n\n${content}`;
  }

  /**
   * Generate YAML frontmatter from article metadata
   */
  private generateFrontmatter(metadata: ArticleMetadata): string {
    const lines = [
      '---',
      `id: "${metadata.id}"`,
      `title: "${this.escapeYamlString(metadata.title)}"`,
      `author: "${this.escapeYamlString(metadata.author)}"`,
      `created: "${metadata.createdAt.toISOString()}"`,
      `modified: "${metadata.updatedAt.toISOString()}"`,
      `category: "${this.escapeYamlString(metadata.category)}"`,
      `section: "${this.escapeYamlString(metadata.section)}"`,
      `locale: "${metadata.locale}"`,
      `source_url: "${metadata.sourceUrl}"`,
    ];

    // Add tags if present
    if (metadata.tags && metadata.tags.length > 0) {
      lines.push('tags:');
      metadata.tags.forEach((tag) => {
        lines.push(`  - "${this.escapeYamlString(tag)}"`);
      });
    }

    lines.push('---');

    return lines.join('\n');
  }

  /**
   * Escape special characters in YAML strings
   */
  private escapeYamlString(str: string): string {
    return str
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t');
  }

  /**
   * Validate markdown content
   * Requirement 3.5: Validate that the markdown output is properly formatted and readable
   */
  validateMarkdown(content: string): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check if content is empty
    if (!content || content.trim().length === 0) {
      errors.push('Markdown content is empty');
      return { isValid: false, errors, warnings };
    }

    // Check for frontmatter
    if (!content.startsWith('---')) {
      errors.push('Missing frontmatter metadata');
    }

    // Check for proper frontmatter closure
    const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);
    if (!frontmatterMatch) {
      errors.push('Frontmatter is not properly formatted');
    } else {
      // Validate required frontmatter fields
      const frontmatter = frontmatterMatch[1];
      const requiredFields = [
        'id',
        'title',
        'author',
        'created',
        'modified',
        'category',
        'section',
        'locale',
        'source_url',
      ];

      requiredFields.forEach((field) => {
        if (!frontmatter.includes(`${field}:`)) {
          errors.push(`Missing required frontmatter field: ${field}`);
        }
      });
    }

    // Check for content after frontmatter
    const contentAfterFrontmatter = content.replace(/^---\n[\s\S]*?\n---\n\n/, '');
    if (contentAfterFrontmatter.trim().length === 0) {
      warnings.push('No content found after frontmatter');
    }

    // Check for malformed markdown links
    const malformedLinks = content.match(/\[([^\]]*)\]\s+\(/g);
    if (malformedLinks) {
      warnings.push(
        `Found ${malformedLinks.length} potentially malformed markdown links with spaces`
      );
    }

    // Check for unclosed code blocks
    const codeBlockMatches = content.match(/```/g);
    if (codeBlockMatches && codeBlockMatches.length % 2 !== 0) {
      errors.push('Unclosed code block detected');
    }

    // Check for very long lines (potential formatting issues)
    const lines = content.split('\n');
    const longLines = lines.filter((line) => line.length > 500);
    if (longLines.length > 0) {
      warnings.push(
        `Found ${longLines.length} lines longer than 500 characters`
      );
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Extract plain text from HTML for comparison purposes
   */
  extractPlainText(htmlContent: string): string {
    const $ = cheerio.load(htmlContent);
    
    // Remove script and style elements
    $('script, style').remove();
    
    // Get text content
    return $('body').text().trim();
  }

  /**
   * Extract plain text from markdown for comparison purposes
   */
  extractPlainTextFromMarkdown(markdownContent: string): string {
    // Remove frontmatter
    let text = markdownContent.replace(/^---\n[\s\S]*?\n---\n\n/, '');
    
    // Remove markdown formatting
    text = text
      .replace(/#{1,6}\s+/g, '') // Headers
      .replace(/\*\*([^*]+)\*\*/g, '$1') // Bold
      .replace(/\*([^*]+)\*/g, '$1') // Italic
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Links
      .replace(/`([^`]+)`/g, '$1') // Inline code
      .replace(/```[\s\S]*?```/g, '') // Code blocks
      .replace(/^\s*[-*+]\s+/gm, '') // List markers
      .replace(/^\s*\d+\.\s+/gm, '') // Numbered list markers
      .replace(/^>\s+/gm, '') // Blockquotes
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1') // Images
      .trim();
    
    return text;
  }
}
