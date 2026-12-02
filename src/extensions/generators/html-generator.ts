/**
 * HTML Generation Module for Legal Markdown Documents
 *
 * This module provides functionality to convert the tree of a processed document
 * into well-formatted HTML documents with CSS styling, accessibility features,
 * and print optimization.
 *
 * Features:
 * - HTML from the Markdown tree of the document
 * - DOM manipulation with cheerio for enhanced formatting
 * - Custom CSS injection and styling
 * - Field highlighting for document review
 * - Print-friendly output with page break controls
 * - Responsive table handling
 * - Accessibility improvements
 *
 * @example
 * ```typescript
 * import { htmlGenerator } from './html-generator.js';
 *
 * const { ast } = await processLegalMarkdown(content);
 * const html = await htmlGenerator.generateHtml(ast, {
 *   title: 'Legal Agreement',
 *   cssPath: './styles.css',
 *   includeHighlighting: true
 * });
 * ```
 *
 * @module
 */

import { CalendarDate, toCalendarDate } from '../../core/dates/calendar-date.js';
import type { Root } from 'mdast';
import * as fs from 'fs/promises';
import { escapeHtml } from '../tracking/field-span.js';
import { logger } from '../../utils/logger.js';
import { InputReadError, LegalMarkdownError, PipelineError } from '../../errors/index.js';
import { getDefaultCss, getHighlightCss } from '../../utils/package-resources.js';
import type { MarkdownString, HtmlString } from '../../types/content-formats.js';
import { isHtml } from '../../types/content-formats.js';
import { embedCss, formatHtml } from '../../utils/html-format.js';
import { renderHtmlBody } from '../../core/pipeline/html-body.js';
import { parseMarkdown } from '../../core/pipeline/markdown-syntax.js';

/** Frontmatter keys published as <meta> tags in the HTML head (plus `title` and `lang`). */
const HEAD_META_KEYS = ['author', 'description', 'date', 'keywords'] as const;

/** Plain text for a head field, or undefined when the value is not usable there. */
function headMetaText(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof CalendarDate) return value.toJSON();
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return toCalendarDate(value).toISO();
  }
  if (Array.isArray(value) && value.every(v => typeof v === 'string')) return value.join(', ');
  return undefined;
}

/**
 * Configuration options for HTML generation
 *
 * @interface HtmlGeneratorOptions
 */
export interface HtmlGeneratorOptions {
  /** Path to custom CSS file to include in the generated HTML */
  cssPath?: string;
  /** Path to highlighting CSS file for field highlighting */
  highlightCssPath?: string;
  /** Whether to include field highlighting styles */
  includeHighlighting?: boolean;
  /** Document title for the HTML page */
  title?: string;
  /** Additional metadata to include in HTML head (only primitive values are rendered as meta tags) */
  metadata?: Record<string, unknown>;
}

/**
 * HTML Generator for Legal Markdown Documents
 *
 * Converts processed Legal Markdown content into formatted HTML documents
 * with professional styling, accessibility features, and print optimization.
 *
 * @class HtmlGenerator
 * @example
 * ```typescript
 * const generator = new HtmlGenerator();
 * const html = await generator.generateHtml(content, {
 *   title: 'Contract',
 *   includeHighlighting: true
 * });
 * ```
 */
