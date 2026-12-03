/**
 * Legal Markdown Processor with Remark Pipeline (Phase 3: AST Processing)
 *
 * This module provides a comprehensive processor for Legal Markdown documents
 * using the remark ecosystem. It combines multiple remark plugins to provide
 * AST-based processing that avoids text contamination issues.
 *
 * Processing Flow:
 * - Phase 1: Context building (YAML parsing, metadata merging) - done in context-builder.ts
 * - Assembly: line endings, frontmatter and imports become one text - done in assemble-document.ts
 * - Phase 2: String transformations (literal text, clauses, templates) - done in string-transformations.ts
 * - Phase 3: AST processing (THIS MODULE - remark plugins)
 * - Phase 4: Format generation (HTML, PDF) from the tree - done in format-generator.ts
 *
 * Features:
 * - Complete remark pipeline with all Legal Markdown plugins
 * - Field tracking integration with automatic clearing
 * - Cross-reference processing with section numbering
 * - Metadata extraction and processing
 * - Comprehensive error handling and debugging
 * - Compatible with existing Legal Markdown API
 *
 * @example
 * ```typescript
 * import { processLegalMarkdownWithRemark } from './legal-markdown-processor.js';
 *
 * const result = await processLegalMarkdownWithRemark(content, {
 *   basePath: './documents',
 *   enableFieldTracking: true,
 *   debug: true
 * });
 *
 * console.log(result.content); // Processed markdown
 * console.log(result.metadata); // Extracted metadata
 * console.log(result.fieldReport); // Field tracking report
 * ```
 *
 * @see docs/architecture/03_processing_pipeline.md
 * @see docs/architecture/string-transformations.md
 * @module
 */

import { withDocumentDates } from '../../core/dates/calendar-date.js';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import type { Root } from 'mdast';
import {
  remarkCrossReferences,
  remarkHeaderNumbers,
  remarkHeaders,
  remarkLegalHeadersParser,
  remarkSignatureLines,
  remarkValues,
} from '../../plugins/remark/index.js';
import remarkSpanBoundaries from '../../plugins/remark/span-boundaries.js';
import { getUnresolved } from '../../plugins/remark/diagnostics.js';
import { PluginOrderValidator } from '../../plugins/remark/plugin-order-validator.js';
import { GLOBAL_PLUGIN_REGISTRY } from '../../plugins/remark/plugin-metadata-registry.js';
import { FieldTracker, FieldStatus, type TrackedField } from '../tracking/field-tracker.js';
import { flattenObject } from '../../core/utils/object-flattener.js';
import {
  assembleDocument,
  locateLine,
  type SourceMap,
} from '../../core/imports/assemble-document.js';
import { mergeSequentially } from '../../core/utils/frontmatter-merger.js';
import type { DocumentSource } from '../../utils/path-confinement.js';
import { readsKey } from '../template-scopes.js';
import { exportMetadata } from '../../core/exporters/metadata-exporter.js';
import type { MarkdownString } from '../../types/content-formats.js';
import { asMarkdown } from '../../types/content-formats.js';
import type { ExportFormat, YamlValue } from '../../types.js';
import { applyStringTransformations } from '../../core/pipeline/string-transformations.js';
import { stringifyMarkdown } from '../../core/pipeline/markdown-options.js';
import { legalMarkdownSyntax, parseMarkdown } from '../../core/pipeline/markdown-syntax.js';
import type { LiteralText } from '../../core/pipeline/literal-text.js';
import type { BoundaryAt, ValueTable } from '../../core/pipeline/value-table.js';
import {
  describeIgnoredCommands,
  readForceCommands,
} from '../../core/parsers/force-commands-parser.js';
import { resolveOptions } from '../../core/options/resolve-options.js';
import { logger } from '../../utils/logger.js';
import { documentLocaleWarning } from '../../utils/locale.js';
import { LegalMarkdownError, ProcessingError, YamlParsingError } from '../../errors/index.js';

/**
 * Configuration options for the Legal Markdown processor
 * @interface LegalMarkdownProcessorOptions
 */
export interface LegalMarkdownProcessorOptions {
  /** Base path for resolving relative imports */
  basePath?: string;

  /** Directories outside `basePath` the document may also reach (`paths.imports`) */
  importRoots?: readonly string[];

  /** The document, to name file and line when a path is rejected. Default: the content */
  source?: DocumentSource;

