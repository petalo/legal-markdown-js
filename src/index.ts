/**
 * Main Entry Point for Legal Markdown Processing Library
 *
 * This module provides the primary API for processing Legal Markdown documents
 * with support for YAML front matter, cross-references, optional clauses, field
 * substitution, header processing, and multi-format output generation (HTML, PDF, DOCX).
 *
 * Features:
 * - YAML front matter parsing and metadata extraction
 * - Cross-reference processing and resolution
 * - Optional clause conditional rendering
 * - Field substitution with `{{field}}`, helpers and loops
 * - Header numbering and formatting
 * - Field tracking for document highlighting
 * - HTML, PDF, and DOCX generation with styling
 * - Metadata export capabilities
 *
 * @example
 * ```typescript
 * import { processLegalMarkdown, generateHtml, generatePdf } from 'legal-markdown-js';
 *
 * // Basic document processing
 * const result = await processLegalMarkdown(content, {
 *   enableFieldTracking: true,
 *   basePath: './documents'
 * });
 *
 * // Generate HTML output
 * const html = await generateHtml(content, {
 *   title: 'Legal Agreement',
 *   includeHighlighting: true
 * });
 *
 * // Generate PDF output
 * const pdf = await generatePdf(content, './output.pdf', {
 *   format: 'A4',
 *   includeHighlighting: true
 * });
 * ```
 */

import { htmlGenerator } from './extensions/generators/html-generator.js';
import { pdfGenerator } from './extensions/generators/pdf-generator.js';
import { documentTitle } from './extensions/generators/document-title.js';
import { loadPdfLogo } from './extensions/generators/logo.js';
import { LegalMarkdownOptions } from './types.js';
import {
  processLegalMarkdown as processLegalMarkdownImpl,
  type LegalMarkdownProcessorResult,
} from './extensions/remark/legal-markdown-processor.js';
import { docxGenerator } from './extensions/generators/docx-generator.js';
import {
  resolvePdfConnector,
  type PdfConnectorPreference,
  type PdfOptions,
} from './extensions/generators/pdf-connectors/index.js';
import { parseYamlFrontMatter } from './core/parsers/yaml-parser.js';
import {
  describeIgnoredCommands,
  readForceCommands,
} from './core/parsers/force-commands-parser.js';
import { resolveOptions } from './core/options/resolve-options.js';
import { resolveDocumentStylesheet } from './core/options/document-stylesheet.js';
import { generateHighlightPath } from './utils/file-naming.js';
import { logger } from './utils/logger.js';
import type { ProcessingOptions } from './types.js';
import * as fs from 'fs/promises';
import * as path from 'path';

/**
 * Resolves the options of a wrapper that produces one format. The document has a
 * say in them only with `honorForceCommands`, and never in the format itself.
 */
function resolveWrapperOptions<T extends ProcessingOptions>(
  content: string,
  format: 'html' | 'pdf' | 'docx',
  given: T
): T {
  const source = given.source ?? { name: 'document', text: content };
  const force = given.honorForceCommands
    ? readForceCommands(parseYamlFrontMatter(content, source.name).metadata ?? {})
    : null;
  const { options, unused, overridden } = resolveOptions<T>({
    given: { ...given, source, [format]: true },
    commands: force
      ? {
          ...force.commands,
          html: undefined,
          pdf: undefined,
          docx: undefined,
          outputName: undefined,
        }
      : undefined,
  });
  const ignored = force && describeIgnoredCommands([...force.ignored, ...unused]);
  if (ignored) logger.warn(ignored);
  for (const message of overridden) logger.warn(message);
  return {
    ...options,
    // Already applied
    honorForceCommands: false,
    cssPath: options.documentCss
      ? resolveDocumentStylesheet(options.documentCss, {
          dir: options.basePath ?? process.cwd(),
          roots: options.importRoots,
          source,
        })
      : options.cssPath,
  };
}

