/**
 * YAML Front Matter Parser for Legal Markdown Documents
 *
 * This module provides functionality to parse YAML front matter from Legal Markdown
 * documents, extracting metadata and configuration options for document processing.
 * Invalid YAML is always an error.
 *
 * Features:
 * - YAML front matter parsing with js-yaml library
 * - `@today` as the full value of a field
 * - Typed errors with the line of the document for malformed YAML
 * - Metadata extraction and validation
 * - Content separation from front matter
 * - YAML serialization utilities
 * - Metadata output configuration extraction
 *
 * @example
 * ```typescript
 * import { parseYamlFrontMatter } from './yaml-parser.js';
 *
 * const content = `---
 * title: Legal Agreement
 * date: 2024-01-01
 * parties:
 *   - name: Company A
 *     role: Provider
 * ---
 * # Agreement Content
 * This is the document content.`;
 *
 * const result = parseYamlFrontMatter(content);
 * console.log(result.metadata.title); // "Legal Agreement"
 * console.log(result.content); // "# Agreement Content\nThis is the document content."
 * ```
 *
 * @module
 */

import * as yaml from 'js-yaml';
import { YamlParsingResult } from '../../types.js';
import type { YamlValue } from '../../types.js';
import { YamlParsingError } from '../../errors/index.js';
import { logger } from '../../utils/logger.js';

// ============================================================================
// CUSTOM YAML SCHEMA FOR ISO DATE PARSING
// ============================================================================
// This schema automatically parses ISO date strings (YYYY-MM-DD) as Date objects
// Fixes Issue #142: Allows date helpers to work with YAML date fields without @today
//
// Example:
// ---
// startDate: 2025-01-15  # ← Automatically parsed as Date object
// ---
// {{addYears startDate 2}}  # ← Now works!

/**
 * Custom YAML type for automatic ISO date parsing
 * Converts ISO date strings to Date objects during YAML parsing
 */
const DateType = new yaml.Type('tag:yaml.org,2002:timestamp', {
  kind: 'scalar',
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- js-yaml TypeConstructorOptions requires any
  resolve: (data: any) => {
    if (typeof data === 'string') {
      // Match ISO date patterns: YYYY-MM-DD or full ISO datetime
      const isoDatePattern = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/;
      return isoDatePattern.test(data);
    }
    return false;
  },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- js-yaml TypeConstructorOptions requires any
  construct: (data: any) => {
    // Parse ISO string to Date object
    const date = new Date(data);
    // Validate that the date is valid
    if (isNaN(date.getTime())) {
      throw new YamlParsingError(`Invalid date: ${data}`, { data });
    }
    return date;
  },
  instanceOf: Date,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- js-yaml TypeConstructorOptions requires any
  represent: (data: any) => {
    if (data instanceof Date) {
      return data.toISOString();
    }
    return String(data);
  },
});

/**
 * Custom YAML schema extending default schema with ISO date parsing
 */
const LEGAL_MARKDOWN_SCHEMA = yaml.DEFAULT_SCHEMA.extend([DateType]);

const MAX_YAML_SIZE = 1024 * 1024;
const MAX_YAML_DEPTH = 20;
const MAX_YAML_ALIAS_REFS = 100;

/** A front matter block and the body that follows it. */
interface FrontMatterBlock {
  /** Text between the two fences, without their line breaks */
  yaml: string;
  /** Text after the closing fence */
  body: string;
}

const OPENING_FENCE = /^---[ \t]*(?:\r\n?|\n)/;
const CLOSING_FENCE = /(?:^|\r\n?|\n)---[ \t]*(?=[\r\n]|$)/;
const STARTS_WITH_BLANK_LINE = /^[ \t]*(?:\r|\n)/;
const ENDS_WITH_BLANK_LINE = /(?:\r|\n)[ \t]*$/;

/** Removes the byte order mark some editors write at the start of a file. */
function stripBom(content: string): string {
  return content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
}

/** Builds the error for a front matter problem at a line of the document. */
function invalidFrontMatter(reason: string, line: number, source?: string): YamlParsingError {
  const where = (source ? ` in "${source}"` : '') + ` at line ${line}`;
  return new YamlParsingError(`Invalid YAML Front Matter${where}: ${reason}`, {
    line,
    ...(source !== undefined && { filePath: source }),
  });
}

