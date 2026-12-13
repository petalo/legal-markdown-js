/**
 * CLI Service for Legal Markdown Processing
 *
 * This module provides a service class that handles the business logic for
 * the CLI tool, including file processing, output generation, error handling,
 * and user feedback. It coordinates between the core processing functions
 * and the command-line interface.
 *
 * Features:
 * - File and content processing orchestration
 * - Multi-format output generation (HTML, PDF, DOCX, Markdown)
 * - Error handling and user feedback
 * - Verbose logging and debugging support
 * - Path resolution and file system operations
 * - Flexible output options (file, stdout)
 *
 * @example
 * ```typescript
 * import { CliService } from './cli/service';
 *
 * const service = new CliService({
 *   verbose: true,
 *   pdf: true,
 *   highlight: true
 * });
 *
 * await service.processFile('input.md', 'output.md');
 * ```
 *
 * @module
 */

import { processLegalMarkdown } from '../extensions/remark/legal-markdown-processor.js';
import type { ProcessingOptions } from '../types.js';
import { readFileSync, writeFileSync, resolveFilePath } from '../utils/index.js';
import {
  describeUnresolvedFields,
  FileNotFoundError,
  OutputWriteError,
  UnresolvedFieldsError,
  UnsupportedInputError,
} from '../errors/index.js';
import { logger } from '../utils/logger.js';
import { DOCUMENT_EXTENSION, splitDocumentExtension } from '../utils/document-extension.js';
import { assertOutputsAreNotInput, isSameFile } from '../utils/output-guard.js';
import { exportFile, exportFormats } from '../core/exporters/export-target.js';
import {
  canonicalPath,
  resolveWithinRoots,
  type DocumentSource,
} from '../utils/path-confinement.js';
import {
  callerStylesheetPath,
  resolveDocumentStylesheet,
} from '../core/options/document-stylesheet.js';
import { resolveOptions, type OptionSources } from '../core/options/resolve-options.js';
import {
  COMMAND_FLAGS,
  describeIgnoredCommands,
  readForceCommands,
  type ForceCommands,
  type ParsedCommands,
} from '../core/parsers/force-commands-parser.js';
import { parseYamlFrontMatter } from '../core/parsers/yaml-parser.js';
import { RESOLVED_PATHS } from '../constants/index.js';
import { ArchiveManager, type SmartArchiveResult } from '../utils/archive-manager.js';
import {
  buildProcessingContext,
  generateAllFormats,
  buildFormatGenerationOptions,
  plannedOutputPaths,
  renderHtmlContent,
  type FormatGenerationOptions,
} from '../core/pipeline/index.js';
import { resolvePdfConnector } from '../extensions/generators/pdf-connectors/index.js';
import { UsageError } from './exit-codes.js';
import { describeGeneratedFiles } from './generated-files.js';
import chalk from 'chalk';
import * as path from 'path';
import * as fs from 'fs';
import { configOrigin, getConfig, type ConfigOrigin } from '../config/index.js';

/**
 * Options of a CLI run: what the command line or the interactive UI gives.
 * `undefined` means "not given"; see `core/options/resolve-options` for the rest.
 */
export interface CliOptions extends ProcessingOptions {
  /** Fail, after writing the outputs, when fields are left unresolved */
  strict?: boolean;
  /** Write nothing but the metadata export */
  metadataOnly?: boolean;
  /** Call the Markdown copy `<name>.processed.md` when its own name is that of the source */
  renameMarkdownOverSource?: boolean;
  /** What the user chose, where it differs from the options above */
  chosen?: OptionSources['chosen'];
}

/** What a run wrote. */
export interface RunResult {
  /** The processed Markdown */
  content: string;
  /** Files written, the archive aside */
  files: string[];
  /** Outcome of the archiving, when asked for */
  archive?: SmartArchiveResult;
}

/** Where a value of a run comes from: the command, the document, or the configuration. */
export type ValueOrigin = 'given' | 'document' | ConfigOrigin;

/** The values of a run that {@link Plan.origins} tells the origin of. */
const PLANNED_VALUES = [
  'html',
  'pdf',
  'docx',
  'highlight',
  'css',
  'title',
  'format',
  'landscape',
  'outputName',
] as const satisfies readonly (keyof ParsedCommands)[];
export type PlannedValue = (typeof PLANNED_VALUES)[number];

