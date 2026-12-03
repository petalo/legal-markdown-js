/**
 * Phase 3: Format Generation from Cached AST
 *
 * This module implements Phase 3 of the 3-phase pipeline architecture.
 * It generates all requested output formats (HTML, PDF, DOCX, Markdown, Metadata)
 * from the cached AST produced by Phase 2.
 *
 * Key benefits:
 * - Single processing run regardless of output formats
 * - Parallel format generation from cached AST
 * - ~75% reduction in processing time for multi-format output
 * - Compatible with existing HTML/PDF/DOCX generation
 *
 * @module core/pipeline/format-generator
 */

import * as path from 'path';
import * as fs from 'fs';
import { assertWritable, writeFileSync } from '../../utils/index.js';
import type { ExportFormat, ProcessingOptions } from '../../types.js';
import { LegalMarkdownProcessorResult } from '../../extensions/remark/legal-markdown-processor.js';
import type { DocumentSource } from '../../utils/path-confinement.js';
import { OutputWriteError } from '../../errors/index.js';
import { logger } from '../../utils/logger.js';
import { assertOutputsAreNotInput } from '../../utils/output-guard.js';
import { documentTitle } from '../../extensions/generators/document-title.js';
import { loadPdfLogo } from '../../extensions/generators/logo.js';
import type { PdfConnector, PdfOptions } from '../../extensions/generators/pdf-connectors/index.js';
import { resolvePdfConnector } from '../../extensions/generators/pdf-connectors/index.js';

/**
 * Configuration for format generation
 */
export interface FormatGenerationOptions {
  /** Output directory for generated files */
  outputDir: string;

  /** Base filename (without extension) */
  baseFilename: string;

  /** Generate PDF output */
  pdf?: boolean;

  /** Generate HTML output */
  html?: boolean;

  /** Generate DOCX output */
  docx?: boolean;

  /** Generate Markdown output */
  markdown?: boolean;

  /**
   * File name (without extension) of the Markdown output. Defaults to
   * `baseFilename`; the CLI sets `<name>.processed` when the user named no output.
   */
  markdownFilename?: string;

  /**
   * The document being processed. When set, no output may resolve to it:
   * generation fails with `OutputCollisionError` before anything is written.
   */
  inputPath?: string;

  /** Generate metadata output */
  metadata?: boolean;

  /** Enable field highlighting */
  highlight?: boolean;

  /** CSS file path for styling */
  cssPath?: string;

  /** Highlight CSS path */
  highlightCssPath?: string;

  /** Document title. Default: the `title` of the front matter, then `baseFilename` */
  title?: string;

  /** Include highlighting in output */
  includeHighlighting?: boolean;

  /** PDF format */
  format?: 'A4' | 'Letter' | 'Legal';

  /** Landscape orientation */
  landscape?: boolean;

  /** Custom DOCX header HTML template */
  docxHeaderTemplate?: string;

  /** Custom DOCX footer HTML template */
  docxFooterTemplate?: string;

  pdfConnector?: PdfConnector;

  givenPdfMargin?: ProcessingOptions['givenPdfMargin'];
  pdfMargin?: {
    top: string;
    bottom: string;
    left: string;
    right: string;
  };

  /** Directory of the document, where relative images are looked up */
  basePath?: string;

  /** Directories outside `basePath` the document may also reach */
  importRoots?: readonly string[];

  /** The document, to name file and line when a path is rejected */
  source?: DocumentSource;

  /** Export format for metadata */
  exportFormat?: ExportFormat | readonly ExportFormat[];

  /** Metadata export path */
  exportPath?: string;
}

/**
 * Build format generation options with force-commands support
 *
 * This helper ensures that options from force-commands (in context.options)
 * take precedence over CLI/interactive options. This prevents bugs where
 * force-commands are ignored in Phase 3.
 *
 * @param contextOptions - Options from Phase 1 (includes force-commands)
 * @param baseOptions - Partial options to merge with context
 * @returns Complete FormatGenerationOptions with force-commands applied
 *
 * @example
 * ```typescript
 * // In CLI service:
 * const formatOptions = buildFormatGenerationOptions(context.options, {
 *   outputDir: dirName,
 *   baseFilename: baseName,
 *   pdf: options.pdf,
 *   html: options.html,
 *   // ... other base options
 * });
 *
 * await generateAllFormats(processedResult, formatOptions);
 * ```
 */
