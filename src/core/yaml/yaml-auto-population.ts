/**
 * YAML Front Matter Auto-Population Module for Legal Markdown Documents
 *
 * This module provides functionality to auto-populate YAML front matter with inferred
 * header level patterns and processing properties following the original Legal Markdown
 * specification. It analyzes document structure and generates enhanced metadata.
 *
 * Features:
 * - Document structure analysis for header level inference
 * - Auto-population of missing header level definitions
 * - Properties section generation (no-indent, no-reset, level-style)
 * - The existing front matter is kept as written; only missing keys are added
 * - Support for both traditional (l., ll., lll.) and alternative syntax
 *
 * @example
 * ```typescript
 * import { autoPopulateYamlFrontMatter } from './yaml-auto-population.js';
 *
 * const content = `---
 * level-1: "Article 1."
 * level-2: "Section 1."
 * ---
 * l. Introduction
 * ll. Terms`;
 *
 * const enhanced = autoPopulateYamlFrontMatter(content);
 * // Returns document with enhanced YAML front matter including
 * // all level definitions and Properties section
 * ```
 *
 * @module
 */

import { dump, load } from 'js-yaml';
import { parseYamlFrontMatter } from '../parsers/yaml-parser.js';
import { DEFAULT_HEADER_PATTERNS, DEFAULT_PROPERTIES } from '../../constants/headers.js';

/**
 * Configuration for YAML auto-population
 */
interface YamlAutoPopulationOptions {
  /** Whether to add Properties section with processing configurations */
  includeProperties?: boolean;
  /** Whether to add the header levels the document does not define */
  inferMissingLevels?: boolean;
}

/** Front matter block at the very start of a document, delimiters on their own line */
const FRONT_MATTER = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;

/**
 * Fills in the header patterns and processing properties a document does not define
 *
 * The front matter the document already has is kept as written (formats,
 * quoting, comments, `@today`, line endings); only the missing keys are added
 * after it, emitted by the YAML serializer so the result is always valid YAML.
 *
 * @param {string} content - The document content, with or without front matter
 * @param {YamlAutoPopulationOptions} [options={}] - Configuration options
 * @returns {string} Document whose front matter defines every header level
 * @throws {YamlParsingError} When the existing front matter is not valid YAML
 * @example
 * ```typescript
 * const result = autoPopulateYamlFrontMatter(`---
 * level-1: "Article %n."
 * ---
 * l. Introduction`);
 * // level-1 stays as written; level-2 to level-9 and the properties are added
 * ```
 */
export function autoPopulateYamlFrontMatter(
  content: string,
  options: YamlAutoPopulationOptions = {}
): string {
  const { includeProperties = true, inferMissingLevels = true } = options;

  const block = FRONT_MATTER.exec(content);
  const eol = (block ? block[0] : content).includes('\r\n') ? '\r\n' : '\n';
  const existing = block?.[1] ?? '';

  // Strict parse: an invalid front matter stops the run instead of being replaced by defaults
  const metadata = block
    ? parseYamlFrontMatter(`---${eol}${existing}${eol}---${eol}`, true).metadata
    : {};

  const additions = missingEntries(metadata, includeProperties, inferMissingLevels);
  if (block && additions.length === 0) {
    return content;
  }

  if (!block) {
    return `---${eol}${emit(additions, eol)}---${eol}${eol}${content}`;
  }

  const rest = content.slice(block[0].length);
  if (isFlowMapping(existing)) {
    // Lines cannot be appended to `{ ... }`: serialize the merged mapping instead
    const merged = {
      ...(load(existing) as object),
      ...Object.fromEntries(additions.filter(isEntry)),
    };
    return `---${eol}${dump(merged, { quotingType: '"', lineWidth: -1 }).replace(/\n/g, eol)}---${eol}${rest}`;
  }
  const kept = existing === '' ? '' : existing + eol;
  return `---${eol}${kept}${emit(additions, eol)}---${eol}${rest}`;
}

type Addition = string | [string, string];

function isEntry(addition: Addition): addition is [string, string] {
  return Array.isArray(addition);
}