/** The key of the configuration that gives a default to a value, if any. */
const CONFIG_KEYS: Partial<Record<PlannedValue, string>> = {
  highlight: 'processing.highlight',
  format: 'pdf.format',
};

/** What a run would do, decided and not done. {@link CliService.run} does exactly this. */
export interface Plan {
  /** Absolute paths of the outputs */
  files: string[];
  /** Each output, and whether a file is already there */
  outputs: { path: string; exists: boolean }[];
  /** Where the source is moved to, with `--archive-source` */
  archiveDir?: string;
  /** Flags of `force_commands` in effect */
  applied: string[];
  /** What `force_commands` holds that is not applied, with the reason */
  ignored: string[];
  /** Options of the caller that `force_commands` replaces, one message each */
  overridden: string[];
  /** What the document asks for in `force_commands`, honoured or not; `null` for nothing */
  request: ForceCommands | null;
  /** The options of the run, resolved */
  options: CliOptions;
  /** Where each value shown comes from */
  origins: Partial<Record<PlannedValue, ValueOrigin>>;
  /** The document as it was read: a run of this plan processes this text */
  source: DocumentSource;
}

/** What processing a plan in memory finds. */
export interface Inspection {
  /** Fields left unresolved */
  unresolvedFields: string[];
  /** The warnings a run would print */
  warnings: string[];
  /** The files read, the document first and then its imports, with their text */
  sources: { path?: string; text: string }[];
}

/** A run with every decision taken and nothing done yet. */
interface Run {
  source: DocumentSource;
  /** Directory of the document */
  dir: string;
  options: CliOptions;
  /** Flags of `force_commands` in effect, and what it holds that is not */
  applied: string[];
  ignored: string[];
  /** Options of the user that `force_commands` replaces, one message each */
  overridden: string[];
  outputDir: string;
  baseName: string;
  /** HTML, PDF or DOCX */
  formatted: boolean;
  /** Where the Markdown goes; stdout when there is none and nothing else is written */
  markdownPath?: string;
}

/** The run of each plan, for {@link CliService.run} and {@link CliService.inspect}. */
const PLANNED = new WeakMap<Plan, Run>();

function runOf(plan: Plan): Run {
  const run = PLANNED.get(plan);
  if (!run) throw new TypeError('not a plan of CliService.plan');
  return run;
}

/** Input formats that look like text and would pass through unprocessed. */
const UNSUPPORTED_EXTENSIONS = new Set(['.tex', '.rst']);
/** What debug mode says before a document is processed. */
const USING_PROCESSOR = 'Using remark-based processor';
/** Formats that Markdown is never written as. */
const BINARY_EXTENSION = /\.(?:pdf|docx)$/i;

/**
 * Service class for CLI operations and document processing
 *
 * Handles file processing, output generation, and error management
 * for the Legal Markdown CLI tool.
 *
 * @class CliService
 * @example
 * ```typescript
 * const service = new CliService({
 *   verbose: true,
 *   pdf: true,
 *   highlight: true
 * });
 * ```
 */
export class CliService {
  private options: CliOptions;
  /** Debug messages: asked for by the user or, once it is read, by the document */
  private verbose = false;
  /** Fields the last processed document left unresolved */
  private unresolvedFields: string[] = [];

  /**
   * Creates a new CLI service instance
   *
   * @param {CliOptions} [options={}] - Configuration options
   */
  constructor(options: CliOptions = {}) {
    this.options = options;
  }

  /** Whether the run is in debug mode, the document's `force_commands` included */
  public get debug(): boolean {
    return Boolean(this.options.debug) || this.verbose;
  }

  /**
   * Resolves where an output file goes.
   *
   * The command line wins: a path that carries a directory (`build/out.pdf`,
   * `./out.pdf`, an absolute path) is taken as given, relative to the cwd.
   * `paths.output` only applies to a bare file name.
   *
   * @param {string} outputPath - The output path as the user typed it
   * @returns {string} The absolute output path
   * @private
   */
  private resolveOutputPath(outputPath: string): string {
    if (path.isAbsolute(outputPath)) {
      return outputPath;
    }

    const hasDirectory = /[\\/]/.test(outputPath);
    return hasDirectory
      ? path.resolve(process.cwd(), outputPath)
      : resolveFilePath(RESOLVED_PATHS.DEFAULT_OUTPUT_DIR, outputPath);
  }

