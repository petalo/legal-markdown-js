/**
 * The one place where the options of a run are decided. The CLI (file and
 * stdin), the interactive UI and the library wrappers all go through here.
 *
 * Precedence, highest first:
 *
 * 1. `force_commands` of the document, where they are honoured
 * 2. What the caller gives: command-line flags, UI answers, library options
 * 3. The configuration (environment, project file, global file), if any
 * 4. The built-in defaults
 *
 * Two exceptions, both in favour of the command line: an output path given
 * there wins over `--output-name`, and a document cannot turn on the export of
 * its metadata.
 *
 * @module
 */

import type { LegalMdConfig } from '../../config/schema.js';
import type { ProcessingOptions } from '../../types.js';
import { COMMAND_FLAGS, type ParsedCommands } from '../parsers/force-commands-parser.js';

/** Where the options of a run come from. */
export interface OptionSources<T extends ProcessingOptions = ProcessingOptions> {
  /** What the caller gives. `undefined` means "not given" */
  given: T;
  /** Defaults of the configuration. The library has none */
  config?: LegalMdConfig;
  /** What the document asks for, when it is honoured */
  commands?: ParsedCommands;
}

/** The outcome of {@link resolveOptions}. */
export interface ResolvedOptions<T extends ProcessingOptions = ProcessingOptions> {
  options: T;
  /** The flags of `commands` that change something in this run */
  applied: string[];
}

function writesDocument(options: ProcessingOptions): boolean {
  return Boolean(options.html || options.pdf || options.docx);
}

/** The commands that have a consumer in a run with these options. */
function applicableCommands(
  commands: ParsedCommands,
  given: ProcessingOptions
): Partial<ParsedCommands> {
  const html = commands.html ?? given.html;
  const pdf = commands.pdf ?? given.pdf;
  const docx = commands.docx ?? given.docx;
  const formatted = Boolean(html || pdf || docx);
  const paged = Boolean(pdf || docx);
  const named = !given.output && !given.stdout && (formatted || Boolean(given.toMarkdown));

  const hasConsumer: Partial<Record<keyof ParsedCommands, boolean>> = {
    css: formatted,
    title: formatted,
    format: paged,
    landscape: paged,
    outputName: named,
  };
  return Object.fromEntries(
    Object.entries(commands).filter(
      ([key, value]) =>
        value !== undefined && (hasConsumer[key as keyof ParsedCommands] ?? true) === true
    )
  );
}

/** Resolves the options of a run. See the module comment for the precedence. */
export function resolveOptions<T extends ProcessingOptions>({
  given,
  config,
  commands = {},
}: OptionSources<T>): ResolvedOptions<T> {
  const applicable = applicableCommands(commands, given);
  const { css, ...rest } = applicable;
  // The stylesheet of a document is confined to its roots; the caller's is not
  const options: ProcessingOptions = { ...given, ...rest, ...(css && { documentCss: css }) };

  if (config) {
    const { processing, pdf } = config;
    // Highlighting is a variant of the formatted outputs: it is not a reason to
    // put tracking spans in a Markdown output
    if (writesDocument(options)) options.highlight ??= processing.highlight;
    if (processing.enableFieldTracking) {
      options.enableFieldTracking ??= true;
      options.enableFieldTrackingInMarkdown ??= true;
    }
    // A `false` in the configuration is "not set", not a reason to turn off what
    // field tracking brings along
    if (processing.astFieldTracking) options.astFieldTracking ??= true;
    if (processing.logicBranchHighlighting) options.logicBranchHighlighting ??= true;
    options.format ??= pdf.format;
    options.pdfConnector ??= pdf.connector;
    options.pdfMargin ??= pdf.margin;
  }

  if (options.highlight) {
    options.enableFieldTracking = true;
    options.includeHighlighting ??= true;
  }
  if (options.enableFieldTrackingInMarkdown) {
    options.enableFieldTracking = true;
    options.astFieldTracking ??= true;
    options.logicBranchHighlighting ??= true;
  }

  return {
    options: options as T,
    applied: Object.keys(applicable).map(key => COMMAND_FLAGS[key as keyof ParsedCommands]),
  };
}
