/**
 * @fileoverview Custom Error Classes for Legal Markdown Processing
 *
 * This module provides a comprehensive set of custom error classes for the Legal Markdown
 * processing system. All errors inherit from a base LegalMarkdownError class that provides
 * structured error handling with error codes and contextual information.
 *
 * Features:
 * - Base LegalMarkdownError class with error codes and context
 * - Specialized error classes for different failure scenarios
 * - Structured error information for debugging and user feedback
 * - Proper stack trace preservation
 * - Contextual data attachment for detailed error reporting
 * - Type-safe error handling throughout the system
 *
 * @example
 * ```typescript
 * import { YamlParsingError, FileNotFoundError, ValidationError } from './errors';
 *
 * // YAML parsing error
 * throw new YamlParsingError('Invalid YAML syntax', { line: 5, column: 12 });
 *
 * // File not found error
 * throw new FileNotFoundError('./missing-file.md', { operation: 'import' });
 *
 * // Validation error
 * throw new ValidationError('Field is required', 'client.name', { value: '' });
 * ```
 */

/**
 * Base error class for all Legal Markdown processing errors
 *
 * Provides structured error handling with error codes and contextual information.
 * All other error types in the system inherit from this base class.
 *
 * @class LegalMarkdownError
 * @extends {Error}
 * @example
 * ```typescript
 * import { LegalMarkdownError } from './errors';
 *
 * // Create a custom error with context
 * const error = new LegalMarkdownError(
 *   'Processing failed',
 *   'PROCESSING_ERROR',
 *   { file: 'contract.md', step: 'field-resolution' }
 * );
 *
 * console.log(error.code); // 'PROCESSING_ERROR'
 * console.log(error.context); // { file: 'contract.md', step: 'field-resolution' }
 * ```
 */
export class LegalMarkdownError extends Error {
  /** Error code for programmatic error handling */
  public readonly code: string;
  /** Optional contextual data about the error */
  public readonly context?: Record<string, unknown>;

  /**
   * Creates a new LegalMarkdownError instance
   *
   * @param {string} message - Human-readable error message
   * @param {string} code - Error code for programmatic handling
   * @param {Record<string, unknown>} [context] - Optional contextual data
   * @param {ErrorOptions} [options] - Standard error options (`cause`)
   * @example
   * ```typescript
   * const error = new LegalMarkdownError(
   *   'Field resolution failed',
   *   'FIELD_RESOLUTION_ERROR',
   *   { fieldName: 'client.name', value: undefined }
   * );
   * ```
   */
  constructor(
    message: string,
    code: string,
    context?: Record<string, unknown>,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = 'LegalMarkdownError';
    this.code = code;
    this.context = context;

    // Maintains proper stack trace for where our error was thrown (only available on V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, LegalMarkdownError);
    }
  }
}

/**
 * Error thrown when YAML frontmatter parsing fails
 *
 * @class YamlParsingError
 * @extends {LegalMarkdownError}
 * @example
 * ```typescript
 * import { YamlParsingError } from './errors';
 *
 * // YAML parsing error with context
 * throw new YamlParsingError('Invalid YAML syntax at line 5', {
 *   line: 5,
 *   column: 12,
 *   yamlContent: 'title: "Unterminated string...'
 * });
 * ```
 */
export class YamlParsingError extends LegalMarkdownError {
  /**
   * Creates a new YamlParsingError instance
   *
   * @param {string} message - Human-readable error message describing the YAML parsing issue
   * @param {Record<string, unknown>} [context] - Optional contextual data like line number, column, etc.
   */
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'YAML_PARSING_ERROR', context);
    this.name = 'YamlParsingError';
  }
}

/**
 * Error thrown when a required file cannot be found
 *
 * @class FileNotFoundError
 * @extends {LegalMarkdownError}
 * @example
 * ```typescript
 * import { FileNotFoundError } from './errors';
 *
 * // File not found during import
 * throw new FileNotFoundError('./imports/header.md', {
 *   operation: 'import',
 *   basePath: './documents'
 * });
 * ```
 */
export class FileNotFoundError extends LegalMarkdownError {
  /**
   * Creates a new FileNotFoundError instance
   *
   * @param {string} filePath - The path of the file that could not be found
   * @param {Record<string, unknown>} [context] - Optional contextual data like operation type, base path, etc.
   */
  constructor(filePath: string, context?: Record<string, unknown>) {
    super(`File not found: ${filePath}`, 'FILE_NOT_FOUND', { filePath, ...context });
    this.name = 'FileNotFoundError';
  }
}

/**
 * Error thrown when import processing fails
 *
 * @class ImportProcessingError
 * @extends {LegalMarkdownError}
 * @example
 * ```typescript
 * import { ImportProcessingError } from './errors';
 *
 * // Import processing error
 * throw new ImportProcessingError(
 *   'Circular import detected',
 *   './imports/header.md',
 *   { importChain: ['main.md', 'header.md', 'header.md'] }
 * );
 * ```
 */