export function buildFormatGenerationOptions(
  contextOptions: ProcessingOptions,
  baseOptions: Partial<FormatGenerationOptions>
): FormatGenerationOptions {
  return {
    // Required fields from baseOptions
    outputDir: baseOptions.outputDir!,
    baseFilename: baseOptions.baseFilename!,

    // Format flags: prioritize context.options (force-commands) over base options
    pdf: contextOptions.pdf ?? baseOptions.pdf,
    html: contextOptions.html ?? baseOptions.html,
    docx: contextOptions.docx ?? baseOptions.docx,
    markdown: baseOptions.markdown,
    markdownFilename: baseOptions.markdownFilename,
    inputPath: baseOptions.inputPath,
    metadata: baseOptions.metadata,

    // Processing options: prioritize context.options (force-commands)
    highlight: contextOptions.highlight ?? baseOptions.highlight,
    format: contextOptions.format ?? baseOptions.format,
    landscape: contextOptions.landscape ?? baseOptions.landscape,
    pdfConnector: baseOptions.pdfConnector,
    pdfMargin: baseOptions.pdfMargin,
    givenPdfMargin: contextOptions.givenPdfMargin ?? baseOptions.givenPdfMargin,
    docxHeaderTemplate: baseOptions.docxHeaderTemplate,
    docxFooterTemplate: baseOptions.docxFooterTemplate,

    // Paths and other options
    cssPath: baseOptions.cssPath,
    highlightCssPath: baseOptions.highlightCssPath,
    title: baseOptions.title,
    includeHighlighting: baseOptions.includeHighlighting,
    basePath: baseOptions.basePath ?? contextOptions.basePath,
    importRoots: baseOptions.importRoots ?? contextOptions.importRoots,
    source: baseOptions.source ?? contextOptions.source,
    exportFormat: baseOptions.exportFormat,
    exportPath: baseOptions.exportPath,
  };
}

/**
 * Result from format generation
 */
export interface FormatGenerationResult {
  /** Generated file paths */
  generatedFiles: string[];

  /** Format-specific results */
  results: {
    pdf?: {
      normal?: string;
      highlight?: string;
    };
    html?: {
      normal?: string;
      highlight?: string;
    };
    docx?: {
      normal?: string;
      highlight?: string;
    };
    markdown?: string;
    metadata?: string[];
  };

  /** Generation statistics */
  stats: {
    totalFiles: number;
    processingTime: number;
  };
}

/**
 * Every file `generateAllFormats` will write for these options (metadata exports
 * excluded: they are written earlier, while the document is processed).
 */
export function plannedOutputPaths(options: FormatGenerationOptions): string[] {
  const named = (name: string, ext: string) => path.join(options.outputDir, `${name}.${ext}`);
  const base = options.baseFilename;
  const planned: string[] = [];
  for (const ext of ['html', 'pdf', 'docx'] as const) {
    if (!options[ext]) continue;
    planned.push(named(base, ext));
    if (options.highlight) planned.push(named(`${base}.HIGHLIGHT`, ext));
  }
  if (options.markdown) planned.push(named(options.markdownFilename ?? base, 'md'));
  return planned;
}

/**
 * Generate all requested formats from cached processing result
 *
 * This is the main entry point for Phase 3. It takes the cached result
 * from Phase 2 and generates all requested output formats in parallel
 * without re-running the processing pipeline.
 *
 * @param processedResult - Result from Phase 2 (with cached AST)
 * @param options - Format generation options
 * @returns Promise resolving to generation result with file paths
 *
 * @example
 * ```typescript
 * // After Phase 2 processing:
 * const processed = await processLegalMarkdown(content, options);
 *
 * // Generate all formats:
 * const result = await generateAllFormats(processed, {
 *   outputDir: '/path/to/output',
 *   baseFilename: 'contract',
 *   pdf: true,
 *   html: true,
 *   highlight: true
 * });
 *
 * console.log(`Generated ${result.stats.totalFiles} files`);
 * ```
 */