/**
 * Process Legal Markdown content using the canonical async remark pipeline.
 *
 * @param content - Raw Legal Markdown document content.
 * @param options - Optional processing settings for parsing, plugins, tracking, and exports.
 * @returns Promise resolving to processed markdown, metadata, and optional tracking statistics.
 * @throws {ValidationError | PipelineError | ParseError | ImportError | ProcessingError | YamlParsingError | PdfDependencyError}
 * Throws typed processing errors when parsing, import resolution, or pipeline execution fails.
 * @example
 * ```typescript
 * import { processLegalMarkdown } from 'legal-markdown-js';
 *
 * const result = await processLegalMarkdown(markdown, {
 *   basePath: './docs',
 *   enableFieldTracking: true,
 * });
 *
 * console.log(result.content);
 * ```
 */
export const processLegalMarkdown = processLegalMarkdownImpl;

/**
 * Generate HTML from Legal Markdown content
 *
 * This function processes Legal Markdown content and generates a complete HTML
 * document with styling, field highlighting, and responsive design features.
 * It combines the Legal Markdown processing pipeline with HTML generation.
 *
 * @param {string} content - The raw Legal Markdown content to convert
 * @param {LegalMarkdownOptions & Object} [options={}] - Configuration options
 * @param {string} [options.cssPath] - Path to custom CSS file
 * @param {string} [options.highlightCssPath] - Path to field highlighting CSS
 * @param {boolean} [options.includeHighlighting] - Whether to include field highlighting
 * @param {string} [options.title] - Document title for HTML
 * @returns {Promise<string>} A promise that resolves to the complete HTML document
 * @throws {Error} When HTML generation fails
 * @example
 * ```typescript
 * const html = await generateHtml(content, {
 *   title: 'Service Agreement',
 *   cssPath: './custom-styles.css',
 *   includeHighlighting: true,
 *   enableFieldTracking: true
 * });
 * ```
 */
export async function generateHtml(
  content: string,
  givenOptions: LegalMarkdownOptions & {
    cssPath?: string;
    highlightCssPath?: string;
    includeHighlighting?: boolean;
    title?: string;
  } = {}
): Promise<string> {
  const options = resolveWrapperOptions(content, 'html', givenOptions);
  const result = await processForOutput(content, options);

  return htmlGenerator.generateHtml(result.ast, {
    cssPath: options.cssPath,
    highlightCssPath: options.highlightCssPath,
    includeHighlighting: options.includeHighlighting,
    title: titleOf(result, options),
    metadata: result.metadata,
  });
}

/** Processes a document with everything its review variant shows. */
function processForOutput(
  content: string,
  options: LegalMarkdownOptions
): Promise<LegalMarkdownProcessorResult> {
  return processLegalMarkdown(content, { ...options, enableFieldTracking: true });
}

function titleOf(
  { metadata }: LegalMarkdownProcessorResult,
  options: { title?: string }
): string | undefined {
  return documentTitle(options.title, metadata, '') || undefined;
}

type PublicPdfGenerationOptions = LegalMarkdownOptions & {
  cssPath?: string;
  highlightCssPath?: string;
  includeHighlighting?: boolean;
  title?: string;
  format?: 'A4' | 'Letter' | 'Legal';
  landscape?: boolean;
  basePath?: string;
  headerTemplate?: string;
  footerTemplate?: string;
  pdfConnector?: PdfConnectorPreference;
};

/** The logo of the stylesheet; with templates of the caller there is none. */
async function pdfLogo(
  outputPath: string,
  options: PublicPdfGenerationOptions
): Promise<Buffer | null> {
  if (options.headerTemplate || options.footerTemplate) return null;
  return loadPdfLogo(options.cssPath, {
    dir: options.basePath ?? path.dirname(outputPath),
    roots: options.importRoots,
  });
}