/**
 * Splits a document into its front matter and its body. It is the only place
 * that decides whether a document has front matter.
 *
 * There is front matter only when the document starts (after an optional BOM)
 * with a line that is exactly `---` and a later line is exactly `---` too. Any
 * other `---` is a thematic break or plain text.
 *
 * Two fences both separated from the text between them by a blank line are
 * ambiguous. If that text looks like front matter (see {@link looksLikeMapping})
 * it is an error: printing it could publish private metadata and dropping it
 * could lose text. Otherwise the fences are thematic breaks.
 *
 * @param content - The document
 * @param source - File the content comes from, named in the error
 * @returns The block, or `null` when the document has no front matter
 * @throws {YamlParsingError} When the fences are ambiguous
 */
export function splitFrontMatter(content: string, source?: string): FrontMatterBlock | null {
  const text = stripBom(content);

  const opening = OPENING_FENCE.exec(text);
  if (!opening) return null;

  const rest = text.slice(opening[0].length);
  const closing = CLOSING_FENCE.exec(rest);
  if (!closing) return null;

  const yamlText = rest.slice(0, closing.index);
  const isPadded =
    yamlText.trim() !== '' &&
    STARTS_WITH_BLANK_LINE.test(yamlText) &&
    ENDS_WITH_BLANK_LINE.test(yamlText);
  if (isPadded) {
    if (!looksLikeMapping(yamlText)) return null;
    const lines = yamlText.split(LINE_BREAK);
    throw invalidFrontMatter(
      'there is a blank line next to both "---" lines; remove those blank lines ' +
        'if this is front matter, or use "***" if they are thematic breaks',
      lines.findIndex(line => line.trim() !== '') + 2,
      source
    );
  }

  return { yaml: yamlText, body: rest.slice(closing.index + closing[0].length) };
}

const LINE_BREAK = /\r\n?|\n/;