export class ImportProcessingError extends LegalMarkdownError {
  /**
   * Creates a new ImportProcessingError instance
   *
   * @param {string} message - Human-readable error message describing the import processing issue
   * @param {string} [filePath] - Optional file path where the import error occurred
   * @param {Record<string, unknown>} [context] - Optional contextual data like import chain, operation details, etc.
   */
  constructor(message: string, filePath?: string, context?: Record<string, unknown>) {
    super(message, 'IMPORT_PROCESSING_ERROR', { filePath, ...context });
    this.name = 'ImportProcessingError';
  }
}

/**
 * Error thrown when metadata export operations fail
 *
 * @class MetadataExportError
 * @extends {LegalMarkdownError}
 * @example
 * ```typescript
 * import { MetadataExportError } from './errors';
 *
 * // Metadata export error
 * throw new MetadataExportError(
 *   'Failed to write metadata file',
 *   './output/metadata.yaml',
 *   { format: 'yaml', permissions: 'denied' }
 * );
 * ```
 */
export class MetadataExportError extends LegalMarkdownError {
  /**
   * Creates a new MetadataExportError instance
   *
   * @param {string} message - Human-readable error message describing the metadata export issue
   * @param {string} [exportPath] - Optional path where the export was attempted
   * @param {Record<string, unknown>} [context] - Optional contextual data like export format, permissions, etc.
   */
  constructor(
    message: string,
    exportPath?: string,
    context?: Record<string, unknown>,
    options?: ErrorOptions
  ) {
    super(message, 'METADATA_EXPORT_ERROR', { exportPath, ...context }, options);
    this.name = 'MetadataExportError';
  }
}

/**
 * Error thrown when document validation fails
 *
 * @class ValidationError
 * @extends {LegalMarkdownError}
 * @example
 * ```typescript
 * import { ValidationError } from './errors';
 *
 * // Validation error for a specific field
 * throw new ValidationError(
 *   'Field value is required',
 *   'client.name',
 *   { value: '', required: true, type: 'string' }
 * );
 * ```
 */
export class ValidationError extends LegalMarkdownError {
  /**
   * Creates a new ValidationError instance
   *
   * @param {string} message - Human-readable error message describing the validation issue
   * @param {string} [field] - Optional field name that failed validation
   * @param {Record<string, unknown>} [context] - Optional contextual data like expected value, validation rules, etc.
   */
  constructor(message: string, field?: string, context?: Record<string, unknown>) {
    super(message, 'VALIDATION_ERROR', { field, ...context });
    this.name = 'ValidationError';
  }
}

/**
 * Error thrown when general processing operations fail
 *
 * @class ProcessingError
 * @extends {LegalMarkdownError}
 * @example
 * ```typescript
 * import { ProcessingError } from './errors';
 *
 * // Processing error with processor information
 * throw new ProcessingError(
 *   'Field resolution failed',
 *   'field-processor',
 *   { fieldCount: 25, failedFields: ['client.name', 'date'] }
 * );
 * ```
 */
export class ProcessingError extends LegalMarkdownError {
  /**
   * Creates a new ProcessingError instance
   *
   * @param {string} message - Human-readable error message describing the processing issue
   * @param {string} [processor] - Optional name of the processor that failed
   * @param {Record<string, unknown>} [context] - Optional contextual data like processing stage, affected items, etc.
   * @param {ErrorOptions & { code?: string }} [options] - Standard error options (`cause`) and, for subclasses, their code
   */
  constructor(
    message: string,
    processor?: string,
    context?: Record<string, unknown>,
    options?: ErrorOptions & { code?: string }
  ) {
    super(message, options?.code ?? 'PROCESSING_ERROR', { processor, ...context }, options);
    this.name = 'ProcessingError';
  }
}

/**
 * Error thrown when a template cannot be rendered: legacy syntax, a malformed
 * expression, an unknown helper or a helper that fails.
 *
 * @example
 * ```typescript
 * throw new TemplateError('Missing helper: "shout"');
 * ```
 */
export class TemplateError extends ProcessingError {
  constructor(message: string, context?: Record<string, unknown>, options?: ErrorOptions) {
    super(message, 'template', context, { ...options, code: 'TEMPLATE_ERROR' });
    this.name = 'TemplateError';
  }
}

/**
 * Error thrown when pipeline orchestration fails.
 *
 * @example
 * ```typescript
 * throw new PipelineError('Plugin ordering failed', { stage: 'remark' });
 * ```
 */
export class PipelineError extends LegalMarkdownError {
  constructor(message: string, context?: Record<string, unknown>, options?: ErrorOptions) {
    super(message, 'PIPELINE_ERROR', context, options);
    this.name = 'PipelineError';
  }
}

/**
 * Error thrown when parser-level processing fails.
 *
 * @example
 * ```typescript
 * throw new ParseError('Unable to parse markdown heading token', { line: 12 });
 * ```
 */
export class ParseError extends LegalMarkdownError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'PARSE_ERROR', context);
    this.name = 'ParseError';
  }
}