  /**
   * Processes a file from input path to output path
   *
   * @param {string} inputPath - Path to the input file
   * @param {string} [outputPath] - Path for output file (optional for stdout)
   * @returns {Promise<RunResult>} What was written
   * @throws {FileNotFoundError} When input file doesn't exist
   * @throws {LegalMarkdownError} When processing fails
   */
  public async processFile(inputPath: string, outputPath?: string): Promise<RunResult> {
    this.verbose = Boolean(this.options.verbose);
    const processing = `Processing file: ${inputPath}`;
    this.log(processing, 'info');
    const run = this.prepareFile(inputPath, outputPath);
    if (run.options.debug && !this.verbose) {
      this.verbose = true;
      this.log(processing, 'info');
    }
    return this.execute(run);
  }

  /**
   * Processes a document that comes from stdin
   *
   * @param {string} content - The document
   * @param {string} [outputPath] - Path for output file (optional for stdout)
   * @returns {Promise<RunResult>} What was written
   * @throws {LegalMarkdownError} When processing fails
   */
  public async processStdin(content: string, outputPath?: string): Promise<RunResult> {
    const dir = this.options.basePath ?? process.cwd();
    const run = this.prepare({ name: 'stdin', text: content }, dir, outputPath);
    this.verbose = Boolean(this.options.verbose || run.options.debug);
    return this.execute(run);
  }

  /**
   * What a run would do and write, without doing it. The document is read once:
   * {@link run} and {@link inspect} use the text read here.
   *
   * @param {string} inputPath - Path to the input file
   * @param {string} [outputPath] - Path for output file
   * @throws {LegalMarkdownError} What the run would throw before processing
   */
  public plan(inputPath: string, outputPath?: string): Plan {
    const run = this.prepareFile(inputPath, outputPath);
    const { options, applied, ignored, overridden, source } = run;
    if (source.path) assertOutputsAreNotInput(source.path, [run.markdownPath]);
    const files = run.formatted
      ? plannedOutputPaths(this.formatOptions(run))
      : run.markdownPath
        ? [run.markdownPath]
        : [];
    if (options.exportMetadata && options.exportPath) files.push(path.resolve(options.exportPath));
    const { metadata } = parseYamlFrontMatter(source.text, source.name);
    const plan: Plan = {
      files,
      outputs: files.map(file => ({ path: file, exists: fs.existsSync(file) })),
      archiveDir: options.archiveSource ? this.archiveDirectory() : undefined,
      applied,
      ignored,
      overridden,
      request: readForceCommands(metadata ?? {}),
      options,
      origins: this.originsOf(run),
      source,
    };
    PLANNED.set(plan, run);
    return plan;
  }

  /**
   * Processes a plan in memory: nothing is written or printed.
   *
   * @throws {LegalMarkdownError} What processing the document throws
   */
  public async inspect(plan: Plan): Promise<Inspection> {
    const run = runOf(plan);
    const result = await logger.withLogLevel('none', () =>
      this.processDocument({ ...run, options: { ...run.options, exportMetadata: false } })
    );
    return {
      unresolvedFields: result.unresolvedFields ?? [],
      warnings: result.warnings ?? [],
      sources: result.sourceMap.files.map(file => ({ path: file.path, text: file.text })),
    };
  }

  /**
   * Runs a plan: what it says, with the text it read.
   *
   * @returns {Promise<RunResult>} What was written
   */
  public async run(plan: Plan): Promise<RunResult> {
    const run = runOf(plan);
    this.verbose = Boolean(this.options.verbose || run.options.debug);
    return this.execute(run);
  }

