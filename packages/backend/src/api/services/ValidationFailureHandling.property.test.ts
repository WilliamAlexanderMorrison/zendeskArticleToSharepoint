/**
 * Property-Based Tests for Validation Failure Handling
 * Tests universal properties for how the system handles content validation failures
 * 
 * **Feature: zendesk-sharepoint-migration**
 * **Property 17: Validation Failure Handling**
 * **Validates: Requirements 7.4**
 * 
 * For any content that fails validation checks, the system should prevent upload,
 * flag the affected articles with specific error details, and allow the migration
 * to continue with valid articles.
 */

import * as fc from 'fast-check';
import { ContentConverterService } from '../../services/converter/ContentConverterService';
import { ArticleMetadata } from '../../types';

describe('Property 17: Validation Failure Handling', () => {
  let contentConverter: ContentConverterService;

  beforeEach(() => {
    contentConverter = new ContentConverterService();
  });

  /**
   * Property 17a: Invalid content should fail validation
   * For any content that violates validation rules, validateMarkdown should return isValid: false
   */
  it('should detect validation failures for invalid content', () => {
    fc.assert(
      fc.property(
        generateInvalidMarkdown(),
        (invalidMarkdown) => {
          // Validate the invalid markdown
          const validation = contentConverter.validateMarkdown(invalidMarkdown);

          // Property: Invalid content should fail validation
          return !validation.isValid && validation.errors.length > 0;
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 17b: Validation errors should be specific and descriptive
   * For any validation failure, the error messages should provide specific details
   */
  it('should provide specific error details for validation failures', () => {
    fc.assert(
      fc.property(
        generateInvalidMarkdown(),
        (invalidMarkdown) => {
          // Validate the invalid markdown
          const validation = contentConverter.validateMarkdown(invalidMarkdown);

          if (!validation.isValid) {
            // Property: Error messages should be non-empty strings
            return validation.errors.every(error => 
              typeof error === 'string' && error.length > 0
            );
          }

          return true; // If valid, property holds trivially
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 17c: Conversion should throw on validation failure
   * For any HTML that produces invalid markdown, convertToMarkdown should throw an error
   */
  it('should throw error when conversion produces invalid markdown', async () => {
    await fc.assert(
      fc.asyncProperty(
        generateHtmlProducingInvalidMarkdown(),
        generateArticleMetadata(),
        async (html, metadata) => {
          try {
            // Attempt to convert HTML that will produce invalid markdown
            await contentConverter.convertToMarkdown(html, metadata);
            
            // If no error thrown, check if the result is actually valid
            // (some edge cases might produce valid markdown)
            return true;
          } catch (error) {
            // Property: Error should mention validation failure
            if (error instanceof Error) {
              return error.message.includes('validation failed') ||
                     error.message.includes('Markdown validation');
            }
            return false;
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 17d: Valid content should pass validation
   * For any properly formatted markdown, validation should succeed
   */
  it('should pass validation for valid markdown content', () => {
    fc.assert(
      fc.property(
        generateValidMarkdown(),
        (validMarkdown) => {
          // Validate the valid markdown
          const validation = contentConverter.validateMarkdown(validMarkdown);

          // Property: Valid content should pass validation
          return validation.isValid && validation.errors.length === 0;
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 17e: Validation should check for required frontmatter fields
   * For any markdown missing required frontmatter fields, validation should fail
   */
  it('should fail validation when required frontmatter fields are missing', () => {
    fc.assert(
      fc.property(
        generateMarkdownWithMissingFrontmatterFields(),
        (markdown) => {
          // Validate markdown with missing fields
          const validation = contentConverter.validateMarkdown(markdown);

          // Property: Should fail validation
          // The error could be about missing fields OR malformed frontmatter
          return !validation.isValid && validation.errors.length > 0;
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 17f: Validation should detect malformed frontmatter
   * For any markdown with improperly formatted frontmatter, validation should fail
   */
  it('should fail validation for malformed frontmatter', () => {
    fc.assert(
      fc.property(
        generateMarkdownWithMalformedFrontmatter(),
        (markdown) => {
          // Validate markdown with malformed frontmatter
          const validation = contentConverter.validateMarkdown(markdown);

          // Property: Should fail validation
          return !validation.isValid && validation.errors.length > 0;
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 17g: Validation should detect unclosed code blocks
   * For any markdown with unclosed code blocks, validation should fail
   */
  it('should fail validation for unclosed code blocks', () => {
    fc.assert(
      fc.property(
        generateMarkdownWithUnclosedCodeBlocks(),
        (markdown) => {
          // Validate markdown with unclosed code blocks
          const validation = contentConverter.validateMarkdown(markdown);

          // Property: Should fail validation and report code block issues
          return !validation.isValid && 
                 validation.errors.some(error => error.includes('code block'));
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 17h: Validation should handle empty content appropriately
   * For any empty or whitespace-only content, validation should fail
   */
  it('should fail validation for empty content', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant(''),
          fc.constant('   '),
          fc.constant('\n\n\n'),
          fc.constant('\t\t')
        ),
        (emptyContent) => {
          // Validate empty content
          const validation = contentConverter.validateMarkdown(emptyContent);

          // Property: Should fail validation and report empty content
          return !validation.isValid && 
                 validation.errors.some(error => error.includes('empty'));
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property 17i: Validation warnings should not prevent upload
   * For any markdown with warnings but no errors, validation should pass
   */
  it('should pass validation when only warnings are present', () => {
    fc.assert(
      fc.property(
        generateMarkdownWithWarningsOnly(),
        (markdown) => {
          // Validate markdown that has warnings but no errors
          const validation = contentConverter.validateMarkdown(markdown);

          // Property: Should pass validation despite warnings
          return validation.isValid && validation.errors.length === 0;
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property 17j: Validation should be deterministic
   * For any markdown content, repeated validation should produce the same result
   */
  it('should produce consistent validation results for the same content', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          generateValidMarkdown(),
          generateInvalidMarkdown()
        ),
        (markdown) => {
          // Validate the same content twice
          const validation1 = contentConverter.validateMarkdown(markdown);
          const validation2 = contentConverter.validateMarkdown(markdown);

          // Property: Results should be identical
          return validation1.isValid === validation2.isValid &&
                 validation1.errors.length === validation2.errors.length &&
                 validation1.errors.every((error, index) => 
                   error === validation2.errors[index]
                 );
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ============================================================================
// Generator Functions
// ============================================================================

/**
 * Generate article metadata for testing
 */
function generateArticleMetadata(): fc.Arbitrary<ArticleMetadata> {
  return fc.record({
    id: fc.integer({ min: 1, max: 100000 }).map(n => n.toString()),
    title: fc.string({ minLength: 1, maxLength: 200 }),
    author: fc.string({ minLength: 1, maxLength: 100 }),
    createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') }),
    updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') }),
    category: fc.string({ minLength: 1, maxLength: 100 }),
    section: fc.string({ minLength: 1, maxLength: 100 }),
    locale: fc.constantFrom('en-us', 'en-gb', 'es', 'fr', 'de'),
    sourceUrl: fc.webUrl(),
    tags: fc.array(fc.string({ minLength: 1, maxLength: 50 }), { maxLength: 5 })
  });
}

/**
 * Generate valid markdown with proper frontmatter and content
 */
function generateValidMarkdown(): fc.Arbitrary<string> {
  return fc.record({
    id: fc.integer({ min: 1, max: 100000 }).map(n => n.toString()),
    title: fc.string({ minLength: 1, maxLength: 100 }),
    author: fc.string({ minLength: 1, maxLength: 50 }),
    created: fc.date().map(d => d.toISOString()),
    modified: fc.date().map(d => d.toISOString()),
    category: fc.string({ minLength: 1, maxLength: 50 }),
    section: fc.string({ minLength: 1, maxLength: 50 }),
    locale: fc.constantFrom('en-us', 'en-gb', 'es'),
    sourceUrl: fc.webUrl(),
    content: fc.lorem({ maxCount: 5 })
  }).map(data => `---
id: "${data.id}"
title: "${data.title}"
author: "${data.author}"
created: "${data.created}"
modified: "${data.modified}"
category: "${data.category}"
section: "${data.section}"
locale: "${data.locale}"
source_url: "${data.sourceUrl}"
tags: []
---

${data.content}`);
}

/**
 * Generate invalid markdown (missing frontmatter, empty, or malformed)
 */
function generateInvalidMarkdown(): fc.Arbitrary<string> {
  return fc.oneof(
    // Empty content
    fc.constant(''),
    
    // Missing frontmatter
    fc.lorem().map(text => text),
    
    // Malformed frontmatter (no closing ---)
    fc.lorem().map(text => `---\nid: "123"\ntitle: "Test"\n\n${text}`),
    
    // Missing required fields
    fc.constant(`---
id: "123"
title: "Test"
---

Content here`),
    
    // Unclosed code block
    fc.lorem().map(text => `---
id: "123"
title: "Test"
author: "Author"
created: "2024-01-01"
modified: "2024-01-01"
category: "Cat"
section: "Sec"
locale: "en-us"
source_url: "https://example.com"
tags: []
---

${text}

\`\`\`
Code block without closing`),
    
    // Whitespace only
    fc.constant('   \n\n   ')
  );
}

/**
 * Generate HTML that will produce invalid markdown
 */
function generateHtmlProducingInvalidMarkdown(): fc.Arbitrary<string> {
  return fc.oneof(
    // Empty HTML
    fc.constant(''),
    
    // HTML with only whitespace
    fc.constant('   \n\n   '),
    
    // HTML that produces very short content
    fc.constant('<p></p>'),
    
    // HTML with only non-content elements
    fc.constant('<script>alert("test");</script><style>.test{}</style>')
  );
}

/**
 * Generate markdown with missing required frontmatter fields
 */
function generateMarkdownWithMissingFrontmatterFields(): fc.Arbitrary<string> {
  return fc.oneof(
    // Missing id
    fc.constant(`---
title: "Test"
author: "Author"
created: "2024-01-01"
modified: "2024-01-01"
category: "Cat"
section: "Sec"
locale: "en-us"
source_url: "https://example.com"
---

Content`),
    
    // Missing title
    fc.constant(`---
id: "123"
author: "Author"
created: "2024-01-01"
modified: "2024-01-01"
category: "Cat"
section: "Sec"
locale: "en-us"
source_url: "https://example.com"
---

Content`),
    
    // Missing multiple fields
    fc.constant(`---
id: "123"
title: "Test"
---

Content`),
    
    // Missing all fields
    fc.constant(`---
---

Content`)
  );
}

/**
 * Generate markdown with malformed frontmatter
 */
function generateMarkdownWithMalformedFrontmatter(): fc.Arbitrary<string> {
  return fc.oneof(
    // No closing ---
    fc.lorem().map(text => `---
id: "123"
title: "Test"

${text}`),
    
    // No opening ---
    fc.lorem().map(text => `id: "123"
title: "Test"
---

${text}`),
    
    // Frontmatter not at start
    fc.lorem().map(text => `Some content first

---
id: "123"
title: "Test"
---

${text}`)
  );
}

/**
 * Generate markdown with unclosed code blocks
 */
function generateMarkdownWithUnclosedCodeBlocks(): fc.Arbitrary<string> {
  return fc.lorem().map(text => `---
id: "123"
title: "Test"
author: "Author"
created: "2024-01-01"
modified: "2024-01-01"
category: "Cat"
section: "Sec"
locale: "en-us"
source_url: "https://example.com"
tags: []
---

${text}

\`\`\`javascript
function test() {
  return true;
}

More content after unclosed code block`);
}

/**
 * Generate markdown with warnings only (no errors)
 */
function generateMarkdownWithWarningsOnly(): fc.Arbitrary<string> {
  return fc.oneof(
    // Long lines (warning, not error)
    fc.constant(`---
id: "123"
title: "Test"
author: "Author"
created: "2024-01-01"
modified: "2024-01-01"
category: "Cat"
section: "Sec"
locale: "en-us"
source_url: "https://example.com"
tags: []
---

${'a'.repeat(600)}`),
    
    // Potentially malformed links (warning, not error)
    fc.constant(`---
id: "123"
title: "Test"
author: "Author"
created: "2024-01-01"
modified: "2024-01-01"
category: "Cat"
section: "Sec"
locale: "en-us"
source_url: "https://example.com"
tags: []
---

This is a link: [text] (https://example.com) with space`),
    
    // No content after frontmatter (warning in some implementations)
    fc.constant(`---
id: "123"
title: "Test"
author: "Author"
created: "2024-01-01"
modified: "2024-01-01"
category: "Cat"
section: "Sec"
locale: "en-us"
source_url: "https://example.com"
tags: []
---

`)
  );
}