  /** Apply the `force_commands` of the document. Default: they are ignored */
  honorForceCommands?: boolean;

  /** Enable field tracking and highlighting */
  enableFieldTracking?: boolean;

  /** Whether the Markdown has the tracking spans too. Default: with `enableFieldTracking`, yes */
  enableFieldTrackingInMarkdown?: boolean;

  /** With field tracking, let the branches be marked. Default: `true` */
  astFieldTracking?: boolean;

  /** With field tracking, mark the branch that `{{#if}}` and `{{#unless}}` print. Default: `true` */
  logicBranchHighlighting?: boolean;

  /** Treat a value such as `[To be defined]` as still pending: the field is unresolved */
  bracketedAsPending?: boolean;

  /** Enable debug logging */
  debug?: boolean;

  /** Validate plugin execution order and log warnings */
  validatePluginOrder?: boolean;

  /** Additional metadata to merge with document metadata */
  additionalMetadata?: Record<string, YamlValue>;

  /** Disable specific processing steps */
  disableCrossReferences?: boolean;
  disableFieldTracking?: boolean;

  /** Metadata export options */
  exportMetadata?: boolean;
  exportFormat?: ExportFormat | readonly ExportFormat[];
  exportPath?: string;

  /** Processing flags (for compatibility with legacy processor) */
  yamlOnly?: boolean;
  noHeaders?: boolean;
  noClauses?: boolean;
  noReferences?: boolean;
  noImports?: boolean;
  noMixins?: boolean;
  noReset?: boolean;
  noIndent?: boolean;

  /** Whether to add HTML comments showing import boundaries in output */
  importTracing?: boolean;

  /** Whether to log what the frontmatter merge drops, adds and keeps */
  logImportOperations?: boolean;

  /** Disable automatic frontmatter merging from imported files */
  disableFrontmatterMerge?: boolean;
}

/**
 * Result from Legal Markdown processing
 * @interface LegalMarkdownProcessorResult
 */
export interface LegalMarkdownProcessorResult {
  /** Processed markdown content (always Markdown format, never HTML) */
  content: MarkdownString;

  /** Extracted and processed metadata */
  metadata: Record<string, YamlValue>;

  /** Where each line of the assembled document (imports resolved) comes from */
  sourceMap: SourceMap;

  /** The document as a tree: what the HTML, PDF and DOCX outputs are made from */
  ast: Root;

  /** Array of exported metadata files */
  exportedFiles?: string[];

  /** Field tracking report (if enabled) */
  fieldReport?: {
    totalFields: number;
    uniqueFields: number;
    fields: Map<string, TrackedField>;
  };

  /** Processing statistics and debugging info */
  stats: {
    processingTime: number;
    pluginsUsed: string[];
    crossReferencesFound: number;
    fieldsTracked: number;
  };

  /**
   * Non-fatal problems, in order: options that `force_commands` replaces (with
   * `honorForceCommands`), an unknown `locale`, optional clauses that may not be what they
   * seem, what the plugins reported, then one entry per unresolved field. Fatal problems are thrown instead.
   */
  warnings: string[];

  /** Fields (`a.b`), helper calls (`upper a.b`) and cross-references (`|key|`) that stay literal */
  unresolvedFields: string[];
}

/** Whether the branches of the conditions are marked: they are, unless an option says no. */
function marksBranches({
  astFieldTracking = true,
  logicBranchHighlighting = true,
}: LegalMarkdownProcessorOptions): boolean {
  return astFieldTracking && logicBranchHighlighting;
}

/**
 * The report of the tracked fields, with the keys of the front matter that are not printed:
 * the ones that only decide something, and the ones that the document never reads.
 */
function reportFields(
  fields: Map<string, TrackedField>,
  metadata: Record<string, YamlValue>,
  totalFields: number,
  reads: string[][] = []
): NonNullable<LegalMarkdownProcessorResult['fieldReport']> {
  for (const [key, value] of Object.entries(flattenObject(metadata))) {
    if (!key.startsWith('_') && !fields.has(key)) {
      const hasLogic = reads.some(path => readsKey(path, key, Array.isArray(value)));
      fields.set(key, {
        name: key,
        status: hasLogic ? FieldStatus.LOGIC : FieldStatus.DECLARED,
        value: value as YamlValue,
        hasLogic,
      });
    }
  }
  return { totalFields, uniqueFields: fields.size, fields };
}