export class HtmlGenerator {
  /**
   * Generates a complete HTML document from Legal Markdown content
   *
   * This is the main method that orchestrates the conversion process:
   * 1. Renders the tree as HTML, with or without the review markup
   * 2. Injects custom CSS and styling
   * 3. Builds a complete HTML document
   *
   * @param {Root | MarkdownString} document - The tree of a processed document (`result.ast`),
   *   or plain Markdown, which is read as it is. Never HTML
   * @param {HtmlGeneratorOptions} [options={}] - Configuration options for HTML generation
   * @returns {Promise<HtmlString>} A promise that resolves to the complete HTML document
   * @throws {Error} When HTML generation fails due to parsing or file system errors
   * @throws {Error} When HTML content is detected instead of Markdown (indicates a bug)
   *
   * @example
   * ```typescript
   * const { ast, metadata } = await processLegalMarkdown(content);
   * const html = await generator.generateHtml(ast, {
   *   title: 'Service Agreement',
   *   cssPath: './contract-styles.css',
   *   includeHighlighting: true,
   *   metadata,
   * });
   * ```
   */
  async generateHtml(
    document: Root | MarkdownString,
    options: HtmlGeneratorOptions = {}
  ): Promise<HtmlString> {
    try {
      // Runtime validation: Ensure we're not receiving HTML instead of Markdown
      if (typeof document === 'string' && isHtml(document)) {
        throw new Error(
          'generateHtml expects Markdown input, but received HTML content. ' +
            `Content preview: ${document.substring(0, 200)}...`
        );
      }

      logger.debug('Generating HTML', { options });

      const body = renderHtmlBody(
        typeof document === 'string' ? parseMarkdown(document) : document,
        { highlight: options.includeHighlighting }
      );

      // Add CSS if provided
      let cssContent = '';
      if (options.cssPath) {
        cssContent += await this.loadCss(options.cssPath);
      }
      if (options.includeHighlighting) {
        cssContent +=
          '\n' +
          (options.highlightCssPath
            ? await this.loadCss(options.highlightCssPath)
            : getHighlightCss());
      }

      // Build complete HTML document
      const completeHtml = await this.buildHtmlDocument({
        body,
        css: cssContent,
        title: options.title || 'Legal Document',
        useDefaultCss: !options.cssPath, // Only use default CSS if no custom CSS is provided
        metadata: options.metadata,
      });

      // Format the HTML using shared configuration (same as browser bundle)
      const formattedHtml = formatHtml(completeHtml);

      logger.debug('HTML generation completed', {
        htmlLength: formattedHtml.length,
      });

      return formattedHtml as HtmlString;
    } catch (error) {
      logger.debug('Error generating HTML', { error });
      if (error instanceof LegalMarkdownError) throw error;
      throw new PipelineError(
        `Failed to generate HTML: ${error instanceof Error ? error.message : String(error)}`,
        undefined,
        { cause: error }
      );
    }
  }

  /**
   * Loads CSS content from a file path
   *
   * @private
   * @param {string} cssPath - Path to the CSS file to load
   * @returns {Promise<string>} A promise that resolves to the CSS content
   * @throws {InputReadError} When the requested stylesheet cannot be read
   */
  private async loadCss(cssPath: string): Promise<string> {
    try {
      const cssContent = await fs.readFile(cssPath, 'utf-8');
      logger.debug('CSS file loaded', { cssPath, size: cssContent.length });
      return cssContent;
    } catch (error) {
      throw new InputReadError(cssPath, error, 'stylesheet');
    }
  }

  /**
   * Builds a complete HTML document with head, body, and embedded styles
   *
   * Creates a well-formed HTML5 document with:
   * - Proper DOCTYPE and meta tags
   * - Responsive viewport configuration
   * - Embedded CSS styles (base + custom)
   * - SEO-friendly metadata
   * - Print-optimized styling
   *
   * @private
   * @param {Object} options - Configuration for building the HTML document
   * @param {string} options.body - The HTML body content
   * @param {string} options.css - Custom CSS to embed
   * @param {string} options.title - Document title
   * @param {Record<string, string>} [options.metadata] - Additional metadata for HTML head
   * @returns {string} Complete HTML document as string
   */
  private async buildHtmlDocument(options: {
    body: string;
    css: string;
    title: string;
    metadata?: Record<string, unknown>;
    useDefaultCss?: boolean;
  }): Promise<string> {
    const { body, css, title, metadata = {}, useDefaultCss = true } = options;

    // Load default CSS only if no custom CSS is provided
    const defaultCss = useDefaultCss ? getDefaultCss() : '';

    // Only the closed list of head fields is published (`title` and `lang` are
    // handled separately). The rest of the frontmatter stays out of the HTML.
    const metaTags = HEAD_META_KEYS.flatMap(name => {
      const text = headMetaText(metadata[name]);
      return text === undefined ? [] : [`    <meta name="${name}" content="${escapeHtml(text)}">`];
    }).join('\n');
    const lang = headMetaText(metadata.lang) || 'en';

    return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(title)}</title>
${metaTags ? metaTags + '\n' : ''}    <style>
      /* Default CSS */
      ${embedCss(defaultCss)}

      /* Custom CSS */
      ${embedCss(css)}
    </style>
</head>
<body>
${body}
</body>
</html>`;
  }
}

/**
 * Singleton instance of HtmlGenerator for convenient importing
 * @example
 * ```typescript
 * import { htmlGenerator } from './html-generator.js';
 * const html = await htmlGenerator.generateHtml(content);
 * ```
 */
// Export singleton instance
export const htmlGenerator = new HtmlGenerator();

// Exported for testing - not part of public API
// These wrap private HtmlGenerator methods for unit test access
const _testInstance = new HtmlGenerator();
export function _buildHtmlDocument(options: {
  body: string;
  css: string;
  title: string;
  metadata?: Record<string, unknown>;
  useDefaultCss?: boolean;
}): Promise<string> {
  return (
    _testInstance as unknown as { buildHtmlDocument: (opts: typeof options) => Promise<string> }
  ).buildHtmlDocument(options);
}