async function writePdf(
  result: LegalMarkdownProcessorResult,
  outputPath: string,
  options: PublicPdfGenerationOptions,
  logo: Buffer | null
): Promise<Buffer> {
  const connectorPreference: PdfConnectorPreference = options.pdfConnector ?? 'auto';
  const connector = await resolvePdfConnector(connectorPreference);
  const { ast, metadata } = result;

  // Keep historical behavior for the Puppeteer connector, including template handling.
  if (connector.name === 'puppeteer') {
    return pdfGenerator.generatePdf(ast, outputPath, {
      cssPath: options.cssPath,
      highlightCssPath: options.highlightCssPath,
      includeHighlighting: options.includeHighlighting,
      title: titleOf(result, options),
      metadata,
      format: options.format,
      landscape: options.landscape,
      headerTemplate: options.headerTemplate,
      footerTemplate: options.footerTemplate,
      // Without a stylesheet there is none to look for
      ...(options.cssPath && { logo }),
    });
  }

  const html = await htmlGenerator.generateHtml(ast, {
    cssPath: options.cssPath,
    highlightCssPath: options.highlightCssPath,
    includeHighlighting: options.includeHighlighting,
    title: titleOf(result, options),
    metadata,
  });

  const pdfOptions: PdfOptions = {
    format: options.format || 'A4',
    margin: {
      // Room for the logo, as with puppeteer
      top: logo ? '3cm' : '1cm',
      right: '1cm',
      bottom: '1cm',
      left: '1cm',
    },
    landscape: options.landscape,
    logo: logo ?? undefined,
    headerTemplate: options.headerTemplate,
    footerTemplate: options.footerTemplate,
  };

  await connector.generatePdf(html, outputPath, pdfOptions);
  return fs.readFile(outputPath);
}

/**
 * Generate PDF from Legal Markdown content
 *
 * This function processes Legal Markdown content and generates a PDF document
 * with professional styling, field highlighting, and customizable page formatting.
 * It combines the Legal Markdown processing pipeline with PDF generation.
 *
 * @param {string} content - The raw Legal Markdown content to convert
 * @param {string} outputPath - File path where the PDF will be saved
 * @param {LegalMarkdownOptions & Object} [options={}] - Configuration options
 * @param {string} [options.cssPath] - Path to custom CSS file
 * @param {string} [options.highlightCssPath] - Path to field highlighting CSS
 * @param {boolean} [options.includeHighlighting] - Whether to include field highlighting
 * @param {string} [options.title] - Document title for PDF
 * @param {'A4' | 'Letter' | 'Legal'} [options.format] - Page format
 * @param {boolean} [options.landscape] - Whether to use landscape orientation
 * @param {'auto' | 'puppeteer' | 'system-chrome' | 'weasyprint'} [options.pdfConnector] - PDF backend connector
 * @returns {Promise<Buffer>} A promise that resolves to the PDF buffer
 * @throws {Error} When PDF generation fails
 * @example
 * ```typescript
 * const pdf = await generatePdf(content, './contract.pdf', {
 *   title: 'Service Agreement',
 *   format: 'A4',
 *   includeHighlighting: true,
 *   enableFieldTracking: true
 * });
 * ```
 */
export async function generatePdf(
  content: string,
  outputPath: string,
  givenOptions: PublicPdfGenerationOptions = {}
): Promise<Buffer> {
  const options = resolveWrapperOptions(content, 'pdf', givenOptions);
  const logo = await pdfLogo(outputPath, options);
  return writePdf(await processForOutput(content, options), outputPath, options, logo);
}

/**
 * Generate both normal and highlighted PDF versions
 *
 * This function creates two PDF versions of the same Legal Markdown document:
 * one with standard formatting and another with field highlighting enabled.
 * This is useful for document review processes where both clean and annotated
 * versions are needed.
 *
 * @param {string} content - The raw Legal Markdown content to convert
 * @param {string} outputPath - Base file path for PDFs (will be modified for each version)
 * @param {LegalMarkdownOptions & Object} [options={}] - Configuration options
 * @param {string} [options.cssPath] - Path to custom CSS file
 * @param {string} [options.highlightCssPath] - Path to field highlighting CSS
 * @param {string} [options.title] - Document title for PDFs
 * @param {'A4' | 'Letter' | 'Legal'} [options.format] - Page format
 * @param {boolean} [options.landscape] - Whether to use landscape orientation
 * @param {'auto' | 'puppeteer' | 'system-chrome' | 'weasyprint'} [options.pdfConnector] - PDF backend connector
 * @returns {Promise<Object>} A promise that resolves to both PDF buffers
 * @returns {Buffer} returns.normal - The normal PDF without highlighting
 * @returns {Buffer} returns.highlighted - The highlighted PDF with field annotations
 * @throws {Error} When PDF generation fails
 * @example
 * ```typescript
 * const { normal, highlighted } = await generatePdfVersions(content, './contract.pdf', {
 *   title: 'Service Agreement',
 *   format: 'A4'
 * });
 * // Creates: contract.pdf and contract.HIGHLIGHT.pdf
 * ```
 */