  /** Where each value shown in a plan comes from. */
  private originsOf({ options, applied }: Run): Plan['origins'] {
    const given = this.options as Record<string, unknown>;
    const values = options as Record<string, unknown>;
    const origins: Plan['origins'] = {};
    for (const key of PLANNED_VALUES) {
      const configKey = CONFIG_KEYS[key];
      if (applied.includes(COMMAND_FLAGS[key])) origins[key] = 'document';
      else if (given[key] !== undefined) origins[key] = 'given';
      else if (values[key] === undefined) continue;
      else origins[key] = configKey ? configOrigin(configKey) : 'default';
    }
    return origins;
  }

  private prepareFile(inputPath: string, outputPath?: string): Run {
    const resolvedInputPath = resolveFilePath(this.options.basePath, inputPath);

    // Check if file exists before trying to read it
    if (!fs.existsSync(resolvedInputPath)) {
      throw new FileNotFoundError(resolvedInputPath);
    }
    if (UNSUPPORTED_EXTENSIONS.has(path.extname(resolvedInputPath).toLowerCase())) {
      throw new UnsupportedInputError(resolvedInputPath);
    }

    const text = readFileSync(resolvedInputPath);
    // Relative paths in the document are resolved from its own directory
    return this.prepare(
      { name: inputPath, text, path: resolvedInputPath },
      path.dirname(resolvedInputPath),
      outputPath
    );
  }

  /** Takes every decision of a run: options, names and destinations. Writes nothing. */
  private prepare(source: DocumentSource, dir: string, outputPath?: string): Run {
    const { metadata } = parseYamlFrontMatter(source.text, source.name);
    // --headers works on the source of the document, it does not produce it
    const honored = !this.options.autoPopulateHeaders && this.options.honorForceCommands !== false;
    const force = honored ? readForceCommands(metadata ?? {}) : null;

    const { options, applied, unused, overridden } = resolveOptions<CliOptions>({
      given: { ...this.options, output: outputPath, basePath: dir, source },
      chosen: this.options.chosen,
      config: getConfig(),
      commands: force ? this.commandsFor(source, force.commands, outputPath) : undefined,
    });

    const formatted = Boolean(options.html || options.pdf || options.docx);
    this.assertFlagsMakeSense(options, formatted);

    const { outputDir, baseName } = this.resolveNames(source, options);
    const run: Run = {
      source,
      dir,
      options,
      applied,
      ignored: [...(force?.ignored ?? []), ...unused],
      overridden,
      outputDir,
      baseName,
      formatted,
    };
    run.markdownPath = this.resolveMarkdownPath(run);
    this.assertExportPath(run);

    if (run.markdownPath && BINARY_EXTENSION.test(run.markdownPath)) {
      const format = path.extname(run.markdownPath).slice(1).toLowerCase();
      throw new UsageError(
        `"${run.markdownPath}" would hold Markdown, not ${format.toUpperCase()}. Use --${format} to generate it.`
      );
    }
    if (options.outputName) this.assertInsideOutputDir(run);
    if (options.archiveSource && source.path) this.assertArchiveLeavesSourceDir(source.path);
    return run;
  }

  /** The commands of a document, without the ones that have nowhere to write. */
  private commandsFor(
    source: DocumentSource,
    commands: ParsedCommands,
    outputPath: string | undefined
  ): ParsedCommands {
    if (source.path || outputPath || (commands.outputName && !this.options.stdout)) return commands;
    // A document from stdin has no name of its own: without an output only text can go out
    return {
      ...commands,
      html: this.options.stdout ? commands.html : undefined,
      pdf: undefined,
      docx: undefined,
    };
  }

  private assertFlagsMakeSense(options: CliOptions, formatted: boolean): void {
    if (options.exportPath !== undefined && !options.exportMetadata) {
      throw new UsageError(
        '--output-path (-o) is the path of the metadata export, not of the document: add --export-yaml or --export-json. The output of the document is the second argument.'
      );
    }
    if (!options.autoPopulateHeaders) return;
    if (formatted || options.toMarkdown || options.exportMetadata || options.archiveSource) {
      throw new UsageError(
        '--headers writes the source with its header patterns filled in: it cannot be combined with output formats, --to-markdown, metadata export or --archive-source.'
      );
    }
  }