/** What the steps of one document share. */
interface DocumentState {
  literals: LiteralText;
  values: ValueTable;
  boundaries: BoundaryAt[];
  tracker: FieldTracker;
  /** Names the origin of a line of the assembled document */
  locate: (line: number) => string;
  /** The text of a line of the assembled document */
  lineText: (line: number) => string | undefined;
  /** How many reference keys are defined */
  crossReferences: number;
  /** The tree that the Markdown is written from, once the plugins have run */
  tree?: Root;
}

/**
 * Create a configured remark processor for Legal Markdown
 *
 * This function assembles a unified processor with all the necessary remark plugins
 * for Legal Markdown processing. Plugins are added in a specific order to ensure
 * proper processing dependencies:
 *
 * **CRITICAL PLUGIN ORDER:**
 * 1. Legal Headers Parser - recognises `l.`, `ll.`, etc.
 * 2. Header numbers - The numbering of every legal header, in `data.legalHeader.prefix`
 * 3. Signature lines
 * 4. Cross-references - Reference resolution
 * 5. Headers - Writes the numbering
 * 6. The masked code and escapes, and then the printed values, in place of their markers
 *
 * The template has already run: the tree has no `{{fields}}`, except with `noMixins`.
 * Imports are not here: the document is assembled before any template runs.
 *
 * **WARNING:** Changing this order can break functionality:
 * - If Cross-references runs before Header numbers, the numbering is not available
 *
 * @param metadata - Document metadata from YAML frontmatter and additional sources
 * @param options - Configuration options for processing
 * @returns Configured unified processor ready for content processing
 * @internal
 */
function createLegalMarkdownProcessor(
  metadata: Record<string, YamlValue>,
  options: LegalMarkdownProcessorOptions,
  document: DocumentState
) {
  const { literals, values, tracker, locate, lineText } = document;
  const processor = unified()
    .use(remarkParse)
    .use(legalMarkdownSyntax)
    .use(remarkSpanBoundaries, { boundaries: document.boundaries });

  // Track plugin names for order validation
  const pluginOrder: string[] = [];

  // Convert l., ll., etc. to proper headers, the ones of imported files included
  // NOTE: Optional clauses are processed in Phase 2 (string transformations) before AST parsing
  if (!options.noHeaders) {
    processor.use(remarkLegalHeadersParser);
    processor.use(remarkHeaderNumbers, {
      metadata,
      noReset: options.noReset,
      noIndent: options.noIndent,
    });
  }

  // Add signature lines plugin
  processor.use(remarkSignatureLines);

  // Add cross-references plugin BEFORE headers, which write the numbering before the titles
  if (!options.disableCrossReferences && !options.noReferences) {
    processor.use(remarkCrossReferences, {
      onDefinitions: count => {
        document.crossReferences = count;
      },
      values,
      fieldTracker: tracker,
      locate,
      lineText,
    });
  }

  // Add headers plugin AFTER cross-references, which read the titles without their numbering
  if (!options.noHeaders) {
    processor.use(remarkHeaders);
  }

  // The values, once no other plugin reads the text. Before it, the code and the escapes
  // come back: until here, no step has seen them either.
  processor.use(() => literals.restoreTree);
  processor.use(remarkValues, {
    values,
    enableFieldTracking: options.enableFieldTracking,
  });

  processor.use(function () {
    this.compiler = tree => {
      document.tree = tree as Root;
      const tracked =
        options.enableFieldTrackingInMarkdown === false
          ? undefined
          : document.tree.data?.highlighted;
      return stringifyMarkdown(tracked ?? document.tree);
    };
  });

  // Build plugin order list for validation (must match actual processor.use() order above)
  // NOTE: Optional clauses (remarkClauses) are now processed in Phase 2 (string transformations)
  if (!options.noHeaders) pluginOrder.push('remarkLegalHeadersParser', 'remarkHeaderNumbers');
  pluginOrder.push('remarkSignatureLines');
  if (!options.disableCrossReferences && !options.noReferences) {
    pluginOrder.push('remarkCrossReferences');
  }
  if (!options.noHeaders) pluginOrder.push('remarkHeaders');
  pluginOrder.push('remarkValues');

  // Validate plugin order
  if (options.debug || options.validatePluginOrder) {
    try {
      const validator = new PluginOrderValidator(GLOBAL_PLUGIN_REGISTRY);
      const result = validator.validate(pluginOrder, {
        throwOnError: false, // Don't throw, just log warnings
        logWarnings: options.debug || options.validatePluginOrder,
        strictMode: false,
        debug: options.debug,
      });

      if (!result.valid && options.debug) {
        logger.warn('Plugin order validation warnings detected');
        for (const error of result.errors) {
          logger.warn(`  - ${error.message}`);
        }
        if (result.suggestedOrder) {
          logger.warn('Suggested order', result.suggestedOrder.join(' → '));
        }
      }
    } catch (error) {
      // If validation fails, just log a warning in debug mode
      if (options.debug) {
        logger.warn(
          'Plugin order validation failed',
          error instanceof Error ? error.message : String(error)
        );
      }
    }
  }

  return processor;
}

