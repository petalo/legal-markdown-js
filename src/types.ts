/**
 * Type Definitions for Legal Markdown Processing
 *
 * This module contains TypeScript interface definitions and type declarations
 * for the Legal Markdown processing system. It defines the structure for
 * configuration options, processing results, and internal data structures.
 *
 * Features:
 * - Processing configuration interfaces
 * - YAML front matter parsing result types
 * - Header processing option structures
 * - Import and export result definitions
 * - Metadata handling type definitions
 *
 * @example
 * ```typescript
 * import { LegalMarkdownOptions, YamlParsingResult } from './types.js';
 *
 * const options: LegalMarkdownOptions = {
 *   basePath: './documents',
 *   enableFieldTracking: true,
 *   exportFormat: 'yaml'
 * };
 *
 * const result: YamlParsingResult = {
 *   content: 'processed content',
 *   metadata: { title: 'Document Title' }
 * };
 * ```
 *
 * @module
 */

import type { CalendarDate } from './core/dates/calendar-date.js';
import type { DocumentSource } from './utils/path-confinement.js';

// Re-export branded content format types
export type { MarkdownString, HtmlString, PlainTextString } from './types/content-formats.js';
export type { ProcessingContext, ProcessingOptions } from './types/pipeline.js';
export {
  isHtml,
  isMarkdown,
  asMarkdown,
  asHtml,
  asPlainText,
  toMarkdown,
  toHtml,
} from './types/content-formats.js';

/**
 * Configuration options for processing Legal Markdown documents
 *
 * @interface LegalMarkdownOptions
 */
export interface LegalMarkdownOptions {
  /**
   * Base path for resolving imports
   */
  basePath?: string;

  /**
   * Directories outside `basePath` that the document may also reach
   */
  importRoots?: readonly string[];

  /**
   * The document, to name file and line when a path is rejected
   */
  source?: DocumentSource;

  /**
   * Apply the `force_commands` of the document. Off by default: a document does
   * not configure the program that processes it unless the caller says so
   */
  honorForceCommands?: boolean;

  /**
   * Process only YAML front matter
   */
  yamlOnly?: boolean;

  /**
   * Auto-populate YAML front matter with header patterns and properties
   */
  autoPopulateHeaders?: boolean;

  /**
   * Skip processing headers
   */
  noHeaders?: boolean;

  /**
   * Skip processing optional clauses
   */
  noClauses?: boolean;

  /**
   * Skip processing cross references
   */
  noReferences?: boolean;

  /**
   * Skip processing imports
   */
  noImports?: boolean;

  /**
   * Do not substitute `{{fields}}`: fields, blocks, helpers and `{{{fields}}}` stay as written
   */
  noMixins?: boolean;

  /**
   * Convert output to markdown format
   */
  toMarkdown?: boolean;

  /**
   * Export metadata to a file
   */
  exportMetadata?: boolean;

  /**
   * Format for metadata export: yaml, json or both
   */
  exportFormat?: ExportFormat | readonly ExportFormat[];

  /**
   * Path for metadata export: a directory, or the file of the one format asked for
   */
  exportPath?: string;

  /**
   * Enable debug mode
   */
  debug?: boolean;

  /**
   * Disable header numbering reset (continuous numbering)
   */
  noReset?: boolean;

  /**
   * Disable header indentation (flat formatting)
   */
  noIndent?: boolean;

  /**
   * Enable field tracking for highlighting in HTML/PDF/DOCX output
   * @deprecated Use enableFieldTrackingInMarkdown for markdown output
   */
  enableFieldTracking?: boolean;

  /**
   * Enable field tracking spans in markdown output
   * When false (default), maintains compatibility with Ruby version
   * When true, adds HTML spans for field tracking in markdown
   */
  enableFieldTrackingInMarkdown?: boolean;

  /**
   * With field tracking, let the branches of the conditions be marked. Default: `true`
   */
  astFieldTracking?: boolean;