/** A line that reads as `key: value` or `key:`, where the key may have spaces. */
const KEY_LINE = /^["']?[\p{L}\p{N}_$].*:(?:\s|$)/u;

/** A line at the margin that reads as `key: value` or `key:` with a one-word key. */
const ONE_WORD_KEY_LINE = /^["']?[\p{L}\p{N}_$][\p{L}\p{N}_$.-]*["']?[ \t]*:(?:\s|$)/u;

const FENCED_CODE = /^(`{3,}|~{3,})[^]*?^\1[`~]*[ \t]*$/gm;

/**
 * Whether the text between two padded fences is front matter or an attempt at it.
 *
 * A YAML mapping is. Text that is not valid YAML is an attempt when its first
 * line (blank lines and comments aside) reads as `key: value` or opens a flow
 * mapping, or when any line at the margin, outside fenced code, reads as
 * `key: value` with a one-word key. Any other text is not: prose, lists,
 * headings. `{{` opens a template field, not a flow mapping.
 */
function looksLikeMapping(text: string): boolean {
  const lines = text.replace(FENCED_CODE, '').split(LINE_BREAK);
  const hasKeyLine = lines.some(line => ONE_WORD_KEY_LINE.test(line));

  const first = lines.map(line => line.trim()).find(line => line !== '' && !line.startsWith('#'));
  if (first === undefined || first.startsWith('{{')) return hasKeyLine;

  if (Buffer.byteLength(text, 'utf8') <= MAX_YAML_SIZE) {
    try {
      const parsed = yaml.load(maskTodayTokens(text).text, { schema: LEGAL_MARKDOWN_SCHEMA });
      return (
        typeof parsed === 'object' &&
        parsed !== null &&
        !Array.isArray(parsed) &&
        !(parsed instanceof Date)
      );
    } catch {
      // Not YAML: judge it by its lines
    }
  }
  return hasKeyLine || KEY_LINE.test(first) || first.startsWith('{');
}

/**
 * Parses YAML Front Matter from a markdown document
 *
 * Extracts the YAML metadata at the start of a document (see
 * {@link splitFrontMatter}) and returns it with the body. A leading BOM is
 * removed. A field whose full value is `@today` or `@today[format]`, quoted or
 * not, gets today's date; the token is plain text anywhere else.
 *
 * @param {string} content - The content of the document to parse
 * @param {string} [source] - File the content comes from, named in the errors
 * @returns {YamlParsingResult} Object containing the content without YAML and the parsed metadata
 * @throws {YamlParsingError} When the front matter is not a valid YAML mapping or exceeds a limit
 * @example
 * ```typescript
 * const content = `---
 * title: Contract
 * version: 1.0
 * ---
 * # Contract Content`;
 *
 * const result = parseYamlFrontMatter(content);
 * // result.metadata = { title: "Contract", version: 1.0 }
 * // result.content = "# Contract Content"
 *
 * parseYamlFrontMatter('---\ntitle: [unclosed\n---\n# Content');
 * // Throws YamlParsingError: "Invalid YAML Front Matter at line 2: ..."
 * ```
 */
export function parseYamlFrontMatter(content: string, source?: string): YamlParsingResult {
  const block = splitFrontMatter(content, source);
  if (!block) {
    return { content: stripBom(content), metadata: {} };
  }

  if (Buffer.byteLength(block.yaml, 'utf8') > MAX_YAML_SIZE) {
    throw new YamlParsingError(`YAML frontmatter exceeds maximum size of ${MAX_YAML_SIZE} bytes`, {
      safetyLimit: true,
      limit: 'size',
      max: MAX_YAML_SIZE,
    });
  }

  const aliasReferenceCount = countYamlAliasReferences(block.yaml);
  if (aliasReferenceCount > MAX_YAML_ALIAS_REFS) {
    throw new YamlParsingError(
      `YAML frontmatter exceeds maximum alias references (${MAX_YAML_ALIAS_REFS})`,
      { safetyLimit: true, limit: 'aliasRefs', max: MAX_YAML_ALIAS_REFS }
    );
  }

  return {
    content: block.body.trim(),
    metadata: loadFrontMatterYaml(block.yaml, source),
  };
}

/**
 * Parses the text of a front matter block into its metadata.
 *
 * @throws {YamlParsingError} When the text is not a YAML mapping or is nested too deep
 */
function loadFrontMatterYaml(yamlText: string, source?: string): Record<string, YamlValue> {
  const masked = maskTodayTokens(yamlText);
  let currentLine = 0;
  let parsed: unknown;

  const invalid = (reason: string, yamlLine: number): YamlParsingError => {
    // The YAML starts on line 2 of the document; js-yaml reports an unterminated
    // value one line past the end of its input
    const lastYamlLine = yamlText.split(LINE_BREAK).length - 1;
    return invalidFrontMatter(reason, Math.min(yamlLine, lastYamlLine) + 2, source);
  };

  try {
    // Custom schema that auto-parses ISO dates
    parsed = yaml.load(masked.text, {
      schema: LEGAL_MARKDOWN_SCHEMA,
      listener: (_event, state) => {
        currentLine = state.line;
      },
    });
  } catch (error) {
    if (error instanceof yaml.YAMLException) {
      const line: number | undefined = error.mark?.line;
      throw invalid(masked.unmask(error.reason), line ?? currentLine);
    }
    // Raised by a type of the schema
    throw invalid(error instanceof Error ? error.message : String(error), currentLine);
  }

  if (exceedsMaxDepth(parsed)) {
    throw new YamlParsingError(`YAML frontmatter exceeds maximum depth of ${MAX_YAML_DEPTH}`, {
      safetyLimit: true,
      limit: 'depth',
      max: MAX_YAML_DEPTH,
    });
  }

  // Nothing but blank lines or comments
  if (parsed === null || parsed === undefined) {
    return {};
  }

  if (typeof parsed !== 'object' || Array.isArray(parsed) || parsed instanceof Date) {
    throw invalid('expected "key: value" fields', 0);
  }

  return resolveTodayValues(parsed, masked.unmask, new Date()) as Record<string, YamlValue>;
}

/** An unquoted `@today` or `@today[format]` that ends its value. */
const UNQUOTED_TODAY =
  /(^|[ \t[{,])(@today(?:\[[^\]\r\n]+\])?)(?=[ \t]*(?:[\r\n,\]}]|$)|[ \t]+#)/gm;

/** `@today` or `@today[format]` as a whole value. */
const TODAY_VALUE = /^@today(?:\[([^\]]+)\])?$/;

/**
 * Makes unquoted `@today` tokens readable by the YAML parser.
 *
 * `@` cannot start a plain YAML scalar, so each token is swapped for a
 * placeholder built with a character the text does not use. The swap knows
 * nothing about YAML and does not need to: whatever string a placeholder ends up
 * in after parsing, `unmask` gives the original text back.
 */
function maskTodayTokens(yamlText: string): {
  text: string;
  unmask: (value: string) => string;
} {
  let code = 0xe000; // First private-use character
  while (code < 0xf8ff && yamlText.includes(String.fromCharCode(code))) code++;
  const mark = String.fromCharCode(code);
  if (!yamlText.includes('@today') || yamlText.includes(mark)) {
    return { text: yamlText, unmask: value => value };
  }

  const tokens: string[] = [];
  const text = yamlText.replace(
    UNQUOTED_TODAY,
    (_match, before: string, token: string) => `${before}${mark}${tokens.push(token) - 1}${mark}`
  );
  const placeholder = new RegExp(`${mark}(\\d+)${mark}`, 'g');
  return {
    text,
    unmask: value => value.replace(placeholder, (_match, index) => tokens[Number(index)]),
  };
}

/**
 * Restores masked text in a parsed YAML value and replaces, in place, every
 * string that is exactly `@today` or `@today[format]` with the date.
 *
 * Objects are visited once: YAML aliases make the same one reachable by many paths.
 */
function resolveTodayValues(
  value: unknown,
  unmask: (value: string) => string,
  today: Date,
  seen: Set<object> = new Set()
): unknown {
  if (typeof value === 'string') {
    const text = unmask(value);
    const match = TODAY_VALUE.exec(text);
    return match ? formatDateForYaml(today, match[1] ?? 'YYYY-MM-DD') : text;
  }

  if (value === null || typeof value !== 'object' || value instanceof Date || seen.has(value)) {
    return value;
  }
  seen.add(value);

  // Re-adding every key keeps their order when one of them has to be unmasked
  const entries = Object.entries(value);
  const renameKeys = entries.some(([key]) => unmask(key) !== key);
  for (const [key, child] of entries) {
    if (renameKeys) delete (value as Record<string, unknown>)[key];
    Object.defineProperty(value, unmask(key), {
      value: resolveTodayValues(child, unmask, today, seen),
      configurable: true,
      enumerable: true,
      writable: true,
    });
  }
  return value;
}

function countYamlAliasReferences(yamlContent: string): number {
  const aliasPattern = /(?:^|[\s[\]{},])\*[A-Za-z0-9_-]+/gm;
  return yamlContent.match(aliasPattern)?.length ?? 0;
}

/** Whether a parsed value is nested too deep; one that contains itself always is. */
function exceedsMaxDepth(value: unknown): boolean {
  try {
    return getYamlDepth(value) > MAX_YAML_DEPTH;
  } catch (error) {
    // An alias inside its own anchor makes the walk endless
    if (error instanceof RangeError) return true;
    throw error;
  }
}

/**
 * Computes the nesting depth of a parsed YAML value.
 *
 * YAML aliases make the parsed value a DAG: the same object can be reachable
 * through many paths. Walking it as a tree is exponential in the alias nesting
 * (nine levels of ten references to the previous anchor is about 10^9 visits),
 * so each node is measured once and memoised by identity.
 */
function getYamlDepth(value: unknown, memo: Map<object, number> = new Map()): number {
  if (value === null || value === undefined || typeof value !== 'object') {
    return 0;
  }

  const cached = memo.get(value);
  if (cached !== undefined) {
    return cached;
  }

  const children: unknown[] = Array.isArray(value) ? value : Object.values(value);
  let deepestChild = 0;
  for (const child of children) {
    deepestChild = Math.max(deepestChild, getYamlDepth(child, memo));
  }

  const depth = deepestChild + 1;
  memo.set(value, depth);
  return depth;
}

/**
 * Serializes metadata to YAML format
 *
 * Converts a JavaScript object to YAML string format using js-yaml library.
 * Handles serialization errors gracefully by returning an empty string and
 * logging the error to the console.
 *
 * @param {Record<string, any>} metadata - The metadata object to serialize
 * @returns {string} YAML string representation of the metadata
 * @example
 * ```typescript
 * const metadata = {
 *   title: "Legal Agreement",
 *   date: "2024-01-01",
 *   parties: [
 *     { name: "Company A", role: "Provider" },
 *     { name: "Company B", role: "Client" }
 *   ]
 * };
 *
 * const yamlString = serializeToYaml(metadata);
 * console.log(yamlString);
 * // Output:
 * // title: Legal Agreement
 * // date: '2024-01-01'
 * // parties:
 * //   - name: Company A
 * //     role: Provider
 * //   - name: Company B
 * //     role: Client
 * ```
 */
export function serializeToYaml(metadata: Record<string, YamlValue>): string {
  try {
    return yaml.dump(metadata);
  } catch (error) {
    logger.error(
      'Error serializing metadata to YAML:',
      error instanceof Error ? error.message : String(error)
    );
    return '';
  }
}

/**
 * Extracts specific metadata output configuration
 *
 * Parses document metadata to extract configuration options for metadata output,
 * including file paths, formats, and inclusion settings. This function looks for
 * specially named metadata fields that control how processed metadata is exported.
 *
 * @param {Record<string, any>} metadata - The document metadata to extract configuration from
 * @returns {Object} Configuration object for metadata output
 * @returns {string} [returns.yamlOutput] - Path for YAML metadata output file
 * @returns {string} [returns.jsonOutput] - Path for JSON metadata output file
 * @returns {string} [returns.outputPath] - General output path for metadata files
 * @returns {boolean} [returns.includeOriginal] - Whether to include original metadata in output
 * @example
 * ```typescript
 * const metadata = {
 *   title: "Contract",
 *   "meta-yaml-output": "contract-metadata.yml",
 *   "meta-json-output": "contract-metadata.json",
 *   "meta-output-path": "./output/",
 *   "meta-include-original": true
 * };
 *
 * const config = extractMetadataOutputConfig(metadata);
 * console.log(config);
 * // Output:
 * // {
 * //   yamlOutput: "contract-metadata.yml",
 * //   jsonOutput: "contract-metadata.json",
 * //   outputPath: "./output/",
 * //   includeOriginal: true
 * // }
 * ```
 */
export function extractMetadataOutputConfig(metadata: Record<string, YamlValue>): {
  yamlOutput?: string;
  jsonOutput?: string;
  outputPath?: string;
  includeOriginal?: boolean;
} {
  return {
    yamlOutput: metadata['meta-yaml-output'] as string,
    jsonOutput: metadata['meta-json-output'] as string,
    outputPath: metadata['meta-output-path'] as string,
    includeOriginal: metadata['meta-include-original'] as boolean,
  };
}

// Date arithmetic functionality is now handled by the remark dates plugin

/**
 * Formats a date for YAML compatibility
 *
 * @private
 * @param {Date} date - The date to format
 * @param {string} format - Format specification
 * @returns {string} Formatted date string
 */
function formatDateForYaml(date: Date, format: string): string {
  try {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dayNumber = date.getDate();

    // Month names for legal format
    const monthNames = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];

    // Handle different format patterns
    switch (format.toLowerCase()) {
      case 'iso':
      case 'yyyy-mm-dd':
        return `${year}-${month}-${day}`;

      case 'us':
      case 'mm/dd/yyyy':
        return `${month}/${day}/${year}`;

      case 'eu':
      case 'dd/mm/yyyy':
        return `${day}/${month}/${year}`;

      case 'legal':
        return `${monthNames[date.getMonth()]} ${dayNumber}, ${year}`;

      case 'long':
        return date.toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        });

      case 'medium':
        return date.toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        });

      case 'short':
        return date.toLocaleDateString('en-US', {
          year: '2-digit',
          month: 'short',
          day: 'numeric',
        });

      default:
        // For any other format, default to ISO
        return `${year}-${month}-${day}`;
    }
  } catch (_error) {
    // Fallback to ISO format if there's an error
    return date.toISOString().split('T')[0];
  }
}

// Exported for testing - not part of public API
export { getYamlDepth as _getYamlDepth, formatDateForYaml as _formatDateForYaml };