export async function generatePdfVersions(
  content: string,
  outputPath: string,
  givenOptions: Omit<PublicPdfGenerationOptions, 'includeHighlighting'> = {}
): Promise<{
  normal: Buffer;
  highlighted: Buffer;
}> {
  const options = resolveWrapperOptions(content, 'pdf', givenOptions);
  const logo = await pdfLogo(outputPath, options);
  const result = await processForOutput(content, options);
  const review = { ...options, includeHighlighting: true };
  const [normal, highlighted] = await Promise.all([
    writePdf(result, outputPath, { ...options, includeHighlighting: false }, logo),
    writePdf(result, generateHighlightPath(outputPath), review, logo),
  ]);

  return { normal, highlighted };
}

type PublicDocxGenerationOptions = LegalMarkdownOptions & {
  cssPath?: string;
  highlightCssPath?: string;
  includeHighlighting?: boolean;
  title?: string;
  format?: 'A4' | 'Letter' | 'Legal';
  landscape?: boolean;
  basePath?: string;
  headerTemplate?: string;
  footerTemplate?: string;
};

function writeDocx(
  result: LegalMarkdownProcessorResult,
  outputPath: string,
  options: PublicDocxGenerationOptions,
  warned?: Set<string>
): Promise<Buffer> {
  const { metadata } = result;
  return docxGenerator.generateDocx(result.ast, outputPath, {
    cssPath: options.cssPath,
    highlightCssPath: options.highlightCssPath,
    includeHighlighting: options.includeHighlighting,
    title: titleOf(result, options),
    metadata,
    format: options.format,
    landscape: options.landscape,
    basePath: options.basePath,
    importRoots: options.importRoots,
    source: result.sourceMap.files[0],
    headerTemplate: options.headerTemplate,
    footerTemplate: options.footerTemplate,
    version: typeof metadata.version === 'string' ? metadata.version : undefined,
    warned,
  });
}

/**
 * Generate DOCX from Legal Markdown content
 *
 * @param {string} content - The raw Legal Markdown content to convert
 * @param {string} outputPath - File path where the DOCX will be saved
 * @param {LegalMarkdownOptions & Object} [options={}] - Configuration options
 * @param {string} [options.cssPath] - Path to custom CSS file
 * @param {string} [options.highlightCssPath] - Path to field highlighting CSS
 * @param {boolean} [options.includeHighlighting] - Whether to include field highlighting
 * @param {string} [options.title] - Document title for DOCX
 * @param {'A4' | 'Letter' | 'Legal'} [options.format] - Page format
 * @param {boolean} [options.landscape] - Whether to use landscape orientation
 * @returns {Promise<Buffer>} A promise that resolves to the DOCX buffer
 * @throws {Error} When DOCX generation fails
 */
export async function generateDocx(
  content: string,
  outputPath: string,
  givenOptions: PublicDocxGenerationOptions = {}
): Promise<Buffer> {
  const options = resolveWrapperOptions(content, 'docx', givenOptions);
  return writeDocx(await processForOutput(content, options), outputPath, options);
}

/**
 * Generate both normal and highlighted DOCX versions
 */
export async function generateDocxVersions(
  content: string,
  outputPath: string,
  givenOptions: Omit<PublicDocxGenerationOptions, 'includeHighlighting'> = {}
): Promise<{
  normal: Buffer;
  highlighted: Buffer;
}> {
  const options = resolveWrapperOptions(content, 'docx', givenOptions);
  const result = await processForOutput(content, options);
  const warned = new Set<string>();
  const [normal, highlighted] = await Promise.all([
    writeDocx(result, outputPath, { ...options, includeHighlighting: false }, warned),
    writeDocx(
      result,
      generateHighlightPath(outputPath),
      { ...options, includeHighlighting: true },
      warned
    ),
  ]);

  return { normal, highlighted };
}

// Export all sub-modules
export * from './types.js';
export * from './core/index.js';
export * from './errors/index.js';
export * from './constants/index.js';
export * from './utils/index.js';
export * from './extensions/index.js';

// Specific re-exports to avoid conflicts (extensions take precedence)
export { htmlGenerator } from './extensions/generators/html-generator.js';
export { pdfGenerator } from './extensions/generators/pdf-generator.js';
export { docxGenerator } from './extensions/generators/docx-generator.js';
