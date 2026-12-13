/**
 * @fileoverview Parser of `force_commands`, the options a document asks for.
 *
 * Only parsing happens here: {@link ../options/resolve-options} decides what the
 * commands change. The CLI and the interactive UI honour them; the library does
 * so only when the caller passes `honorForceCommands`.
 *
 * @example
 * ```yaml
 * ---
 * title: Contract
 * client: Acme Corp
 * force_commands: >
 *   --css custom.css --pdf --highlight
 *   --output-name Contract_{{title}}_{{client}}
 * ---
 * ```
 */

import type { YamlValue } from '../../types.js';
import { replaceTemplateVariables } from '../utils/template-variable-replacer.js';

/** The options a document may set. Every one of them has a consumer. */
export interface ParsedCommands {
  /** Stylesheet, confined to the roots of the document */
  css?: string;
  /** Name of the output files, confined to the output directory */
  outputName?: string;
  /** Title of the HTML/PDF/DOCX output */
  title?: string;
  pdf?: boolean;
  html?: boolean;
  docx?: boolean;
  highlight?: boolean;
  astFieldTracking?: boolean;
  logicBranchHighlighting?: boolean;
  /** Page size of the PDF/DOCX output */
  format?: 'A4' | 'Letter';
  landscape?: boolean;
  debug?: boolean;
}

/** What `force_commands` holds. */
export interface ForceCommands {
  commands: ParsedCommands;
  /** What was written and is not applied, with the reason when it is not obvious */
  ignored: string[];
}

type CommandKey = keyof ParsedCommands;
type ValueKey = 'css' | 'outputName' | 'title' | 'format';

/** Flags without a value. */
const FLAGS: Readonly<Record<string, Exclude<CommandKey, ValueKey>>> = {
  pdf: 'pdf',
  html: 'html',
  docx: 'docx',
  highlight: 'highlight',
  'ast-field-tracking': 'astFieldTracking',
  'logic-branch-highlighting': 'logicBranchHighlighting',
  landscape: 'landscape',
  debug: 'debug',
  d: 'debug',
};

/** Options followed by a value. */
const VALUES: Readonly<Record<string, ValueKey>> = {
  css: 'css',
  'output-name': 'outputName',
  outputname: 'outputName',
  title: 'title',
  format: 'format',
};

/** How each option is written, for messages. */
export const COMMAND_FLAGS: Readonly<Record<CommandKey, string>> = {
  css: '--css',
  outputName: '--output-name',
  title: '--title',
  pdf: '--pdf',
  html: '--html',
  docx: '--docx',
  highlight: '--highlight',
  astFieldTracking: '--ast-field-tracking',
  logicBranchHighlighting: '--logic-branch-highlighting',
  format: '--format',
  landscape: '--landscape',
  debug: '--debug',
};

const PAGE_FORMATS: Readonly<Record<string, 'A4' | 'Letter'>> = { a4: 'A4', letter: 'Letter' };

/** The page size named by `value`, whatever its case. */
export function parsePageFormat(value: string): 'A4' | 'Letter' | undefined {
  const key = value.toLowerCase();
  return Object.hasOwn(PAGE_FORMATS, key) ? PAGE_FORMATS[key] : undefined;
}

/**
 * Splits a command string into arguments.
 *
 * Spaces inside quotes or inside `{{ }}` do not split, so a value substituted
 * later can hold spaces without becoming several arguments.
 *
 * @example
 * ```typescript
 * parseCommandArguments('--css "my file.css" --title {{ name }}')
 * // ['--css', 'my file.css', '--title', '{{ name }}']
 * ```
 */
function parseCommandArguments(commandString: string): string[] {
  const args: string[] = [];
  let current = '';
  let quote = '';
  let inTemplate = false;

  for (let i = 0; i < commandString.length; i++) {
    const char = commandString[i];
    const pair = commandString.slice(i, i + 2);

    if (pair === (inTemplate ? '}}' : '{{')) {
      inTemplate = !inTemplate;
      current += pair;
      i++;
    } else if (inTemplate) {
      current += char;
    } else if (quote) {
      if (char === quote) quote = '';
      else current += char;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (/\s/.test(char)) {
      if (current) args.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  if (current) args.push(current);
  return args;
}

/**
 * Parses a `force_commands` string.
 *
 * Only metadata paths (`{{a.b}}`) are substituted, after splitting the string
 * into arguments. An option whose value keeps an unresolved `{{ }}` is ignored.
 *
 * @returns `null` when there is nothing to parse
 *
 * @example
 * ```typescript
 * parseForceCommands('--css theme.css --pdf --output-name {{title}}', { title: 'Svc' });
 * // { commands: { css: 'theme.css', pdf: true, outputName: 'Svc' }, ignored: [] }
 * ```
 */
export function parseForceCommands(
  commandString: string,
  metadata: Record<string, YamlValue> = {}
): ForceCommands | null {
  if (!commandString || typeof commandString !== 'string') return null;

  const commands: ParsedCommands = {};
  const ignored: string[] = [];
  const args = parseCommandArguments(commandString);

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith('-')) {
      ignored.push(arg);
      continue;
    }

    const option = arg.replace(/^-+/, '');
    if (Object.hasOwn(FLAGS, option)) {
      commands[FLAGS[option]] = true;
      continue;
    }
    if (!Object.hasOwn(VALUES, option)) {
      ignored.push(arg);
      // Its value, if it takes one
      if (args[i + 1] !== undefined && !args[i + 1].startsWith('-')) i++;
      continue;
    }

    if (args[i + 1] === undefined || args[i + 1].startsWith('--')) {
      ignored.push(`${arg} (no value)`);
      continue;
    }
    const value = replaceTemplateVariables(args[++i], metadata);
    const unresolved = /\{\{[^}]*\}\}/.exec(value);
    if (unresolved) {
      ignored.push(`${arg} (${unresolved[0]} is not a metadata value)`);
      continue;
    }
    const key = VALUES[option];
    if (key === 'format') {
      const format = parsePageFormat(value);
      if (format) commands.format = format;
      else ignored.push(`${arg} ${value} (use A4 or Letter)`);
    } else if (value.trim()) {
      commands[key] = value;
    } else {
      ignored.push(`${arg} (no value)`);
    }
  }

  return { commands, ignored };
}

/**
 * Check if metadata contains force_commands and extract them
 *
 * @param metadata - Document metadata from YAML front matter
 * @returns Force commands string or null if not found
 */
export function extractForceCommands(metadata: Record<string, YamlValue>): string | null {
  if (!metadata || typeof metadata !== 'object') {
    return null;
  }

  // Check for force_commands field (various naming conventions)
  const possibleKeys = ['force_commands', 'force-commands', 'forceCommands', 'commands'];

  for (const key of possibleKeys) {
    if (key in metadata && typeof metadata[key] === 'string') {
      return metadata[key];
    }
  }

  return null;
}

/** The commands in a document's metadata, or `null` when it has none. */
export function readForceCommands(metadata: Record<string, YamlValue>): ForceCommands | null {
  const commandString = extractForceCommands(metadata);
  return commandString === null ? null : parseForceCommands(commandString, metadata);
}

/** One line for what is not applied, or `null` when everything is. */
export function describeIgnoredCommands(ignored: readonly string[]): string | null {
  return ignored.length > 0 ? `Ignored in force_commands: ${ignored.join(', ')}` : null;
}

// Exported for testing - not part of public API
export { parseCommandArguments as _parseCommandArguments };