/** Header levels and properties that the metadata does not define, with their section comments */
function missingEntries(
  metadata: Record<string, unknown>,
  includeProperties: boolean,
  inferMissingLevels: boolean
): Addition[] {
  const missing = (key: string): boolean => !Object.prototype.hasOwnProperty.call(metadata, key);

  const levels: Addition[] = [];
  if (inferMissingLevels) {
    for (const [key, value] of Object.entries(DEFAULT_HEADER_PATTERNS)) {
      if (missing(key)) levels.push([key, value]);
    }
  }
  const properties: Addition[] = [];
  if (includeProperties) {
    for (const [key, value] of Object.entries(DEFAULT_PROPERTIES)) {
      if (missing(key)) properties.push([key, value]);
    }
  }

  return [
    ...(levels.length > 0 ? ['# Structured Headers', ...levels] : []),
    ...(properties.length > 0 ? ['# Properties', ...properties] : []),
  ];
}

/** One line per addition; values go through the YAML serializer, always as quoted strings */
function emit(additions: Addition[], eol: string): string {
  return additions
    .map(item =>
      isEntry(item)
        ? dump(
            { [item[0]]: item[1] },
            { quotingType: '"', forceQuotes: true, lineWidth: -1 }
          ).trimEnd()
        : item
    )
    .map(line => line + eol)
    .join('');
}

function isFlowMapping(yamlText: string): boolean {
  return yamlText.trimStart().startsWith('{');
}

/**
 * Analyzes document content to infer header usage patterns
 *
 * Scans the document content to determine which header levels are actually used
 * and what no-indent patterns might be appropriate.
 *
 * @private
 * @param {string} content - The document content to analyze
 * @returns {Object} Analysis results with detected patterns
 */
function analyzeDocumentStructure(content: string): {
  usedLevels: number[];
  noIndentPattern: string;
  hasAlternativeSyntax: boolean;
} {
  const lines = content.split('\n');
  const usedLevels: Set<number> = new Set();
  const noIndentLines: string[] = [];
  let hasAlternativeSyntax = false;

  for (const line of lines) {
    const trimmedLine = line.trim();

    // Check for traditional syntax (l., ll., lll., etc.)
    const traditionalMatch = trimmedLine.match(/^(l+)\.\s/);
    if (traditionalMatch) {
      const level = traditionalMatch[1].length;
      usedLevels.add(level);
      noIndentLines.push(traditionalMatch[1] + '.');
    }

    // Check for alternative syntax (l2., l3., etc.)
    const alternativeMatch = trimmedLine.match(/^l(\d+)\.\s/);
    if (alternativeMatch) {
      const level = parseInt(alternativeMatch[1], 10);
      usedLevels.add(level);
      hasAlternativeSyntax = true;
      noIndentLines.push(`l${level}.`);
    }
  }

  return {
    usedLevels: Array.from(usedLevels).sort((a, b) => a - b),
    noIndentPattern: noIndentLines.length > 0 ? noIndentLines.join(', ') : '',
    hasAlternativeSyntax,
  };
}

/**
 * Generates appropriate no-indent pattern based on document analysis
 *
 * @private
 * @param {string} content - Document content to analyze
 * @returns {string} Comma-separated no-indent pattern
 */
export function generateNoIndentPattern(content: string): string {
  const analysis = analyzeDocumentStructure(content);
  return analysis.noIndentPattern;
}

/**
 * Validates and normalizes YAML front matter structure
 *
 * Ensures the YAML front matter follows the expected structure with
 * proper sectioning and formatting.
 *
 * @param {Record<string, any>} metadata - Metadata to validate
 * @returns {Record<string, any>} Normalized metadata
 */
export function normalizeYamlStructure(metadata: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};

  // Ensure Structured Headers section comes first
  normalized['# Structured Headers'] = null;

  // Add level definitions in order
  for (let i = 1; i <= 9; i++) {
    const levelKey = `level-${i}`;
    if (metadata[levelKey]) {
      normalized[levelKey] = metadata[levelKey];
    }
  }

  // Add other metadata (excluding comments and level keys)
  for (const [key, value] of Object.entries(metadata)) {
    if (!key.startsWith('level-') && !key.startsWith('#')) {
      normalized[key] = value;
    }
  }

  // Add Properties section
  if (
    metadata['no-indent'] !== undefined ||
    metadata['no-reset'] !== undefined ||
    metadata['level-style'] !== undefined
  ) {
    normalized['# Properties'] = null;

    if (metadata['no-indent'] !== undefined) {
      normalized['no-indent'] = metadata['no-indent'];
    }
    if (metadata['no-reset'] !== undefined) {
      normalized['no-reset'] = metadata['no-reset'];
    }
    if (metadata['level-style'] !== undefined) {
      normalized['level-style'] = metadata['level-style'];
    }
  }

  return normalized;
}

// Exported for testing - not part of public API
export { analyzeDocumentStructure as _analyzeDocumentStructure };
