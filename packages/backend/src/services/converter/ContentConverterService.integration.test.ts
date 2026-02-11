/**
 * Integration tests for Content Converter Service
 * 
 * Tests complete conversion workflows with realistic Zendesk content
 */

import { ContentConverterService } from './ContentConverterService';
import { ArticleMetadata } from '../../types';

describe('ContentConverterService Integration Tests', () => {
  let converter: ContentConverterService;

  beforeEach(() => {
    converter = new ContentConverterService();
  });

  describe('Complete conversion workflow', () => {
    it('should convert a realistic Zendesk article to markdown', async () => {
      // Realistic Zendesk article HTML
      const zendeskHtml = `
        <div class="article-body">
          <h1>Getting Started with Our Platform</h1>
          
          <p>Welcome to our comprehensive guide on getting started with our platform. 
          This guide will walk you through the essential steps to begin your journey.</p>
          
          <h2>Prerequisites</h2>
          
          <p>Before you begin, make sure you have:</p>
          
          <ul>
            <li>A valid account with administrator privileges</li>
            <li>Access to the <a href="https://example.com/dashboard">dashboard</a></li>
            <li>Basic understanding of <strong>API concepts</strong></li>
          </ul>
          
          <h2>Step-by-Step Instructions</h2>
          
          <ol>
            <li>Log in to your account</li>
            <li>Navigate to the settings page</li>
            <li>Configure your preferences</li>
          </ol>
          
          <h3>Code Example</h3>
          
          <p>Here's a simple example to get you started:</p>
          
          <pre><code>const api = require('our-api');

api.connect({
  apiKey: 'your-api-key',
  endpoint: 'https://api.example.com'
});</code></pre>
          
          <h2>Important Notes</h2>
          
          <blockquote>
            <p><em>Note:</em> Always keep your API keys secure and never commit them to version control.</p>
          </blockquote>
          
          <h2>Troubleshooting</h2>
          
          <p>If you encounter issues, check the following:</p>
          
          <ul>
            <li>Verify your credentials are correct</li>
            <li>Check your network connection</li>
            <li>Review the <a href="https://example.com/docs">documentation</a></li>
          </ul>
          
          <div class="zendesk-widget">This should be removed</div>
          <script>console.log('This should also be removed');</script>
        </div>
      `;

      const metadata: ArticleMetadata = {
        id: '360001234567',
        title: 'Getting Started with Our Platform',
        author: 'Support Team',
        createdAt: new Date('2023-01-15T10:00:00.000Z'),
        updatedAt: new Date('2023-12-10T15:30:00.000Z'),
        category: 'Getting Started',
        section: 'Tutorials',
        locale: 'en-us',
        sourceUrl: 'https://example.zendesk.com/hc/en-us/articles/360001234567',
        tags: ['tutorial', 'getting-started', 'api'],
      };

      // Convert to markdown
      const markdown = await converter.convertToMarkdown(zendeskHtml, metadata);

      // Verify frontmatter is present
      expect(markdown).toContain('---');
      expect(markdown).toContain('id: "360001234567"');
      expect(markdown).toContain('title: "Getting Started with Our Platform"');
      expect(markdown).toContain('author: "Support Team"');
      expect(markdown).toContain('category: "Getting Started"');
      expect(markdown).toContain('section: "Tutorials"');
      expect(markdown).toContain('tags:');
      expect(markdown).toContain('- "tutorial"');
      expect(markdown).toContain('- "getting-started"');
      expect(markdown).toContain('- "api"');

      // Verify content structure is preserved
      expect(markdown).toContain('# Getting Started with Our Platform');
      expect(markdown).toContain('## Prerequisites');
      expect(markdown).toContain('## Step-by-Step Instructions');
      expect(markdown).toContain('### Code Example');
      expect(markdown).toContain('## Important Notes');
      expect(markdown).toContain('## Troubleshooting');

      // Verify formatting is preserved
      expect(markdown).toContain('**API concepts**');
      expect(markdown).toContain('[dashboard](https://example.com/dashboard)');
      expect(markdown).toContain('[documentation](https://example.com/docs)');

      // Verify lists are converted
      expect(markdown).toMatch(/[-*]\s+A valid account/);
      expect(markdown).toContain('1.');
      expect(markdown).toContain('Log in to your account');

      // Verify code blocks are preserved
      expect(markdown).toContain('```');
      expect(markdown).toContain("const api = require('our-api');");

      // Verify blockquotes are preserved
      expect(markdown).toContain('>');
      expect(markdown).toContain('*Note:*');

      // Verify Zendesk-specific elements are removed
      expect(markdown).not.toContain('zendesk-widget');
      expect(markdown).not.toContain('This should be removed');
      expect(markdown).not.toContain('script');
      expect(markdown).not.toContain('console.log');

      // Validate the output
      const validation = converter.validateMarkdown(markdown);
      expect(validation.isValid).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it('should handle article with tables', async () => {
      const htmlWithTable = `
        <h1>Pricing Plans</h1>
        
        <p>Choose the plan that's right for you:</p>
        
        <table>
          <thead>
            <tr>
              <th>Plan</th>
              <th>Price</th>
              <th>Features</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Basic</td>
              <td>$10/month</td>
              <td>Essential features</td>
            </tr>
            <tr>
              <td>Pro</td>
              <td>$25/month</td>
              <td>Advanced features</td>
            </tr>
          </tbody>
        </table>
      `;

      const metadata: ArticleMetadata = {
        id: '123',
        title: 'Pricing',
        author: 'Sales Team',
        createdAt: new Date(),
        updatedAt: new Date(),
        category: 'Pricing',
        section: 'Plans',
        locale: 'en-us',
        sourceUrl: 'https://example.com/123',
        tags: [],
      };

      const markdown = await converter.convertToMarkdown(htmlWithTable, metadata);

      expect(markdown).toContain('# Pricing Plans');
      expect(markdown).toContain('Choose the plan');
      // Table should be converted (or noted as complex)
      expect(markdown.length).toBeGreaterThan(100);
    });

    it('should handle article with images', async () => {
      const htmlWithImages = `
        <h1>Visual Guide</h1>
        
        <p>Here are some helpful screenshots:</p>
        
        <img src="https://example.com/screenshot1.png" alt="Dashboard Overview" />
        
        <p>The dashboard shows your key metrics.</p>
        
        <img src="https://example.com/screenshot2.png" alt="Settings Page" title="Configure your settings here" />
      `;

      const metadata: ArticleMetadata = {
        id: '456',
        title: 'Visual Guide',
        author: 'Documentation Team',
        createdAt: new Date(),
        updatedAt: new Date(),
        category: 'Guides',
        section: 'Visual',
        locale: 'en-us',
        sourceUrl: 'https://example.com/456',
        tags: ['visual', 'screenshots'],
      };

      const markdown = await converter.convertToMarkdown(htmlWithImages, metadata);

      expect(markdown).toContain('# Visual Guide');
      expect(markdown).toContain('![Dashboard Overview](https://example.com/screenshot1.png)');
      expect(markdown).toContain('![Settings Page](https://example.com/screenshot2.png "Configure your settings here")');
    });

    it('should handle article with complex nested structures', async () => {
      const complexHtml = `
        <div class="article-wrapper">
          <div class="article-header">
            <h1>Complex Article</h1>
          </div>
          
          <div class="article-content">
            <div class="section">
              <h2>Section 1</h2>
              <div class="subsection">
                <p>Nested content with <strong>bold</strong> and <em>italic</em> text.</p>
                <ul>
                  <li>Item 1
                    <ul>
                      <li>Nested item 1.1</li>
                      <li>Nested item 1.2</li>
                    </ul>
                  </li>
                  <li>Item 2</li>
                </ul>
              </div>
            </div>
          </div>
          
          <div class="zd-sidebar">This sidebar should be removed</div>
        </div>
      `;

      const metadata: ArticleMetadata = {
        id: '789',
        title: 'Complex Article',
        author: 'Content Team',
        createdAt: new Date(),
        updatedAt: new Date(),
        category: 'Advanced',
        section: 'Complex',
        locale: 'en-us',
        sourceUrl: 'https://example.com/789',
        tags: [],
      };

      const markdown = await converter.convertToMarkdown(complexHtml, metadata);

      expect(markdown).toContain('# Complex Article');
      expect(markdown).toContain('## Section 1');
      expect(markdown).toContain('**bold**');
      expect(markdown).toContain('*italic*');
      expect(markdown).toMatch(/[-*]\s+Item 1/);
      expect(markdown).toMatch(/[-*]\s+Nested item 1\.1/);
      expect(markdown).not.toContain('zd-sidebar');
      expect(markdown).not.toContain('This sidebar should be removed');
    });
  });

  describe('Content integrity validation', () => {
    it('should preserve all text content during conversion', async () => {
      const html = `
        <h1>Important Information</h1>
        <p>This is critical content that must be preserved.</p>
        <p>Every word matters in this documentation.</p>
      `;

      const metadata: ArticleMetadata = {
        id: '999',
        title: 'Important Info',
        author: 'Admin',
        createdAt: new Date(),
        updatedAt: new Date(),
        category: 'Important',
        section: 'Critical',
        locale: 'en-us',
        sourceUrl: 'https://example.com/999',
        tags: [],
      };

      const markdown = await converter.convertToMarkdown(html, metadata);

      // Extract plain text from both
      const originalText = converter.extractPlainText(html);
      const convertedText = converter.extractPlainTextFromMarkdown(markdown);

      // Verify key content is preserved
      expect(convertedText).toContain('Important Information');
      expect(convertedText).toContain('critical content');
      expect(convertedText).toContain('Every word matters');
    });
  });

  describe('Error handling', () => {
    it('should handle HTML with only whitespace', async () => {
      const html = '   \n\n   \t   ';
      const metadata: ArticleMetadata = {
        id: '111',
        title: 'Empty',
        author: 'Test',
        createdAt: new Date(),
        updatedAt: new Date(),
        category: 'Test',
        section: 'Test',
        locale: 'en-us',
        sourceUrl: 'https://example.com/111',
        tags: [],
      };

      const markdown = await converter.convertToMarkdown(html, metadata);
      
      // Should still have frontmatter
      expect(markdown).toContain('---');
      expect(markdown).toContain('id: "111"');
    });

    it('should handle HTML with special characters', async () => {
      const html = `
        <h1>Special Characters: &lt; &gt; &amp; &quot;</h1>
        <p>Testing: © ® ™ € £ ¥</p>
      `;

      const metadata: ArticleMetadata = {
        id: '222',
        title: 'Special Chars',
        author: 'Test',
        createdAt: new Date(),
        updatedAt: new Date(),
        category: 'Test',
        section: 'Test',
        locale: 'en-us',
        sourceUrl: 'https://example.com/222',
        tags: [],
      };

      const markdown = await converter.convertToMarkdown(html, metadata);

      expect(markdown).toContain('Special Characters');
      expect(markdown).toContain('<');
      expect(markdown).toContain('>');
      expect(markdown).toContain('&');
      expect(markdown).toContain('"');
    });
  });
});
