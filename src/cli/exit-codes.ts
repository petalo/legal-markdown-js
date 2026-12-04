/**
 * Exit contract of the CLI: which code each error exits with, and the single
 * stable line that reports it.
 *
 * @module
 */

import { LegalMarkdownError } from '../errors/index.js';

/** Exit codes of `legal-md`. */
export const ExitCode = {
  /** Success; there may be warnings */
  OK: 0,
  /** Unclassified error */
  GENERAL: 1,
  /** Invalid arguments or options, or an invalid configuration */
  USAGE: 2,
  /** Input not found or unreadable */
  INPUT: 3,
  /** Output that cannot be written */
  OUTPUT: 4,
  /** Invalid YAML in the frontmatter */
  YAML: 5,
  /** Template error */
  TEMPLATE: 6,
  /** `--strict` with unresolved fields; the document is generated */
  UNRESOLVED: 7,
} as const;

/** The exit code of each error code; anything else is {@link ExitCode.GENERAL}. */
const EXIT_CODE_BY_ERROR_CODE: Record<string, number> = {
  USAGE_ERROR: ExitCode.USAGE,
  FILE_NOT_FOUND: ExitCode.INPUT,
  INPUT_READ_ERROR: ExitCode.INPUT,
  UNSUPPORTED_INPUT: ExitCode.INPUT,
  IMPORT_ERROR: ExitCode.INPUT,
  IMPORT_PROCESSING_ERROR: ExitCode.INPUT,
  OUTPUT_COLLISION: ExitCode.OUTPUT,
  OUTPUT_WRITE_ERROR: ExitCode.OUTPUT,
  METADATA_EXPORT_ERROR: ExitCode.OUTPUT,
  YAML_PARSING_ERROR: ExitCode.YAML,
  TEMPLATE_ERROR: ExitCode.TEMPLATE,
  UNRESOLVED_FIELDS: ExitCode.UNRESOLVED,
};

/** Invalid arguments or options given on the command line. */
export class UsageError extends LegalMarkdownError {
  constructor(message: string) {
    super(message, 'USAGE_ERROR');
    this.name = 'UsageError';
  }
}

/** Exit code for an error. */
export function exitCodeFor(error: unknown): number {
  return error instanceof LegalMarkdownError
    ? (EXIT_CODE_BY_ERROR_CODE[error.code] ?? ExitCode.GENERAL)
    : ExitCode.GENERAL;
}

/** One line for an error: `[error] CODE: message`. */
export function formatCliError(error: unknown): string {
  const code = error instanceof LegalMarkdownError ? error.code : 'GENERAL_ERROR';
  const message = error instanceof Error ? error.message : String(error);
  return `[error] ${code}: ${message.trim().replace(/\s*\n\s*/g, ' ')}`;
}