export async function generateAllFormats(
  processedResult: LegalMarkdownProcessorResult,
  options: FormatGenerationOptions
): Promise<FormatGenerationResult> {
  const startTime = Date.now();
  const generatedFiles: string[] = [];
  const results: FormatGenerationResult['results'] = {};

  // Before anything is written (or any directory created): no output may be the source
  if (options.inputPath) {
    assertOutputsAreNotInput(options.inputPath, plannedOutputPaths(options));
  }

  // Nor may a path be rejected once files are there
  const pdfLogo = options.pdf
    ? await loadPdfLogo(options.cssPath, {
        dir: options.basePath ?? options.outputDir,
        roots: options.importRoots,
      })
    : null;

  // Ensure output directory exists (create parent directories if needed)
  try {
    if (!fs.existsSync(options.outputDir)) {
      fs.mkdirSync(options.outputDir, { recursive: true });
    }
  } catch (error) {
    throw new OutputWriteError(options.outputDir, error);
  }

  // Fail before rendering, and before any file is written, when one of them cannot be
  plannedOutputPaths(options).forEach(assertWritable);

  // Orchestration logic: If HTML plus PDF and/or DOCX are requested,
  // execute sequentially to reuse HTML content.
  if (options.html && (options.pdf || options.docx)) {
    logger.debug('[Phase 3] Orchestrating HTML→(PDF/DOCX) pipeline (sequential for HTML reuse)');

    // Step 1: Generate HTML (cache content for PDF reuse)
    const htmlResults = await generateHtmlFormats(processedResult, options);
    results.html = {
      normal: htmlResults.normal?.path,
      highlight: htmlResults.highlight?.path,
    };
    if (htmlResults.normal?.path) generatedFiles.push(htmlResults.normal.path);
    if (htmlResults.highlight?.path) generatedFiles.push(htmlResults.highlight.path);

    // Step 2: Generate PDF/DOCX using cached HTML (NO HTML regeneration!)
    const dependentFormats: Promise<void>[] = [];

    if (options.pdf) {
      dependentFormats.push(
        generatePdfFormats(processedResult, options, htmlResults, pdfLogo).then(pdfResults => {
          results.pdf = pdfResults;
          if (pdfResults.normal) generatedFiles.push(pdfResults.normal);
          if (pdfResults.highlight) generatedFiles.push(pdfResults.highlight);
        })
      );
    }

    if (options.docx) {
      dependentFormats.push(
        generateDocxFormats(processedResult, options, htmlResults).then(docxResults => {
          results.docx = docxResults;
          if (docxResults.normal) generatedFiles.push(docxResults.normal);
          if (docxResults.highlight) generatedFiles.push(docxResults.highlight);
        })
      );
    }

    await Promise.all(dependentFormats);

    // Step 3: Generate other formats in parallel
    const otherFormats: Promise<void>[] = [];
    if (options.markdown) {
      otherFormats.push(
        generateMarkdownFormat(processedResult, options).then(mdPath => {
          results.markdown = mdPath;
          generatedFiles.push(mdPath);
        })
      );
    }
    await Promise.all(otherFormats);
  } else {
    // Execute all formats in parallel (no HTML reuse needed)
    const formatPromises: Promise<void>[] = [];

    // Generate HTML if requested
    if (options.html) {
      formatPromises.push(
        generateHtmlFormats(processedResult, options).then(htmlResults => {
          results.html = {
            normal: htmlResults.normal?.path,
            highlight: htmlResults.highlight?.path,
          };
          if (htmlResults.normal?.path) generatedFiles.push(htmlResults.normal.path);
          if (htmlResults.highlight?.path) generatedFiles.push(htmlResults.highlight.path);
        })
      );
    }

    // Generate PDF if requested
    if (options.pdf) {
      formatPromises.push(
        generatePdfFormats(processedResult, options, undefined, pdfLogo).then(pdfResults => {
          results.pdf = pdfResults;
          if (pdfResults.normal) generatedFiles.push(pdfResults.normal);
          if (pdfResults.highlight) generatedFiles.push(pdfResults.highlight);
        })
      );
    }

    // Generate DOCX if requested
    if (options.docx) {
      formatPromises.push(
        generateDocxFormats(processedResult, options).then(docxResults => {
          results.docx = docxResults;
          if (docxResults.normal) generatedFiles.push(docxResults.normal);
          if (docxResults.highlight) generatedFiles.push(docxResults.highlight);
        })
      );
    }

    // Generate Markdown if requested
    if (options.markdown) {
      formatPromises.push(
        generateMarkdownFormat(processedResult, options).then(mdPath => {
          results.markdown = mdPath;
          generatedFiles.push(mdPath);
        })
      );
    }

    // Wait for all formats to complete
    await Promise.all(formatPromises);
  }

  // Generate Metadata if requested (always separate, doesn't need orchestration)
  if (options.metadata && processedResult.exportedFiles) {
    results.metadata = processedResult.exportedFiles;
    generatedFiles.push(...processedResult.exportedFiles);
  }

  const processingTime = Date.now() - startTime;

  return {
    generatedFiles,
    results,
    stats: {
      totalFiles: generatedFiles.length,
      processingTime,
    },
  };
}