  /** The file of a metadata export holds one format, and nothing else. */
  private assertExportPath(run: Run): void {
    const { options, markdownPath } = run;
    const file = options.exportMetadata ? exportFile(options.exportPath) : undefined;
    if (!file) return;
    if (exportFormats(options.exportFormat).length > 1) {
      throw new UsageError(
        `--output-path "${file}" is one file and two formats are exported. Give a directory, or export one format.`
      );
    }
    const outputs = run.formatted ? plannedOutputPaths(this.formatOptions(run)) : [];
    if (markdownPath) outputs.push(markdownPath);
    if (outputs.some(output => canonicalPath(output) === canonicalPath(file))) {
      throw new UsageError(
        `--output-path "${file}" is the path of the metadata export and also of the document. Give another one.`
      );
    }
  }

  /** Directory and base name of the outputs: the command line, then the document, then the input. */
  private resolveNames(
    source: DocumentSource,
    options: CliOptions
  ): { outputDir: string; baseName: string } {
    const outputDir = RESOLVED_PATHS.DEFAULT_OUTPUT_DIR;
    if (options.output) {
      const target = this.resolveOutputPath(options.output);
      return {
        outputDir: path.dirname(target),
        baseName: splitDocumentExtension(target).name,
      };
    }
    if (options.outputName) {
      const target = path.resolve(outputDir, options.outputName.replace(DOCUMENT_EXTENSION, ''));
      return { outputDir: path.dirname(target), baseName: path.basename(target) };
    }
    return { outputDir, baseName: splitDocumentExtension(source.path ?? source.name).name };
  }

  private resolveMarkdownPath({ source, options, outputDir, baseName, formatted }: Run) {
    if (options.metadataOnly) return undefined;
    const asGiven = !formatted && options.output;
    if (!asGiven && !options.toMarkdown) return undefined;
    // It goes to stdout: there is nothing else to write
    if (!asGiven && !formatted && options.stdout) return undefined;

    const named = asGiven
      ? this.resolveOutputPath(asGiven)
      : path.join(outputDir, `${baseName}.md`);
    // Without a name of its own the Markdown copy must not take that of the source
    const renamed =
      !(options.output || options.outputName) ||
      (options.renameMarkdownOverSource && source.path && isSameFile(source.path, named));
    return renamed ? path.join(outputDir, `${baseName}.processed.md`) : named;
  }

  /** `--output-name` comes from the document: it does not leave the output directory. */
  private assertInsideOutputDir(run: Run): void {
    const root = RESOLVED_PATHS.DEFAULT_OUTPUT_DIR;
    const outputs = run.formatted ? plannedOutputPaths(this.formatOptions(run)) : [];
    if (run.markdownPath) outputs.push(run.markdownPath);

    const target = path.join(run.outputDir, run.baseName);
    for (const output of [target, ...outputs]) {
      if (path.resolve(output) === root || resolveWithinRoots(output, [root]) === null) {
        throw new OutputWriteError(
          output,
          `--output-name "${run.options.outputName}" of ${run.source.name} is not a file name inside the output directory (${root})`
        );
      }
    }
  }

  private archiveDirectory(): string {
    return typeof this.options.archiveSource === 'string'
      ? path.resolve(this.options.archiveSource)
      : RESOLVED_PATHS.ARCHIVE_DIR;
  }

  private assertArchiveLeavesSourceDir(inputPath: string): void {
    const archiveDir = this.archiveDirectory();
    if (isSameFile(archiveDir, path.dirname(inputPath))) {
      throw new UsageError(
        `The archive directory (${archiveDir}) is the directory of the source. Choose another one with --archive-source <dir> or paths.archive.`
      );
    }
  }

  private async execute(run: Run): Promise<RunResult> {
    const { source, options, markdownPath } = run;
    const ignored = describeIgnoredCommands(run.ignored);
    if (ignored) logger.warn(ignored);
    for (const message of run.overridden) logger.warn(message);
    if (run.applied.length > 0) {
      this.log(`Applied force commands: ${run.applied.join(', ')}`, 'success');
    }

    // A metadata export is written while the document is processed: make sure it
    // is not the source either, before anything runs.
    if (source.path) {
      assertOutputsAreNotInput(source.path, [
        markdownPath,
        // The exporter takes the path as given, relative to the cwd
        options.exportMetadata && options.exportPath ? path.resolve(options.exportPath) : undefined,
      ]);
    }

    if (options.autoPopulateHeaders) {
      const { autoPopulateYamlFrontMatter } = await import('../core/yaml/yaml-auto-population.js');
      const content = autoPopulateYamlFrontMatter(source.text);
      return { content, files: this.deliverMarkdown(run, content) };
    }
    return run.formatted ? this.executeFormatted(run) : this.executeMarkdown(run);
  }

