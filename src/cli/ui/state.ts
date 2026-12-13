/**
 * What the user chose in `legal-md ui`, and the command line it is. The UI keeps
 * no option of its own: every choice is an argument of `legal-md`, so the
 * command shown is the command run.
 *
 * @module
 */

import { DOCUMENT_EXTENSION } from '../../utils/document-extension.js';

export type Format = 'pdf' | 'docx' | 'html' | 'markdown';

/** In the order they are listed and written on the command line. */
export const FORMATS: readonly Format[] = ['pdf', 'docx', 'html', 'markdown'];

export const FORMAT_FLAGS: Readonly<Record<Format, string>> = {
  pdf: '--pdf',
  docx: '--docx',
  html: '--html',
  markdown: '--to-markdown',
};

export const FORMAT_NAMES: Readonly<Record<Format, string>> = {
  pdf: 'PDF',
  docx: 'DOCX',
  html: 'HTML',
  markdown: 'Markdown',
};

const EXTENSIONS: Readonly<Record<Format, string>> = {
  pdf: '.pdf',
  docx: '.docx',
  html: '.html',
  markdown: '.md',
};

/** The answers. `undefined` is "not given": the configuration or the document decides. */
export interface Choices {
  /** The document, as the CLI argument */
  document: string;
  /** `false` rejects what the document asks for in `force_commands` */
  accept?: boolean;
  /** Formats asked for, besides those of the document */
  formats: Format[];
  highlight?: boolean;
  css?: string;
  page?: 'A4' | 'Letter';
  /** Output argument; when it has no extension, the UI adds one */
  output?: string;
}

/** The format the UI picks itself: `ui.format`, where `auto` is PDF when it can be made. */
export function automaticFormat(setting: 'auto' | Format, pdfAvailable: boolean): Format {
  if (setting !== 'auto') return setting;
  return pdfAvailable ? 'pdf' : 'docx';
}

/**
 * The output argument of a name: with the extension of the first format, so a
 * name such as `contract v1.2` keeps all of itself.
 */
export function outputArgument(name: string, formats: readonly Format[]): string {
  if (DOCUMENT_EXTENSION.test(name)) return name;
  const first = FORMATS.find(format => formats.includes(format)) ?? 'markdown';
  return `${name}${EXTENSIONS[first]}`;
}

/** The arguments of `legal-md` that make these choices. */
export function toArgv(choices: Choices): string[] {
  const options = FORMATS.filter(format => choices.formats.includes(format)).map(
    format => FORMAT_FLAGS[format]
  );
  if (choices.highlight !== undefined) {
    options.push(choices.highlight ? '--highlight' : '--no-highlight');
  }
  if (choices.css) options.push('--css', choices.css);
  if (choices.page) options.push('--format', choices.page);
  if (choices.accept === false) options.push('--no-force-commands');

  const positionals = [choices.document, ...(choices.output ? [choices.output] : [])];
  // A name that starts with a dash is not an option
  if (positionals.some(arg => arg.startsWith('-'))) return [...options, '--', ...positionals];
  return [...positionals, ...options];
}