function titleOf(
  { metadata }: LegalMarkdownProcessorResult,
  { title, baseFilename }: FormatGenerationOptions
): string {
  return documentTitle(title, metadata, baseFilename);
}

/**
 * Result from HTML generation including both file paths and content
 * @internal
 */
interface HtmlGenerationResult {
  normal?: { path: string; content: string };
  highlight?: { path: string; content: string };
}

/**
 * Render the HTML of a processed document in memory, without writing any file.
 *
 * Used where the HTML is only wanted as text (for example `--html --stdout`),
 * so nothing is created in, or deleted from, the output directory.
 *
 * @param processedResult - Processed result with cached content
 * @param options - Generation options (only the HTML-related fields are read)
 * @returns The normal HTML and, when `options.highlight` is set, the highlighted HTML
 */
export async function renderHtmlContent(
  processedResult: LegalMarkdownProcessorResult,
  options: FormatGenerationOptions
): Promise<{ normal: string; highlight?: string }> {
  // Use HtmlGenerator directly to avoid re-processing content
  const { HtmlGenerator } = await import('../../extensions/generators/html-generator.js');
  const generator = new HtmlGenerator();

  const generateOptions = {
    cssPath: options.cssPath,
    highlightCssPath: options.highlightCssPath,
    title: titleOf(processedResult, options),
    metadata: processedResult.metadata,
  };

  const normal = await generator.generateHtml(processedResult.ast, {
    ...generateOptions,
    includeHighlighting: false,
  });

  if (!options.highlight) {
    return { normal };
  }

  const highlight = await generator.generateHtml(processedResult.ast, {
    ...generateOptions,
    includeHighlighting: true,
  });
  return { normal, highlight };
}

/**
 * Generate HTML formats (normal and/or highlight)
 *
 * @param processedResult - Processed result with cached content
 * @param options - Generation options
 * @returns Promise resolving to HTML file paths and content (for reuse in PDF generation)
 * @internal
 */
async function generateHtmlFormats(
  processedResult: LegalMarkdownProcessorResult,
  options: FormatGenerationOptions
): Promise<HtmlGenerationResult> {
  const rendered = await renderHtmlContent(processedResult, options);
  const result: HtmlGenerationResult = {};

  const normalPath = path.join(options.outputDir, `${options.baseFilename}.html`);
  writeFileSync(normalPath, rendered.normal);
  result.normal = { path: normalPath, content: rendered.normal };

  if (rendered.highlight !== undefined) {
    const highlightPath = path.join(options.outputDir, `${options.baseFilename}.HIGHLIGHT.html`);
    writeFileSync(highlightPath, rendered.highlight);
    result.highlight = { path: highlightPath, content: rendered.highlight };
  }

  return result;
}

/**
 * Generate DOCX formats (normal and/or highlight)
 *
 * Reuses cached HTML when available to avoid duplicated HTML generation.
 *
 * @param processedResult - Processed result with cached content
 * @param options - Generation options
 * @param cachedHtml - Optional pre-generated HTML content to reuse
 * @returns Promise resolving to DOCX file paths
 * @internal
 */
