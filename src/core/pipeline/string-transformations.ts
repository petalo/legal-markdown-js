/**
 * Phase 2: String-Level Transformations
 *
 * This module contains transformations that MUST run on raw string content
 * BEFORE remark AST parsing. These transformations cannot work as remark plugins
 * because the AST fragments multi-line patterns across multiple nodes.
 *
 * Why String Transformations Exist:
 * ─────────────────────────────────────
 * When remark parses markdown into an AST, it splits content into nodes (paragraphs,
 * text, strong, emphasis, etc.). Multi-line patterns get fragmented across these nodes,
 * making it impossible for AST plugins to match complete patterns.
 *
 * Example: Multi-line Optional Clause
 * ```markdown
 * [l. **Warranties**
 *
 * The seller provides warranties.]{includeWarranties}
 * ```
 *
 * As String (BEFORE remark):
 * ✅ Regex can match: /\[(.*?)\]\{(.*?)\}/s
 *
 * As AST (AFTER remark parsing):
 * ❌ Plugin cannot see complete pattern - it's fragmented across:
 *    - Paragraph with Text "[", Text "l. ", Strong "Warranties", Text "]{", ...
 *
 * Transformation Order:
 * ────────────────────
 * 1. Mask the code and the \{{ }} escapes (literal-text.ts), so that no later
 *    step reads them. The caller restores them after the remark plugins.
 *
 * 2. Translate the optional clauses, [content]{condition} and [{{key}}content],
 *    into blocks of the template (optional-clauses.ts).
 *
 * 3. Run the template once: fields, {{#each}}, {{#if}} and the clauses. Each value
 *    is printed as a marker of the value table (value-table.ts). With
 *    `noFields` the template only evaluates the clauses and every other `{{ }}`
 *    stays as written.
 *
 * @module
 * @see docs/architecture/string-transformations.md
 * @see Issue #149 - https://github.com/petalo/legal-markdown-js/issues/149
 */

import {
  CLAUSE_HELPER,
  LocatedTemplateError,
  renderTemplate,
} from '../../extensions/template-loops.js';
import type { FieldTracker } from '../../extensions/tracking/field-tracker.js';
import { logger } from '../../utils/logger.js';
import type { YamlValue } from '../../types.js';
import { TemplateError } from '../../errors/index.js';
import { maskLiteralText, type LiteralText } from './literal-text.js';
import { conditionError, finishClauses, translateClauses } from './optional-clauses.js';
import { ValueTable } from './value-table.js';

/**
 * Options for string-level transformations
 */
interface StringTransformationOptions {
  /** Document metadata for condition evaluation and variable expansion */
  metadata: Record<string, YamlValue>;

  /** Enable debug logging */
  debug?: boolean;

  /** Enable field tracking */
  enableFieldTracking?: boolean;

  /** Records the fields that are printed */
  fieldTracker?: FieldTracker;

  /** Highlight winner branches for conditional logic */
  logicBranchHighlighting?: boolean;

  /** Disable optional clause processing */
  noClauses?: boolean;

  /** Do not substitute `{{fields}}`: fields, blocks, helpers and `{{{fields}}}` stay as written */
  noFields?: boolean;

  /** A value such as `[To be defined]` is still pending */
  bracketedAsPending?: boolean;

  /** Names the origin of a 1-based line of the content, for the errors */
  locate?: (line: number) => string;
}

/**
 * Result of string transformations
 */
interface StringTransformationResult {
  /** Transformed content ready for remark AST parsing */
  content: string;

  /** A copy of the metadata */
  metadata: Record<string, YamlValue>;

  /** Puts back the code and the escapes, masked in `content` */
  literals: LiteralText;

  /** The printed values, as markers in `content` */
  values: ValueTable;

  /** Fields and helper calls without a value, in order of appearance */
  unresolvedFields: string[];
}

/**
 * Apply all string-level transformations in the correct order
 *
 * This is the main entry point for Phase 2 string transformations.
 * See the module comment for the order.
 *
 * @param content - Raw markdown content (without YAML frontmatter)
 * @param options - Transformation options
 * @returns Transformed content, with its code and escapes masked
 * @throws {TemplateError} When a condition or a template cannot be evaluated
 *
 * @example
 * ```typescript
 * const result = await applyStringTransformations(
 *   content,
 *   {
 *     metadata: { items: [...], includeWarranty: true },
 *     debug: true,
 *     enableFieldTracking: true
 *   }
 * );
 *
 * // result.content is ready for remark AST parsing
 * // result.literals.restoreTree(tree) puts the code back after the plugins
 * ```
 */
export async function applyStringTransformations(
  content: string,
  options: StringTransformationOptions
): Promise<StringTransformationResult> {
  const metadata = { ...options.metadata };
  const locate = options.locate ?? (line => `line ${line}`);

  if (options.debug) {
    logger.debug('Starting Phase 2 transformations');
    logger.debug('Content length', content.length);
  }

  const literals = maskLiteralText(content, metadata);
  const translated = options.noClauses
    ? { content: literals.content, clauses: [] }
    : translateClauses(literals.content, literals.mark, locate);

  if (options.debug) {
    logger.debug(`Found ${translated.clauses.length} optional clauses`);
    logger.debug('Processing template loops (Handlebars)');
  }

  const values = new ValueTable(literals.valueAlphabet);
  const unresolved = new Set<string>();

  // With `noFields` only the clauses use the template engine, and nothing else in it
  const runTemplate = (text: string): string =>
    renderTemplate(text, {
      metadata,
      values,
      tracker: options.fieldTracker,
      onUnresolved: name => unresolved.add(name),
      valueRules: { bracketedAsPending: options.bracketedAsPending },
      highlightBranches: options.enableFieldTracking && options.logicBranchHighlighting,
    });

  let processedContent: string;
  try {
    if (!options.noFields) {
      processedContent = runTemplate(translated.content);
    } else if (translated.clauses.length === 0) {
      processedContent = translated.content;
    } else {
      processedContent = literals.showTemplates(
        runTemplate(literals.hideTemplates(translated.content, CLAUSE_HELPER))
      );
    }
  } catch (error) {
    if (!(error instanceof LocatedTemplateError)) throw error;
    const message = literals.restore(error.message).replaceAll(literals.mark, '');
    if (error.clause !== undefined) {
      throw conditionError(literals.content, translated.clauses[error.clause], locate, message);
    }
    throw new TemplateError(`${locate(error.line)}: ${message}`, undefined, {
      cause: error.cause ?? error,
    });
  }
  processedContent = finishClauses(processedContent, literals.mark);

  if (options.debug) {
    logger.debug('Template loops processed');
    logger.debug('Final content length', processedContent.length);
  }

  return {
    content: processedContent,
    metadata,
    literals,
    values,
    unresolvedFields: [...unresolved],
  };
}
