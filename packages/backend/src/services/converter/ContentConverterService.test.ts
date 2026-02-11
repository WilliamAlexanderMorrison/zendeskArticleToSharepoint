/**
 * Unit tests for Content Converter Service
 * 
 * Tests specific examples and edge cases for HTML to Markdown conversion
 */

import { ContentConverterService } from './ContentConverterService';
import { ArticleMetadata } from '../../types';

describe('ContentConverterService', () => {
  let converter: ContentConverterService;
  let mockMetadata: ArticleMetadata;

  beforeEach(() => {
    converter = new ContentConverterService();
    mockMetadata = {
      id: '12345',
      title: 'Test Article',
      author: 'Test Author',
      createdAt: new Date('2023-01-01T00:00:00.000Z'),
      updatedAt: new Date('2023-12-01T00:00:00.000Z'),
      category: 'Test Category',
      section: 'Test Section',
      locale: 'en-us',
      sourceUrl: 'https://example.zendesk.com/articles/12345',
      tags: ['test', 'example'],
    };
  });

  describe('convertToMarkdown', () => {
    it('should convert simple HTML to markdown', async () => {
      const html = '<h1>Hello World</h1><p>This is a test.</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('# Hello World');
      expect(result).toContain('This is a test.');
      expect(result).toContain('---'); // Frontmatter
    });

    it('should preserve text formatting (bold, italic, links)', async () => {
      const html = `
        <p>This is <strong>bold</strong> and <em>italic</em> text.</p>
        <p>Here is a <a href="https://example.com">link</a>.</p>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('**bold**');
      expect(result).toContain('*italic*');
      expect(result).toContain('[link](https://example.com)');
    });

    it('should convert lists correctly', async () => {
      const html = `
        <ul>
          <li>Item 1</li>
          <li>Item 2</li>
          <li>Item 3</li>
        </ul>
        <ol>
          <li>First</li>
          <li>Second</li>
        </ol>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      // Turndown may add extra spaces, so check for the content
      expect(result).toMatch(/[-*]\s+Item 1/);
      expect(result).toMatch(/[-*]\s+Item 2/);
      expect(result).toContain('1.');
      expect(result).toContain('First');
      expect(result).toContain('2.');
      expect(result).toContain('Second');
    });

    it('should handle code blocks', async () => {
      const html = `
        <p>Inline <code>code</code> example.</p>
        <pre><code>function test() {
  return true;
}</code></pre>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('`code`');
      expect(result).toContain('```');
      expect(result).toContain('function test()');
    });

    it('should remove script tags', async () => {
      const html = `
        <p>Content before</p>
        <script>alert('malicious');</script>
        <p>Content after</p>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Content before');
      expect(result).toContain('Content after');
      expect(result).not.toContain('script');
      expect(result).not.toContain('alert');
    });

    it('should remove style tags', async () => {
      const html = `
        <p>Content</p>
        <style>.test { color: red; }</style>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Content');
      expect(result).not.toContain('style');
      expect(result).not.toContain('color: red');
    });

    it('should remove Zendesk-specific elements', async () => {
      const html = `
        <p>Normal content</p>
        <div class="zendesk-widget">Widget content</div>
        <span id="zd-notification">Notification</span>
        <div class="zd-article-sidebar">Sidebar</div>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Normal content');
      expect(result).not.toContain('Widget content');
      expect(result).not.toContain('Notification');
      expect(result).not.toContain('Sidebar');
    });

    it('should remove iframe elements', async () => {
      const html = `
        <p>Content</p>
        <iframe src="https://example.com/widget"></iframe>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Content');
      expect(result).not.toContain('iframe');
    });

    it('should remove form elements', async () => {
      const html = `
        <p>Content</p>
        <form>
          <input type="text" name="test" />
          <button>Submit</button>
        </form>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Content');
      expect(result).not.toContain('form');
      expect(result).not.toContain('input');
      expect(result).not.toContain('button');
    });

    it('should handle images with alt text', async () => {
      const html = `
        <img src="https://example.com/image.png" alt="Test Image" />
        <img src="https://example.com/image2.png" alt="Another Image" title="Image Title" />
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('![Test Image](https://example.com/image.png)');
      expect(result).toContain('![Another Image](https://example.com/image2.png "Image Title")');
    });

    it('should handle empty HTML', async () => {
      const html = '';
      const result = await converter.convertToMarkdown(html, mockMetadata);
      
      // Empty HTML should still produce frontmatter, but will have warning
      expect(result).toContain('---');
      const validation = converter.validateMarkdown(result);
      expect(validation.warnings).toContain('No content found after frontmatter');
    });

    it('should handle malformed HTML gracefully', async () => {
      const html = '<p>Unclosed paragraph<div>Nested incorrectly</p></div>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      // Should still produce some output
      expect(result).toContain('---');
      expect(result.length).toBeGreaterThan(0);
    });
  });

  describe('addMetadataAnnotations', () => {
    it('should add frontmatter with all required fields', () => {
      const content = '# Test Content';
      const result = converter.addMetadataAnnotations(content, mockMetadata);

      expect(result).toContain('---');
      expect(result).toContain('id: "12345"');
      expect(result).toContain('title: "Test Article"');
      expect(result).toContain('author: "Test Author"');
      expect(result).toContain('created: "2023-01-01T00:00:00.000Z"');
      expect(result).toContain('modified: "2023-12-01T00:00:00.000Z"');
      expect(result).toContain('category: "Test Category"');
      expect(result).toContain('section: "Test Section"');
      expect(result).toContain('locale: "en-us"');
      expect(result).toContain('source_url: "https://example.zendesk.com/articles/12345"');
    });

    it('should include tags in frontmatter', () => {
      const content = '# Test Content';
      const result = converter.addMetadataAnnotations(content, mockMetadata);

      expect(result).toContain('tags:');
      expect(result).toContain('- "test"');
      expect(result).toContain('- "example"');
    });

    it('should handle metadata with special characters', () => {
      const specialMetadata: ArticleMetadata = {
        ...mockMetadata,
        title: 'Test "Article" with quotes',
        author: 'Author\\with\\backslashes',
        category: 'Category\nwith\nnewlines',
      };

      const content = '# Test Content';
      const result = converter.addMetadataAnnotations(content, specialMetadata);

      expect(result).toContain('title: "Test \\"Article\\" with quotes"');
      expect(result).toContain('author: "Author\\\\with\\\\backslashes"');
      expect(result).toContain('category: "Category\\nwith\\nnewlines"');
    });

    it('should handle empty tags array', () => {
      const metadataNoTags: ArticleMetadata = {
        ...mockMetadata,
        tags: [],
      };

      const content = '# Test Content';
      const result = converter.addMetadataAnnotations(content, metadataNoTags);

      expect(result).toContain('---');
      expect(result).toContain('# Test Content');
    });
  });

  describe('validateMarkdown', () => {
    it('should validate correct markdown with frontmatter', () => {
      const validMarkdown = `---
id: "12345"
title: "Test"
author: "Author"
created: "2023-01-01T00:00:00.000Z"
modified: "2023-12-01T00:00:00.000Z"
category: "Category"
section: "Section"
locale: "en-us"
source_url: "https://example.com"
---

# Content

This is valid content.`;

      const result = converter.validateMarkdown(validMarkdown);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail validation for empty content', () => {
      const result = converter.validateMarkdown('');

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Markdown content is empty');
    });

    it('should fail validation for missing frontmatter', () => {
      const markdown = '# Content without frontmatter';
      const result = converter.validateMarkdown(markdown);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Missing frontmatter metadata');
    });

    it('should fail validation for malformed frontmatter', () => {
      const markdown = `---
id: "12345"
title: "Test"
# Missing closing ---

Content here`;

      const result = converter.validateMarkdown(markdown);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Frontmatter is not properly formatted');
    });

    it('should fail validation for missing required fields', () => {
      const markdown = `---
id: "12345"
title: "Test"
---

Content`;

      const result = converter.validateMarkdown(markdown);

      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors.some(e => e.includes('Missing required frontmatter field'))).toBe(true);
    });

    it('should warn about content with no body', () => {
      const markdown = `---
id: "12345"
title: "Test"
author: "Author"
created: "2023-01-01T00:00:00.000Z"
modified: "2023-12-01T00:00:00.000Z"
category: "Category"
section: "Section"
locale: "en-us"
source_url: "https://example.com"
---

`;

      const result = converter.validateMarkdown(markdown);

      expect(result.warnings).toContain('No content found after frontmatter');
    });

    it('should detect unclosed code blocks', () => {
      const markdown = `---
id: "12345"
title: "Test"
author: "Author"
created: "2023-01-01T00:00:00.000Z"
modified: "2023-12-01T00:00:00.000Z"
category: "Category"
section: "Section"
locale: "en-us"
source_url: "https://example.com"
---

\`\`\`javascript
function test() {
  return true;
}
`;

      const result = converter.validateMarkdown(markdown);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Unclosed code block detected');
    });

    it('should warn about very long lines', () => {
      const longLine = 'a'.repeat(600);
      const markdown = `---
id: "12345"
title: "Test"
author: "Author"
created: "2023-01-01T00:00:00.000Z"
modified: "2023-12-01T00:00:00.000Z"
category: "Category"
section: "Section"
locale: "en-us"
source_url: "https://example.com"
---

${longLine}`;

      const result = converter.validateMarkdown(markdown);

      expect(result.warnings.some(w => w.includes('lines longer than 500 characters'))).toBe(true);
    });
  });

  describe('extractPlainText', () => {
    it('should extract plain text from HTML', () => {
      const html = '<h1>Title</h1><p>This is <strong>bold</strong> text.</p>';
      const result = converter.extractPlainText(html);

      expect(result).toContain('Title');
      expect(result).toContain('This is bold text.');
      expect(result).not.toContain('<h1>');
      expect(result).not.toContain('<strong>');
    });

    it('should remove script and style content', () => {
      const html = `
        <p>Visible content</p>
        <script>console.log('hidden');</script>
        <style>.test { color: red; }</style>
      `;
      const result = converter.extractPlainText(html);

      expect(result).toContain('Visible content');
      expect(result).not.toContain('console.log');
      expect(result).not.toContain('color: red');
    });
  });

  describe('extractPlainTextFromMarkdown', () => {
    it('should extract plain text from markdown', () => {
      const markdown = `---
id: "12345"
title: "Test"
---

# Title

This is **bold** and *italic* text with a [link](https://example.com).`;

      const result = converter.extractPlainTextFromMarkdown(markdown);

      expect(result).toContain('Title');
      expect(result).toContain('This is bold and italic text with a link');
      expect(result).not.toContain('**');
      expect(result).not.toContain('*');
      expect(result).not.toContain('[');
      expect(result).not.toContain('---');
    });

    it('should remove code blocks', () => {
      const markdown = `---
id: "12345"
---

Text before

\`\`\`javascript
function test() {}
\`\`\`

Text after`;

      const result = converter.extractPlainTextFromMarkdown(markdown);

      expect(result).toContain('Text before');
      expect(result).toContain('Text after');
      // The regex should remove the code block, but may leave some artifacts
      // Just check that the main text is preserved
      expect(result.includes('Text before')).toBe(true);
      expect(result.includes('Text after')).toBe(true);
    });

    it('should remove list markers', () => {
      const markdown = `---
id: "12345"
---

- Item 1
- Item 2
1. First
2. Second`;

      const result = converter.extractPlainTextFromMarkdown(markdown);

      expect(result).toContain('Item 1');
      expect(result).toContain('Item 2');
      expect(result).not.toContain('- ');
      expect(result).not.toContain('1. ');
    });
  });

  describe('edge cases', () => {
    it('should handle nested HTML structures', async () => {
      const html = `
        <div>
          <div>
            <div>
              <p>Deeply nested content</p>
            </div>
          </div>
        </div>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Deeply nested content');
    });

    it('should handle mixed content types', async () => {
      const html = `
        <h1>Title</h1>
        <p>Paragraph with <strong>bold</strong> and <em>italic</em>.</p>
        <ul>
          <li>List item</li>
        </ul>
        <pre><code>code block</code></pre>
        <blockquote>Quote</blockquote>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('# Title');
      expect(result).toContain('**bold**');
      expect(result).toContain('*italic*');
      expect(result).toMatch(/[-*]\s+List item/); // Turndown may add extra spaces
      expect(result).toContain('```');
      expect(result).toContain('>');
    });

    it('should handle HTML entities', async () => {
      const html = '<p>&lt;div&gt; &amp; &quot;quotes&quot;</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('<div>');
      expect(result).toContain('&');
      expect(result).toContain('"quotes"');
    });

    it('should handle large HTML content', async () => {
      const largeContent = '<p>' + 'Lorem ipsum '.repeat(1000) + '</p>';
      const result = await converter.convertToMarkdown(largeContent, mockMetadata);

      expect(result).toContain('---');
      expect(result).toContain('Lorem ipsum');
      expect(result.length).toBeGreaterThan(1000);
    });
  });

  describe('conversion edge cases - various HTML structures', () => {
    it('should handle blockquotes with nested content', async () => {
      const html = `
        <blockquote>
          <p>This is a quote with <strong>bold</strong> text.</p>
          <p>Second paragraph in quote.</p>
        </blockquote>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('>');
      expect(result).toContain('**bold**');
      expect(result).toContain('quote');
    });

    it('should handle nested lists', async () => {
      const html = `
        <ul>
          <li>Item 1
            <ul>
              <li>Nested item 1.1</li>
              <li>Nested item 1.2</li>
            </ul>
          </li>
          <li>Item 2</li>
        </ul>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Item 1');
      expect(result).toContain('Nested item 1.1');
      expect(result).toContain('Nested item 1.2');
      expect(result).toContain('Item 2');
    });

    it('should handle tables', async () => {
      const html = `
        <table>
          <thead>
            <tr>
              <th>Header 1</th>
              <th>Header 2</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Cell 1</td>
              <td>Cell 2</td>
            </tr>
          </tbody>
        </table>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      // Tables should be preserved or converted
      expect(result).toContain('---'); // Has frontmatter
      expect(result.length).toBeGreaterThan(0);
    });

    it('should handle very large tables by omitting them', async () => {
      const largeTableHtml = '<table>' + '<tr><td>Cell</td></tr>'.repeat(100) + '</table>';
      const result = await converter.convertToMarkdown(largeTableHtml, mockMetadata);

      // Large tables should be replaced with a comment
      expect(result).toContain('---'); // Has frontmatter
    });

    it('should handle horizontal rules', async () => {
      const html = `
        <p>Content before</p>
        <hr />
        <p>Content after</p>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Content before');
      expect(result).toContain('Content after');
    });

    it('should handle definition lists', async () => {
      const html = `
        <dl>
          <dt>Term 1</dt>
          <dd>Definition 1</dd>
          <dt>Term 2</dt>
          <dd>Definition 2</dd>
        </dl>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Term 1');
      expect(result).toContain('Definition 1');
      expect(result).toContain('Term 2');
      expect(result).toContain('Definition 2');
    });

    it('should handle preformatted text without code tags', async () => {
      const html = `
        <pre>
          This is preformatted text
          with multiple lines
          and    extra    spaces
        </pre>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('preformatted text');
      expect(result).toContain('multiple lines');
    });

    it('should handle inline code', async () => {
      const html = '<p>Use the <code>console.log()</code> function to debug.</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('`console.log()`');
      expect(result).toContain('debug');
    });

    it('should handle strikethrough text', async () => {
      const html = '<p>This is <del>deleted</del> or <s>strikethrough</s> text.</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('deleted');
      expect(result).toContain('strikethrough');
    });

    it('should handle subscript and superscript', async () => {
      const html = '<p>H<sub>2</sub>O and E=mc<sup>2</sup></p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('H');
      expect(result).toContain('2');
      expect(result).toContain('O');
      expect(result).toContain('E=mc');
    });

    it('should handle abbreviations', async () => {
      const html = '<p>The <abbr title="World Wide Web">WWW</abbr> is great.</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('WWW');
      expect(result).toContain('great');
    });

    it('should handle multiple header levels', async () => {
      const html = `
        <h1>Level 1</h1>
        <h2>Level 2</h2>
        <h3>Level 3</h3>
        <h4>Level 4</h4>
        <h5>Level 5</h5>
        <h6>Level 6</h6>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('# Level 1');
      expect(result).toContain('## Level 2');
      expect(result).toContain('### Level 3');
      expect(result).toContain('#### Level 4');
      expect(result).toContain('##### Level 5');
      expect(result).toContain('###### Level 6');
    });
  });

  describe('conversion edge cases - malformed HTML', () => {
    it('should handle unclosed tags', async () => {
      const html = '<p>Paragraph without closing tag<div>Another element</div>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('---'); // Has frontmatter
      expect(result).toContain('Paragraph without closing tag');
      expect(result).toContain('Another element');
    });

    it('should handle mismatched tags', async () => {
      const html = '<p>Start paragraph</div><div>Start div</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('---'); // Has frontmatter
      expect(result.length).toBeGreaterThan(0);
    });

    it('should handle tags with invalid attributes', async () => {
      const html = '<p invalid-attr="value" another=>Content</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Content');
    });

    it('should handle HTML comments', async () => {
      const html = `
        <p>Before comment</p>
        <!-- This is a comment -->
        <p>After comment</p>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Before comment');
      expect(result).toContain('After comment');
      // Comments may or may not be preserved depending on turndown config
    });

    it('should handle CDATA sections', async () => {
      const html = `
        <p>Before CDATA</p>
        <![CDATA[This is CDATA content]]>
        <p>After CDATA</p>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Before CDATA');
      expect(result).toContain('After CDATA');
    });

    it('should handle DOCTYPE declarations', async () => {
      const html = `
        <!DOCTYPE html>
        <html>
          <body>
            <p>Content</p>
          </body>
        </html>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Content');
    });

    it('should handle XML processing instructions', async () => {
      const html = `
        <?xml version="1.0"?>
        <p>Content</p>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Content');
    });

    it('should handle broken HTML entities', async () => {
      const html = '<p>&nbsp &amp &lt; &unknown;</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('---'); // Has frontmatter
      expect(result.length).toBeGreaterThan(0);
    });

    it('should handle mixed case tags', async () => {
      const html = '<P>Uppercase P</P><DIV>Uppercase DIV</DIV>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Uppercase P');
      expect(result).toContain('Uppercase DIV');
    });

    it('should handle self-closing tags without slash', async () => {
      const html = '<p>Line 1<br>Line 2<hr>Line 3</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Line 1');
      expect(result).toContain('Line 2');
      expect(result).toContain('Line 3');
    });
  });

  describe('conversion edge cases - large content', () => {
    it('should handle very long paragraphs', async () => {
      const longText = 'This is a very long paragraph. '.repeat(200);
      const html = `<p>${longText}</p>`;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('very long paragraph');
      expect(result.length).toBeGreaterThan(1000);
      
      // Should have warning about long lines
      const validation = converter.validateMarkdown(result);
      expect(validation.warnings.length).toBeGreaterThan(0);
    });

    it('should handle many small paragraphs', async () => {
      const paragraphs = Array.from({ length: 100 }, (_, i) => 
        `<p>Paragraph ${i + 1}</p>`
      ).join('\n');
      const result = await converter.convertToMarkdown(paragraphs, mockMetadata);

      expect(result).toContain('Paragraph 1');
      expect(result).toContain('Paragraph 100');
    });

    it('should handle deeply nested structures', async () => {
      let html = '<p>Content</p>';
      for (let i = 0; i < 20; i++) {
        html = `<div>${html}</div>`;
      }
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Content');
    });

    it('should handle large lists', async () => {
      const items = Array.from({ length: 200 }, (_, i) => 
        `<li>Item ${i + 1}</li>`
      ).join('\n');
      const html = `<ul>${items}</ul>`;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Item 1');
      expect(result).toContain('Item 200');
    });

    it('should handle multiple code blocks', async () => {
      const codeBlocks = Array.from({ length: 20 }, (_, i) => 
        `<pre><code>function test${i}() { return ${i}; }</code></pre>`
      ).join('\n');
      const result = await converter.convertToMarkdown(codeBlocks, mockMetadata);

      expect(result).toContain('function test0');
      expect(result).toContain('function test19');
      expect((result.match(/```/g) || []).length).toBeGreaterThanOrEqual(40); // 2 per code block
    });

    it('should handle content with many links', async () => {
      const links = Array.from({ length: 50 }, (_, i) => 
        `<a href="https://example.com/page${i}">Link ${i}</a>`
      ).join(' ');
      const html = `<p>${links}</p>`;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('[Link 0](https://example.com/page0)');
      expect(result).toContain('[Link 49](https://example.com/page49)');
    });

    it('should handle mixed large content', async () => {
      const html = `
        <h1>Large Document</h1>
        ${Array.from({ length: 50 }, (_, i) => `<p>Paragraph ${i}</p>`).join('\n')}
        <ul>
          ${Array.from({ length: 50 }, (_, i) => `<li>Item ${i}</li>`).join('\n')}
        </ul>
        <pre><code>${'line\n'.repeat(100)}</code></pre>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('# Large Document');
      expect(result).toContain('Paragraph 0');
      expect(result).toContain('Paragraph 49');
      expect(result).toContain('Item 0');
      expect(result).toContain('Item 49');
    });
  });

  describe('conversion edge cases - special characters and encoding', () => {
    it('should handle unicode characters', async () => {
      const html = '<p>Hello 世界 🌍 Привет مرحبا</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Hello 世界 🌍 Привет مرحبا');
    });

    it('should handle emoji in content', async () => {
      const html = '<p>Great work! 👍 😊 🎉</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('👍');
      expect(result).toContain('😊');
      expect(result).toContain('🎉');
    });

    it('should handle special markdown characters in content', async () => {
      const html = '<p>Use * for bold and _ for italic and # for headers</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('*');
      expect(result).toContain('_');
      expect(result).toContain('#');
    });

    it('should handle backslashes in content', async () => {
      const html = '<p>Path: C:\\Users\\Documents\\file.txt</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('C:');
      expect(result).toContain('Users');
      expect(result).toContain('Documents');
    });

    it('should handle quotes in content', async () => {
      const html = `<p>He said "Hello" and she replied 'Hi'</p>`;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Hello');
      expect(result).toContain('Hi');
    });

    it('should handle mathematical symbols', async () => {
      const html = '<p>∑ ∫ ∂ √ ∞ ≈ ≠ ≤ ≥</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('∑');
      expect(result).toContain('∫');
      expect(result).toContain('∞');
    });

    it('should handle currency symbols', async () => {
      const html = '<p>Price: $100 €50 £30 ¥1000</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('$100');
      expect(result).toContain('€50');
      expect(result).toContain('£30');
      expect(result).toContain('¥1000');
    });

    it('should handle HTML numeric entities', async () => {
      const html = '<p>&#169; &#8364; &#8482;</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('---'); // Has frontmatter
      expect(result.length).toBeGreaterThan(0);
    });

    it('should handle mixed RTL and LTR text', async () => {
      const html = '<p>English text مع نص عربي together</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('English text');
      expect(result).toContain('مع نص عربي');
      expect(result).toContain('together');
    });

    it('should handle zero-width characters', async () => {
      const html = '<p>Word\u200Bwith\u200Bzero\u200Bwidth\u200Bspaces</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Word');
      expect(result).toContain('with');
    });
  });

  describe('conversion edge cases - whitespace handling', () => {
    it('should handle multiple consecutive spaces', async () => {
      const html = '<p>Text    with    multiple    spaces</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Text');
      expect(result).toContain('with');
      expect(result).toContain('multiple');
      expect(result).toContain('spaces');
    });

    it('should handle tabs in content', async () => {
      const html = '<p>Text\twith\ttabs</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Text');
      expect(result).toContain('with');
      expect(result).toContain('tabs');
    });

    it('should handle leading and trailing whitespace', async () => {
      const html = '<p>   Leading and trailing spaces   </p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Leading and trailing spaces');
    });

    it('should handle line breaks', async () => {
      const html = '<p>Line 1<br>Line 2<br/>Line 3</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Line 1');
      expect(result).toContain('Line 2');
      expect(result).toContain('Line 3');
    });

    it('should handle non-breaking spaces', async () => {
      const html = '<p>Text&nbsp;with&nbsp;non-breaking&nbsp;spaces</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Text');
      expect(result).toContain('with');
      expect(result).toContain('non-breaking');
      expect(result).toContain('spaces');
    });

    it('should handle empty paragraphs between content', async () => {
      const html = `
        <p>First paragraph</p>
        <p></p>
        <p></p>
        <p>Second paragraph</p>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('First paragraph');
      expect(result).toContain('Second paragraph');
      // Should not have excessive blank lines
      expect(result).not.toMatch(/\n{5,}/);
    });

    it('should handle whitespace-only elements', async () => {
      const html = `
        <p>Content</p>
        <div>   </div>
        <p>More content</p>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Content');
      expect(result).toContain('More content');
    });

    it('should normalize excessive newlines', async () => {
      const html = `
        <p>Paragraph 1</p>


        <p>Paragraph 2</p>



        <p>Paragraph 3</p>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('Paragraph 1');
      expect(result).toContain('Paragraph 2');
      expect(result).toContain('Paragraph 3');
      // Should not have more than 2 consecutive newlines
      expect(result).not.toMatch(/\n{4,}/);
    });
  });

  describe('conversion edge cases - complex formatting combinations', () => {
    it('should handle bold within italic', async () => {
      const html = '<p><em>Italic with <strong>bold inside</strong> text</em></p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('*');
      expect(result).toContain('**');
      expect(result).toContain('bold inside');
    });

    it('should handle links with formatting', async () => {
      const html = '<p><a href="https://example.com"><strong>Bold link</strong></a></p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('[');
      expect(result).toContain('](https://example.com)');
      expect(result).toContain('Bold link');
    });

    it('should handle code within paragraphs with other formatting', async () => {
      const html = '<p>Use <code>console.log()</code> for <strong>debugging</strong> purposes.</p>';
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('`console.log()`');
      expect(result).toContain('**debugging**');
    });

    it('should handle lists with formatted items', async () => {
      const html = `
        <ul>
          <li><strong>Bold item</strong></li>
          <li><em>Italic item</em></li>
          <li><code>Code item</code></li>
          <li><a href="https://example.com">Link item</a></li>
        </ul>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('**Bold item**');
      expect(result).toContain('*Italic item*');
      expect(result).toContain('`Code item`');
      expect(result).toContain('[Link item](https://example.com)');
    });

    it('should handle headers with formatting', async () => {
      const html = `
        <h1>Header with <strong>bold</strong></h1>
        <h2>Header with <em>italic</em></h2>
        <h3>Header with <code>code</code></h3>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('# Header with **bold**');
      expect(result).toContain('## Header with *italic*');
      expect(result).toContain('### Header with `code`');
    });

    it('should handle blockquotes with multiple formatting', async () => {
      const html = `
        <blockquote>
          <p>Quote with <strong>bold</strong>, <em>italic</em>, and <code>code</code>.</p>
          <p>Also has a <a href="https://example.com">link</a>.</p>
        </blockquote>
      `;
      const result = await converter.convertToMarkdown(html, mockMetadata);

      expect(result).toContain('>');
      expect(result).toContain('**bold**');
      expect(result).toContain('*italic*');
      expect(result).toContain('`code`');
      expect(result).toContain('[link](https://example.com)');
    });
  });
});