async function generateDocxFormats(
  processedResult: LegalMarkdownProcessorResult,
  options: FormatGenerationOptions,
  cachedHtml?: HtmlGenerationResult
): Promise<{ normal?: string; highlight?: string }> {
  const { HtmlGenerator } = await import('../../extensions/generators/html-generator.js');
  const { DocxGenerator } = await import('../../extensions/generators/docx-generator.js');

  const htmlGenerator = new HtmlGenerator();
  const generator = new DocxGenerator();
  const result: { normal?: string; highlight?: string } = {};

  const htmlGeneratorOptions = {
    cssPath: options.cssPath,
    highlightCssPath: options.highlightCssPath,
    title: titleOf(processedResult, options),
    metadata: processedResult.metadata,
  };

  const version =
    processedResult.metadata && typeof processedResult.metadata.version === 'string'
      ? processedResult.metadata.version
      : undefined;

  const docxOptions = {
    cssPath: options.cssPath,
    highlightCssPath: options.highlightCssPath,
    title: titleOf(processedResult, options),
    metadata: processedResult.metadata,
    format: options.format,
    landscape: options.landscape,
    margin: options.pdfMargin,
    basePath: options.basePath,
    importRoots: options.importRoots,
    // With its imports, where an image may be named
    source: processedResult.sourceMap?.files[0] ?? options.source,
    headerTemplate: options.docxHeaderTemplate,
    footerTemplate: options.docxFooterTemplate,
    version,
  };

  if (options.highlight) {
    const normalPath = path.join(options.outputDir, `${options.baseFilename}.docx`);
    const highlightPath = path.join(options.outputDir, `${options.baseFilename}.HIGHLIGHT.docx`);

    const normalHtml =
      cachedHtml?.normal?.content ||
      (await htmlGenerator.generateHtml(processedResult.ast, {
        ...htmlGeneratorOptions,
        includeHighlighting: false,
      }));
    await generator.generateDocxFromHtml(normalHtml, normalPath, {
      ...docxOptions,
      includeHighlighting: false,
    });
    result.normal = normalPath;

    const highlightHtml =
      cachedHtml?.highlight?.content ||
      (await htmlGenerator.generateHtml(processedResult.ast, {
        ...htmlGeneratorOptions,
        includeHighlighting: true,
      }));
    await generator.generateDocxFromHtml(highlightHtml, highlightPath, {
      ...docxOptions,
      includeHighlighting: true,
    });
    result.highlight = highlightPath;
  } else {
    const normalPath = path.join(options.outputDir, `${options.baseFilename}.docx`);
    const normalHtml =
      cachedHtml?.normal?.content ||
      (await htmlGenerator.generateHtml(processedResult.ast, {
        ...htmlGeneratorOptions,
        includeHighlighting: false,
      }));
    await generator.generateDocxFromHtml(normalHtml, normalPath, {
      ...docxOptions,
      includeHighlighting: false,
    });
    result.normal = normalPath;
  }

  return result;
}

/**
 * Generate PDF formats (normal and/or highlight)
 *
 * Uses the 3-phase pipeline approach: generates HTML once, then converts to PDF.
 * This avoids re-processing the markdown and ensures the PDF uses exactly the
 * same HTML that would be saved to disk.
 *
 * IMPORTANT: This function calls generatePdfFromHtml() to avoid double-conversion.
 * The old approach called generatePdf(markdown) which would regenerate HTML internally,
 * violating the 3-phase pipeline's "process once, output many" principle.
 *
 * When cachedHtml is provided, it will be reused instead of regenerating HTML,
 * achieving the ideal "process once, output many" architecture.
 *
 * @param processedResult - Processed result with cached content
 * @param options - Generation options
 * @param cachedHtml - Optional pre-generated HTML content to reuse
 * @param logo - Logo of the stylesheet, as a PNG
 * @returns Promise resolving to PDF file paths
 * @internal
 */