  /**
   * With field tracking, mark the branch that `{{#if}}` and `{{#unless}}` print. Default: `true`
   */
  logicBranchHighlighting?: boolean;

  /** Treat a value such as `[To be defined]` as still pending: the field is unresolved */
  bracketedAsPending?: boolean;

  /**
   * Disable automatic frontmatter merging from imported files
   * When true, prevents frontmatter from imported files being merged into the main document's metadata
   * By default, frontmatter merging is enabled with "source always wins" strategy
   */
  disableFrontmatterMerge?: boolean;

  /**
   * Add import tracing comments to processed content
   * When true, adds HTML comments indicating the start/end of imported content
   * Useful for debugging import processing
   */
  importTracing?: boolean;

  /**
   * Log detailed information about frontmatter merge operations
   * When true, reserved fields and type conflicts are reported as warnings, and
   * what is added or kept as debug messages
   */
  logImportOperations?: boolean;

  /**
   * Internal flag to indicate HTML/PDF/DOCX generation context
   * @internal
   */
  _htmlGeneration?: boolean;

  /**
   * Generate DOCX output
   */
  docx?: boolean;
}

/** A format of the metadata export. */
export type ExportFormat = 'yaml' | 'json';

/**
 * Represents any value that can appear in a YAML front matter document.
 * Covers all types js-yaml can produce: scalars, dates, arrays, and nested objects.
 */
export type YamlValue =
  | string
  | number
  | boolean
  | null
  | CalendarDate
  | Date
  | YamlValue[]
  | { [key: string]: YamlValue };

/**
 * Structure for YAML Front Matter parsing result
 *
 * @interface YamlParsingResult
 */
export interface YamlParsingResult {
  /**
   * Content without the YAML front matter
   */
  content: string;

  /**
   * Parsed metadata from YAML front matter
   */
  metadata: Record<string, YamlValue>;
}

/**
 * Structure for header processing options from metadata
 *
 * @interface HeaderOptions
 */
export interface HeaderOptions {
  /**
   * Format for level one headers
   */
  levelOne?: string;

  /**
   * Format for level two headers
   */
  levelTwo?: string;

  /**
   * Format for level three headers
   */
  levelThree?: string;

  /**
   * Format for level four headers
   */
  levelFour?: string;

  /**
   * Format for level five headers
   */
  levelFive?: string;

  /**
   * Format for level six headers
   */
  levelSix?: string;

  /**
   * Indentation level for headers
   */
  levelIndent?: number;

  /**
   * Disable header numbering reset (continuous numbering)
   */
  noReset?: boolean;

  /**
   * Disable header indentation (flat formatting)
   */
  noIndent?: boolean;

  /**
   * Enable field tracking for header styling in HTML/PDF/DOCX output
   * @deprecated Use enableFieldTrackingInMarkdown for markdown output
   */
  enableFieldTracking?: boolean;

  /**
   * Enable field tracking spans in markdown output for headers
   * When false (default), maintains compatibility with Ruby version
   * When true, adds HTML spans for field tracking in markdown
   */
  enableFieldTrackingInMarkdown?: boolean;

  /**
   * With field tracking, let the branches of the conditions be marked. Default: `true`
   */
  astFieldTracking?: boolean;

  /**
   * With field tracking, mark the branch that `{{#if}}` and `{{#unless}}` print. Default: `true`
   */
  logicBranchHighlighting?: boolean;
}

/**
 * Structure for import processing result
 *
 * @interface ImportProcessingResult
 */
export interface ImportProcessingResult {
  /**
   * Content with imports processed
   */
  content: string;

  /**
   * List of imported files
   */
  importedFiles: string[];

  /**
   * Merged metadata from all imported files
   * Available when frontmatter merging is enabled
   */
  mergedMetadata?: Record<string, YamlValue>;
}

/**
 * Structure for metadata export result
 *
 * @interface MetadataExportResult
 */
export interface MetadataExportResult {
  /**
   * List of exported files
   */
  exportedFiles: string[];
}