/**
 * Process Legal Markdown content using remark pipeline
 *
 * This is the main entry point for remark-based Legal Markdown processing.
 * It provides a complete AST-based processing pipeline with:
 * - YAML frontmatter parsing and metadata extraction
 * - Template field processing with nested helper support
 * - Cross-reference resolution and section numbering
 * - Field tracking for document highlighting
 * - Import processing for modular documents
 * - Comprehensive error handling and debugging
 *
 * @param content - Raw Legal Markdown content to process
 * @param options - Processing options and configuration
 * @returns Promise resolving to processed content, metadata, statistics and warnings
 * @throws {LegalMarkdownError} Always a typed error: its subclass and `code` say what failed
 *
 * @example
 * ```typescript
 * const result = await processLegalMarkdownWithRemark(markdownContent, {
 *   enableFieldTracking: true,
 *   basePath: './templates',
 *   debug: true
 * });
 *
 * console.log(result.content); // Processed markdown
 * console.log(result.stats.fieldsTracked); // Number of tracked fields
 * ```
 */
export async function processLegalMarkdown(
  content: string,
  options: LegalMarkdownProcessorOptions = {}
): Promise<LegalMarkdownProcessorResult> {
  const startTime = Date.now();
  const pluginsUsed: string[] = ['remarkParse', 'remarkStringify'];

  try {
    // Everything the call records is its own: calls can run at once
    const tracker = new FieldTracker();

    if (options.debug) {
      logger.debug('Starting Legal Markdown processing with remark pipeline');
    }

    // Parse YAML front matter first
    if (options.debug) {
      logger.debug('Raw content length', content.length);
      logger.debug('Raw content first 500 chars', content.substring(0, 500));
    }

    // Steps 1 to 3 of the pipeline: one text with its imports resolved
    const assembled = assembleDocument(content, {
      basePath: options.basePath,
      importRoots: options.importRoots,
      source: options.source,
      noImports: options.noImports || options.yamlOnly,
      importTracing: options.importTracing,
    });
    const { content: contentWithoutYaml, metadata: yamlMetadata, sourceMap } = assembled;
    for (const message of assembled.warnings) logger.warn(message);

    if (options.debug) {
      logger.debug('YAML parsed', Object.keys(yamlMetadata));
      logger.debug('Sample metadata', yamlMetadata);
    }

    const withDates = (metadata: Record<string, YamlValue>): Record<string, YamlValue> => {
      try {
        return withDocumentDates(metadata);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new YamlParsingError(`Invalid "date-format": ${reason}`);
      }
    };

    // The main document wins over its imports, and what the caller gives counts as
    // the main document. Dates take the format of the document after the merge.
    const mergeImported = (metadata: Record<string, YamlValue>): Record<string, YamlValue> =>
      withDates(
        options.disableFrontmatterMerge
          ? metadata
          : mergeSequentially(metadata, assembled.importedMetadata, {
              logOperations: options.logImportOperations ?? options.debug,
            }).metadata
      );

    // If key processing is disabled, return original content without remark processing
    // Check if the main content-altering features are disabled
    const keyProcessingDisabled = options.noHeaders && options.noReferences && options.noMixins;

    if (options.debug) {
      logger.debug('Processing flags', {
        noHeaders: options.noHeaders,
        noReferences: options.noReferences,
        noMixins: options.noMixins,
        enableFieldTracking: options.enableFieldTracking,
        keyProcessingDisabled,
      });
    }

    if (keyProcessingDisabled) {
      if (options.debug) {
        logger.debug('Key processing disabled, returning original content');
      }

      const metadata = mergeImported({ ...yamlMetadata, ...options.additionalMetadata });
      return {
        content: asMarkdown(contentWithoutYaml),
        metadata,
        // Nothing is tracked, and the document is the same as without tracking
        fieldReport: options.enableFieldTracking ? reportFields(new Map(), metadata, 0) : undefined,
        sourceMap,
        ast: parseMarkdown(contentWithoutYaml),
        stats: {
          processingTime: Date.now() - startTime,
          pluginsUsed: [],
          crossReferencesFound: 0,
          fieldsTracked: 0,
        },
        warnings: assembled.warnings,
        unresolvedFields: [],
      };
    }

    // If only processing YAML, return early
    if (options.yamlOnly) {
      return {
        content: asMarkdown(contentWithoutYaml),
        metadata: withDates(yamlMetadata),
        sourceMap,
        ast: parseMarkdown(contentWithoutYaml),
        stats: {
          processingTime: Date.now() - startTime,
          pluginsUsed: [],
          crossReferencesFound: 0,
          fieldsTracked: 0,
        },
        warnings: assembled.warnings,
        unresolvedFields: [],
      };
    }

    // Merge metadata sources
    const combinedMetadata = mergeImported({
      ...yamlMetadata,
      ...options.additionalMetadata,
    });

    let updatedOptions = {
      ...options,
      source: sourceMap.files[0],
    };

    let overridden: string[] = [];
    const forceCommands = options.honorForceCommands ? readForceCommands(combinedMetadata) : null;
    if (forceCommands) {
      const resolved = resolveOptions({
        given: updatedOptions,
        commands: forceCommands.commands,
      });
      updatedOptions = resolved.options;
      overridden = resolved.overridden;
      const ignored = describeIgnoredCommands([...forceCommands.ignored, ...resolved.unused]);
      if (ignored) logger.warn(ignored);
      for (const message of overridden) logger.warn(message);
    }

    if (updatedOptions.debug) {
      logger.debug('Combined metadata keys', Object.keys(combinedMetadata));
      logger.debug('Combined metadata sample', combinedMetadata);
      logger.debug('Services structure', JSON.stringify(combinedMetadata.services, null, 2));
      logger.debug('Milestones structure', JSON.stringify(combinedMetadata.milestones, null, 2));
    }

    const localeWarning = documentLocaleWarning(combinedMetadata);
    if (localeWarning) logger.warn(localeWarning);

    // ──────────────────────────────────────────────────────────────────────────
    // Phase 2: String Transformations
    // ──────────────────────────────────────────────────────────────────────────
    // Apply all string-level transformations BEFORE remark AST parsing
    // This includes: masking of code and escapes, optional clauses, the template
    // See: docs/architecture/string-transformations.md
    if (updatedOptions.debug) {
      logger.debug('Starting Phase 2: String Transformations');
    }

    const locate = (line: number): string => locateLine(sourceMap, line);
    const stringTransformResult = await applyStringTransformations(contentWithoutYaml, {
      metadata: combinedMetadata,
      debug: updatedOptions.debug,
      enableFieldTracking: updatedOptions.enableFieldTracking,
      fieldTracker: tracker,
      logicBranchHighlighting: marksBranches(updatedOptions),
      noClauses: updatedOptions.noClauses,
      noFields: updatedOptions.noMixins,
      bracketedAsPending: updatedOptions.bracketedAsPending,
      locate,
    });

    const lines = contentWithoutYaml.split('\n');
    const preprocessedContent = stringTransformResult.content;
    const { literals, values } = stringTransformResult;
    for (const message of stringTransformResult.warnings) logger.warn(message);
    const restore = (text: string): string => values.toText(literals.restore(text));

    if (updatedOptions.debug) {
      logger.debug('Phase 2 complete. Content length', preprocessedContent.length);
      if (preprocessedContent.includes('{{#')) {
        logger.warn('Content still has {{# patterns after Phase 2');
      }
    }

    // Create and configure processor
    const { boundaries } = stringTransformResult;
    const document: DocumentState = {
      literals,
      values,
      boundaries,
      tracker,
      locate,
      lineText: line => lines[line - 1],
      crossReferences: 0,
    };
    const processor = createLegalMarkdownProcessor(combinedMetadata, updatedOptions, document);

    // Track which plugins are being used
    if (!updatedOptions.noMixins) pluginsUsed.push('remarkValues');
    if (!updatedOptions.disableCrossReferences && !updatedOptions.noReferences) {
      pluginsUsed.push('remarkCrossReferences');
    }

    if (updatedOptions.debug) {
      logger.debug(`Using plugins: ${pluginsUsed.join(', ')}`);
    }

    // Process the content (field highlighting is now done during AST processing)
    const result = await processor.process(preprocessedContent);
    const processedContent = String(result);
    // Extract processing statistics
    const crossReferencesFound = document.crossReferences;
    const fieldsTracked = updatedOptions.enableFieldTracking ? tracker.getTotalOccurrences() : 0;

    // Generate field report if field tracking is enabled
    let fieldReport;
    if (updatedOptions.enableFieldTracking) {
      const fields = new Map(
        [...tracker.getFields()].map(([name, field]) => [
          restore(name),
          { ...field, name: restore(field.name) },
        ])
      );

      const reads = stringTransformResult.fieldReads.map(path => path.map(restore));
      fieldReport = reportFields(fields, combinedMetadata, fieldsTracked, reads);
    }

    // Handle metadata export if requested
    let exportedFiles: string[] = [];
    if (updatedOptions.exportMetadata) {
      const exportResult = exportMetadata(
        combinedMetadata,
        updatedOptions.exportFormat,
        updatedOptions.exportPath,
        {
          dir: updatedOptions.basePath || '.',
          roots: updatedOptions.importRoots,
          source: updatedOptions.source,
        }
      );
      exportedFiles = exportResult.exportedFiles;

      if (updatedOptions.debug) {
        logger.debug(`Exported metadata files: ${exportedFiles.join(', ')}`);
      }
    }

    const unresolvedFields = [
      ...stringTransformResult.unresolvedFields.map(literals.restore),
      ...getUnresolved(result).map(restore),
    ];
    const warnings = [
      ...assembled.warnings,
      ...overridden,
      ...(localeWarning ? [localeWarning] : []),
      ...stringTransformResult.warnings,
      ...result.messages.map(message => restore(message.reason)),
      ...unresolvedFields.map(name =>
        name.startsWith('|') ? `Unresolved reference: ${name}` : `Unresolved field: {{${name}}}`
      ),
    ];

    if (updatedOptions.debug) {
      logger.debug(`Processing completed in ${Date.now() - startTime}ms`);
      logger.debug(`Cross-references found: ${crossReferencesFound}`);
      logger.debug(`Fields tracked: ${fieldsTracked}`);
    }

    return {
      content: asMarkdown(processedContent),
      metadata: combinedMetadata,
      sourceMap,
      ast: document.tree!,
      exportedFiles: exportedFiles.length > 0 ? exportedFiles : undefined,
      fieldReport,
      stats: {
        processingTime: Date.now() - startTime,
        pluginsUsed,
        crossReferencesFound,
        fieldsTracked,
      },
      warnings,
      unresolvedFields,
    };
  } catch (error) {
    if (options.debug) {
      logger.error(
        'Legal Markdown processing failed',
        error instanceof Error ? error.message : String(error)
      );
    }

    // Typed errors reach the caller as they are; only unknown ones are wrapped
    if (error instanceof LegalMarkdownError) throw error;
    throw new ProcessingError(
      `Legal Markdown processing failed: ${error instanceof Error ? error.message : String(error)}`,
      undefined,
      undefined,
      { cause: error }
    );
  }
}

/**
 * Create a pre-configured processor instance for reuse
 *
 * This factory function creates a reusable processor instance with pre-configured
 * options. Useful for batch processing multiple documents with the same settings.
 *
 * @param options - Base configuration options for all processing operations
 * @returns Object with async and sync processing methods
 *
 * @example
 * ```typescript
 * const processor = createReusableLegalMarkdownProcessor({
 *   enableFieldTracking: true,
 *   basePath: './templates'
 * });
 *
 * const result1 = await processor.process(content1);
 * const result2 = await processor.process(content2, { debug: true });
 * ```
 */
export function createReusableLegalMarkdownProcessor(options: LegalMarkdownProcessorOptions = {}) {
  return {
    async process(content: string, additionalOptions: Partial<LegalMarkdownProcessorOptions> = {}) {
      return processLegalMarkdown(content, {
        ...options,
        ...additionalOptions,
      });
    },

    processSync(content: string, additionalOptions: Partial<LegalMarkdownProcessorOptions> = {}) {
      void content;
      void additionalOptions;
      throw new Error(
        'Synchronous processing is not available with the remark-based processor. ' +
          'Please use processLegalMarkdown() (async) instead.'
      );
    },
  };
}

// Types are already exported inline, no need for separate export