/**
 * Error thrown when requested PDF generation dependencies are unavailable.
 *
 * @example
 * ```typescript
 * throw new PdfDependencyError();
 * ```
 */
export class PdfDependencyError extends PipelineError {
  constructor(
    message = 'PDF generation requires the optional Puppeteer dependency. Install with: npm install puppeteer-core',
    context?: Record<string, unknown>
  ) {
    super(message, context);
    this.name = 'PdfDependencyError';
  }
}

/**
 * Error thrown when import resolution or import graph processing fails.
 *
 * @example
 * ```typescript
 * throw new ImportError('Circular import detected', { chain: ['a.md', 'b.md', 'a.md'] });
 * ```
 */
export class ImportError extends LegalMarkdownError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'IMPORT_ERROR', context);
    this.name = 'ImportError';
  }
}

/**
 * Error thrown when an output file would be written over the document being read.
 *
 * Raised before anything is written, so the source is left untouched.
 *
 * @example
 * ```typescript
 * throw new OutputCollisionError('/docs/contract.md', '/docs/contract.md');
 * ```
 */
export class OutputCollisionError extends LegalMarkdownError {
  /**
   * @param {string} inputPath - The document being processed
   * @param {string} outputPath - The output that resolves to the same file
   */
  constructor(inputPath: string, outputPath: string) {
    super(
      `Refusing to write "${outputPath}": it is the input file "${inputPath}" and would overwrite it. ` +
        'Choose a different output name.',
      'OUTPUT_COLLISION',
      { inputPath, outputPath }
    );
    this.name = 'OutputCollisionError';
  }
}

/** Short reason of an unknown error, without assuming it is an `Error`. */
function reasonOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/**
 * Error thrown when an input that exists cannot be read (a directory, no
 * permission), or when an explicitly requested stylesheet cannot be loaded.
 *
 * @example
 * ```typescript
 * throw new InputReadError('/docs/contract.css', cause, 'stylesheet');
 * ```
 */
export class InputReadError extends LegalMarkdownError {
  /**
   * @param {string} filePath - The file that could not be read
   * @param {unknown} cause - The underlying error
   * @param {string} [kind='file'] - What the file is, for the message
   */
  constructor(filePath: string, cause: unknown, kind: string = 'file') {
    super(
      `Cannot read ${kind} "${filePath}": ${reasonOf(cause)}`,
      'INPUT_READ_ERROR',
      { filePath, kind },
      { cause }
    );
    this.name = 'InputReadError';
  }
}

/**
 * Error thrown when a configuration cannot be used: a file that cannot be read or
 * a value that is not valid. The CLI treats it as any other usage error.
 *
 * @example
 * ```typescript
 * throw new ConfigurationError('Invalid legal-md configuration: pdf.format must be A4 or Letter');
 * ```
 */
export class ConfigurationError extends LegalMarkdownError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, 'USAGE_ERROR', undefined, options);
    this.name = 'ConfigurationError';
  }
}

/**
 * Error thrown when the input is of a format that cannot be processed.
 *
 * @example
 * ```typescript
 * throw new UnsupportedInputError('/docs/brief.tex');
 * ```
 */
export class UnsupportedInputError extends LegalMarkdownError {
  /** @param {string} filePath - The file, whose extension is not supported */
  constructor(filePath: string) {
    super(
      `Unsupported input format: "${filePath}". Convert it to Markdown first.`,
      'UNSUPPORTED_INPUT',
      { filePath }
    );
    this.name = 'UnsupportedInputError';
  }
}

/**
 * Error thrown when an output file or its directory cannot be written.
 *
 * @example
 * ```typescript
 * throw new OutputWriteError('/docs/out.pdf', cause);
 * ```
 */
export class OutputWriteError extends LegalMarkdownError {
  /**
   * @param {string} outputPath - The output that could not be written
   * @param {unknown} cause - The underlying error
   */
  constructor(outputPath: string, cause: unknown) {
    super(
      `Cannot write output "${outputPath}": ${reasonOf(cause)}`,
      'OUTPUT_WRITE_ERROR',
      { outputPath },
      { cause }
    );
    this.name = 'OutputWriteError';
  }
}

/**
 * Error thrown in strict mode when the document was generated but some fields
 * or cross-references have no value.
 *
 * @example
 * ```typescript
 * throw new UnresolvedFieldsError(['client.name']);
 * ```
 */
export class UnresolvedFieldsError extends LegalMarkdownError {
  /** Fields left unresolved, as listed in the processing result */
  public readonly fields: string[];

  /**
   * @param {string[]} fields - Fields left unresolved
   */
  constructor(fields: string[]) {
    super(describeUnresolvedFields(fields), 'UNRESOLVED_FIELDS', { fields });
    this.name = 'UnresolvedFieldsError';
    this.fields = fields;
  }
}

/** One-line summary of the unresolved fields of a document. */
export function describeUnresolvedFields(fields: string[]): string {
  const noun = fields.length === 1 ? 'unresolved field' : 'unresolved fields';
  return `${fields.length} ${noun}: ${fields.join(', ')}`;
}
