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
 * What the caller gives and the document replaces with another value is listed in
 * `overridden`, for a warning.
 *
 * @module
 */

import * as path from 'path';
import type { LegalMdConfig } from '../../config/schema.js';
import type { ProcessingOptions } from '../../types.js';
import { COMMAND_FLAGS, type ParsedCommands } from '../parsers/force-commands-parser.js';
import { callerStylesheetPath, documentStylesheetPath } from './document-stylesheet.js';

type CommandKey = keyof ParsedCommands;

/** Where the options of a run come from. */
export interface OptionSources<T extends ProcessingOptions = ProcessingOptions> {
  /** What the caller gives. `undefined` means "not given" */
  given: T;
  /** Corrections to `given` about what the user chose; they only affect the warnings */
  chosen?: Partial<Pick<ProcessingOptions, CommandKey>>;
  /** Defaults of the configuration. The library has none */
  config?: LegalMdConfig;
  /** The sides of `pdf.margin` that a configuration file sets */
  configuredMargin?: ProcessingOptions['givenPdfMargin'];
  /** What the document asks for, when it is honoured */
  commands?: ParsedCommands;
}

/** The outcome of {@link resolveOptions}. */
export interface ResolvedOptions<T extends ProcessingOptions = ProcessingOptions> {
  options: T;
  /** The flags of `commands` that change something in this run */
  applied: string[];
  /** The flags of `commands` about an output that this run does not write, with the reason */
  unused: string[];
  /** One message for each option of the caller that `commands` replaces */
  overridden: string[];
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

/** What the commands about an output ask of it. */
const NEEDED_OUTPUT: Partial<Record<CommandKey, string>> = {
  css: 'no HTML, PDF or DOCX output',
  title: 'no HTML, PDF or DOCX output',
  format: 'no PDF or DOCX output',
  landscape: 'no PDF or DOCX output',
};

/** The commands that would be lost without a word. A name has nothing to lose. */
function describeUnused(commands: ParsedCommands, applicable: Partial<ParsedCommands>): string[] {
  return Object.entries(commands).flatMap(([name, value]) => {
    const key = name as CommandKey;
    const reason = NEEDED_OUTPUT[key];
    const isLost = value !== undefined && reason && applicable[key] === undefined;
    return isLost ? [`${COMMAND_FLAGS[key]} (${reason})`] : [];
  });
}

/** A value for a message: the document's cannot add lines or control the terminal. */
function printable(value: unknown): string {
  const text = String(value);
  if (/^[\p{L}\p{N}_./\\:@+~-]+$/u.test(text)) return text;
  return JSON.stringify(text).replace(
    /[\p{C}\p{Zl}\p{Zp}]/gu,
    char => `\\u${char.codePointAt(0)!.toString(16).padStart(4, '0')}`
  );
}

/** What each side asks for, as it has to be compared. `null` when they agree. */
function conflict(
  key: CommandKey,
  forced: unknown,
  given: ProcessingOptions
): { given: unknown; forced: unknown } | null {
  if (key !== 'css') {
    const own = given[key];
    return own === undefined || own === forced ? null : { given: own, forced };
  }
  // The wrappers of the library call it `cssPath`
  const own = given.cssPath ?? given.css;
  if (!own) return null;
  const ownPath = given.cssPath ? path.resolve(own) : callerStylesheetPath(own);
  const forcedPath = documentStylesheetPath(String(forced), given.basePath ?? '.');
  if (ownPath === forcedPath) return null;
  // Two files under one name: only the whole path tells them apart
  return own === forced ? { given: ownPath, forced: forcedPath } : { given: own, forced };
}

function describeOverridden(commands: Partial<ParsedCommands>, given: ProcessingOptions): string[] {
  return Object.entries(commands).flatMap(([name, forced]) => {
    const key = name as CommandKey;
    const values = conflict(key, forced, given);
    if (!values) return [];
    const own = `${COMMAND_FLAGS[key]} ${printable(values.given)}`;
    return [`${own} ignored: force_commands sets ${printable(values.forced)}`];
  });
}

/** Resolves the options of a run. See the module comment for the precedence. */
export function resolveOptions<T extends ProcessingOptions>({
  given,
  chosen,
  config,
  configuredMargin,
  commands = {},
}: OptionSources<T>): ResolvedOptions<T> {
  const applicable = applicableCommands(commands, given);
  const { css, ...rest } = applicable;
  // The stylesheet of a document is confined to its roots; the caller's is not
  const options: ProcessingOptions = { ...given, ...rest, ...(css && { documentCss: css }) };

  // Asking for the branches is asking for what they need
  if (options.logicBranchHighlighting) options.astFieldTracking ??= true;

  if (config) {
    const { processing, pdf } = config;
    // Highlighting is a variant of the formatted outputs: it is not a reason to
    // put tracking spans in a Markdown output
    if (writesDocument(options)) options.highlight ??= processing.highlight;
    if (processing.enableFieldTracking) {
      options.enableFieldTracking ??= true;
      options.enableFieldTrackingInMarkdown ??= true;
    }
    options.astFieldTracking ??= processing.astFieldTracking;
    options.logicBranchHighlighting ??= processing.logicBranchHighlighting;
    if (processing.bracketedAsPending) options.bracketedAsPending ??= true;
    options.format ??= pdf.format;
    options.pdfConnector ??= pdf.connector;
    options.givenPdfMargin ??= options.pdfMargin ?? configuredMargin;
    options.pdfMargin ??= pdf.margin;
  }

  if (options.highlight) {
    // The Markdown is no variant: it has spans only when they are asked for
    if (!options.enableFieldTracking) options.enableFieldTrackingInMarkdown ??= false;
    options.enableFieldTracking = true;
    options.includeHighlighting ??= true;
  }
  if (options.enableFieldTrackingInMarkdown) {
    options.enableFieldTracking = true;
  }

  return {
    options: options as T,
    applied: Object.keys(applicable).map(key => COMMAND_FLAGS[key as keyof ParsedCommands]),
    unused: describeUnused(commands, applicable),
    overridden: describeOverridden(applicable, { ...given, ...chosen }),
  };
}