async function generatePdfFormats(
  processedResult: LegalMarkdownProcessorResult,
  options: FormatGenerationOptions,
  cachedHtml?: HtmlGenerationResult,
  logo: Buffer | null = null
): Promise<{ normal?: string; highlight?: string }> {
  const connector = options.pdfConnector ?? (await resolvePdfConnector('auto'));

  const { HtmlGenerator } = await import('../../extensions/generators/html-generator.js');

  const htmlGenerator = new HtmlGenerator();
  const result: { normal?: string; highlight?: string } = {};

  if (cachedHtml) {
    logger.debug(
      '[Phase 3] PDF generation using cached HTML from previous HTML generation - NO HTML regeneration!'
    );
  } else {
    logger.debug('[Phase 3] PDF generation starting - will generate HTML once per variant');
  }

  const htmlGeneratorOptions = {
    cssPath: options.cssPath,
    highlightCssPath: options.highlightCssPath,
    title: titleOf(processedResult, options),
    metadata: processedResult.metadata,
  };

  // Version from metadata: when present, the connectors print it and the page numbers in the footer
  const version = processedResult.metadata?.version;

  const normalizedPdfFormat: PdfOptions['format'] = options.format === 'Letter' ? 'Letter' : 'A4';

  const pdfGenerationOptions: PdfOptions = {
    format: normalizedPdfFormat,
    margin: options.pdfMargin ?? {
      // Room for the logo
      top: logo ? '3cm' : '1cm',
      right: '1cm',
      // Room for the footer line when there is a version to print
      bottom: version ? '1.5cm' : '1cm',
      left: '1cm',
    },
    givenMargin: options.givenPdfMargin,
    landscape: options.landscape,
    logo: logo ?? undefined,
    version: version === undefined || version === null ? undefined : String(version),
  };

  if (options.highlight) {
    // Generate both normal and highlight versions
    const normalPath = path.join(options.outputDir, `${options.baseFilename}.pdf`);
    const highlightPath = path.join(options.outputDir, `${options.baseFilename}.HIGHLIGHT.pdf`);

    // Get or generate HTML for normal version
    const normalHtml =
      cachedHtml?.normal?.content ||
      (await htmlGenerator.generateHtml(processedResult.ast, {
        ...htmlGeneratorOptions,
        includeHighlighting: false,
      }));

    // Convert pre-generated HTML to PDF (no re-processing!)
    await connector.generatePdf(normalHtml, normalPath, pdfGenerationOptions);
    result.normal = normalPath;

    // Get or generate HTML for highlight version
    const highlightHtml =
      cachedHtml?.highlight?.content ||
      (await htmlGenerator.generateHtml(processedResult.ast, {
        ...htmlGeneratorOptions,
        includeHighlighting: true,
      }));

    // Convert pre-generated HTML to PDF (no re-processing!)
    await connector.generatePdf(highlightHtml, highlightPath, pdfGenerationOptions);
    result.highlight = highlightPath;
  } else {
    // Single normal version
    const normalPath = path.join(options.outputDir, `${options.baseFilename}.pdf`);

    // Get or generate HTML
    const normalHtml =
      cachedHtml?.normal?.content ||
      (await htmlGenerator.generateHtml(processedResult.ast, {
        ...htmlGeneratorOptions,
        includeHighlighting: false,
      }));

    // Convert pre-generated HTML to PDF (no re-processing!)
    await connector.generatePdf(normalHtml, normalPath, pdfGenerationOptions);
    result.normal = normalPath;
  }

  return result;
}

/**
 * Generate Markdown format
 *
 * @param processedResult - Processed result with cached content
 * @param options - Generation options
 * @returns Promise resolving to Markdown file path
 * @internal
 */
async function generateMarkdownFormat(
  processedResult: LegalMarkdownProcessorResult,
  options: FormatGenerationOptions
): Promise<string> {
  const mdPath = path.join(
    options.outputDir,
    `${options.markdownFilename ?? options.baseFilename}.md`
  );
  writeFileSync(mdPath, processedResult.content);
  return mdPath;
}

// Exported for testing - not part of public API
export {
  generateHtmlFormats as _generateHtmlFormats,
  generatePdfFormats as _generatePdfFormats,
  generateDocxFormats as _generateDocxFormats,
};