  /** Processes the document of a run once, as each kind of run does. Writes nothing else. */
  private async processDocument({ source, dir, options, formatted }: Run) {
    // Already resolved: the processor must not apply the document's commands again
    if (!formatted) {
      return processLegalMarkdown(source.text, { ...options, honorForceCommands: false });
    }
    // PHASE 1: Build processing context
    const context = await buildProcessingContext(
      source.text,
      { ...options, honorForceCommands: false },
      dir
    );
    // PHASE 2: Process content ONCE (runs remark pipeline, caches AST)
    return processLegalMarkdown(context.rawContent, {
      ...context.options,
      additionalMetadata: context.metadata, // Pass YAML metadata for header processing
    });
  }

  private async executeMarkdown(run: Run): Promise<RunResult> {
    this.log(USING_PROCESSOR, 'info');
    const result = await this.processDocument(run);
    this.logMetadata(result.metadata);

    const files = this.deliverMarkdown(run, result.content);
    if (result.exportedFiles && result.exportedFiles.length > 0) {
      this.log(`Exported files: ${result.exportedFiles.join(', ')}`, 'success');
      files.push(...result.exportedFiles);
    }

    this.unresolvedFields = result.unresolvedFields ?? [];
    this.reportUnresolvedFields();

    return { content: result.content, files, archive: await this.archive(run, result.content) };
  }

  /** Writes the Markdown where the run says: a file, stdout or both. */
  private deliverMarkdown({ options, markdownPath }: Run, content: string): string[] {
    if (markdownPath) {
      writeFileSync(markdownPath, content);
      this.log(`Output written to: ${markdownPath}`, 'success');
      if (!this.options.silent) console.error('Successfully processed');
    }
    if (options.stdout || (!markdownPath && !options.metadataOnly)) console.log(content);
    return markdownPath ? [markdownPath] : [];
  }

  private logMetadata(metadata: Record<string, unknown>): void {
    if (!this.verbose) return;
    this.log('Metadata:', 'info');
    console.error(JSON.stringify(metadata, null, 2));
  }

  /**
   * Logs messages with appropriate styling and prefixes
   *
   * @private
   * @param {string} message - The message to log
   * @param {'info' | 'success' | 'warn' | 'error'} [level='info'] - The log level
   * @returns {void}
   */
  private log(message: string, level: 'info' | 'success' | 'warn' | 'error' = 'info'): void {
    if (!this.verbose && level === 'info') return;
    if (this.options.silent && level === 'success') return;

    const colors = {
      info: chalk.blue,
      success: chalk.green,
      warn: chalk.yellow,
      error: chalk.red,
    };

    const prefix = {
      info: '[info]',
      success: '[ok]',
      warn: '[warn]',
      error: '[error]',
    };

    console.error(`${prefix[level]} ${colors[level](message)}`);
  }

  /** What `generateAllFormats` is asked for; it also says which files it would write. */
  private formatOptions(
    { source, dir, options, outputDir, baseName, markdownPath }: Run,
    extra: Partial<FormatGenerationOptions> = {}
  ): FormatGenerationOptions {
    return buildFormatGenerationOptions(options, {
      outputDir,
      baseFilename: baseName,
      markdown: Boolean(markdownPath),
      markdownFilename: markdownPath && path.basename(markdownPath, '.md'),
      inputPath: source.path,
      metadata: options.exportMetadata,
      title: options.title,
      basePath: dir,
      pdfMargin: options.pdfMargin,
      ...extra,
    });
  }

  /**
   * Generates formatted output (HTML/PDF/DOCX) using 3-phase pipeline
   *
   * - Phase 1: Build context (parse YAML)
   * - Phase 2: Process content ONCE (run remark pipeline, cache AST)
   * - Phase 3: Generate ALL formats from cached result (no re-processing)
   */
  private async executeFormatted(run: Run): Promise<RunResult> {
    const { source, dir, options } = run;

    const pdfConnector = options.pdf
      ? await resolvePdfConnector(options.pdfConnector ?? 'auto')
      : undefined;

    // The user's --css is used as given; the one of force_commands comes from the document
    const cssPath = options.documentCss
      ? resolveDocumentStylesheet(options.documentCss, { dir, roots: options.importRoots, source })
      : options.css && callerStylesheetPath(options.css);

    this.log(USING_PROCESSOR, 'info');

    // PHASES 1 and 2: the document is processed once
    const processedResult = await this.processDocument(run);
    const { content } = processedResult;
    this.logMetadata(processedResult.metadata);

    this.unresolvedFields = processedResult.unresolvedFields ?? [];

    // PHASE 3: Generate all formats from cached result (NO re-processing!)
    const formatGenerationOptions = this.formatOptions(run, { cssPath, pdfConnector });

    // --html --stdout: the caller wants text on stdout, not a file, and one variant: the
    // review one with --highlight, which asks for it. Render the HTML in
    // memory so nothing is created in (or removed from) the output directory, where a
    // same-named .html of the user's may already exist.
    if (!options.output && options.stdout && options.html && !options.pdf) {
      const rendered = await renderHtmlContent(processedResult, formatGenerationOptions);
      let files = processedResult.exportedFiles ?? [];
      if (formatGenerationOptions.markdown) {
        const written = await generateAllFormats(processedResult, {
          ...formatGenerationOptions,
          html: false,
        });
        files = written.generatedFiles;
      }
      process.stdout.write(rendered.highlight ?? rendered.normal);
      this.showGeneratedFiles(files);
      this.reportUnresolvedFields();
      return { content, files };
    }

    const { generatedFiles } = await generateAllFormats(processedResult, formatGenerationOptions);

    // Show generated files
    this.showGeneratedFiles(generatedFiles, formatGenerationOptions.highlight);

    this.reportUnresolvedFields();

    // Archive source file if requested (reuse processed content from Phase 2)
    return { content, files: generatedFiles, archive: await this.archive(run, content) };
  }

  /**
   * Show generated files with proper grouping and formatting
   *
   * @private
   * @param {string[]} files - Array of generated file paths
   * @param {boolean} hasHighlight - Whether highlight versions were generated
   */
  private showGeneratedFiles(files: string[], hasHighlight?: boolean): void {
    if (files.length === 0 || this.options.silent) {
      return;
    }

    this.log('Files generated successfully!', 'success');
    console.error(describeGeneratedFiles(files, hasHighlight));
  }

  /** Moves the source to the archive directory, after a run that went well. */
  private async archive(
    { source, options }: Run,
    processedContent: string
  ): Promise<SmartArchiveResult | undefined> {
    if (!options.archiveSource || !source.path) return undefined;

    // Use smart archiving that compares original vs processed content
    const result = await new ArchiveManager().smartArchiveFile(source.path, {
      archiveDir: this.archiveDirectory(),
      createDirectory: true,
      conflictResolution: 'rename',
      originalContent: source.text,
      processedContent,
    });

    if (!result.success) {
      // Don't fail the entire operation if archiving fails
      this.log(`Warning: Failed to archive source file: ${result.error}`, 'warn');
    } else if (result.contentsIdentical) {
      this.log(`Source file moved to: ${result.archivedPath}`, 'success');
    } else {
      this.log(`Source file moved to: ${result.archivedOriginalPath}`, 'success');
      this.log(`Processed copy archived to: ${result.archivedProcessedPath}`, 'success');
    }
    return result;
  }

  /**
   * Closes a run: reports the fields the document left unresolved.
   *
   * Called once the outputs are written. In strict mode the report is an error, otherwise a warning.
   *
   * @throws {UnresolvedFieldsError} With `strict` and at least one unresolved field
   */
  private reportUnresolvedFields(): void {
    if (this.unresolvedFields.length === 0) return;
    if (this.options.strict) throw new UnresolvedFieldsError(this.unresolvedFields);
    logger.warn(describeUnresolvedFields(this.unresolvedFields));
  }
}
