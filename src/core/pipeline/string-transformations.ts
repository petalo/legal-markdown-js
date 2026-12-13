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
 * 3. Mark where a reference key may be defined, for the error of a key that is defined
 *    twice: the lines that the template adds and removes move the others.
 *
 * 4. Run the template once: fields, {{#each}}, {{#if}} and the clauses. Each value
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
import {
  conditionError,
  droppedValueWarnings,
  finishClauses,
  translateClauses,
} from './optional-clauses.js';
import { ValueTable, type BoundaryAt } from './value-table.js';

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

  /** Where the tracked stretches of `content` start and end */
  boundaries: BoundaryAt[];

  /** Fields and helper calls without a value, in order of appearance */
  unresolvedFields: string[];

  /** Paths of the fields the template reads, printed or not, with `*` for any item of a loop */
  fieldReads: string[][];

  /** Non-fatal problems of the optional clauses, one per place */
  warnings: string[];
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
    ? { content: literals.content, clauses: [], warnings: [] }
    : translateClauses(literals.content, literals.mark, locate, literals.restore);

  if (options.debug) {
    logger.debug(`Found ${translated.clauses.length} optional clauses`);
    logger.debug('Processing template loops (Handlebars)');
  }

  const values = new ValueTable(literals.valueAlphabet);
  const template = markTrailingKeys(
    markDefinitions(translated.content, literals.mark, values),
    values
  );
  const unresolved = new Set<string>();
  const reads = new Map<string, string[]>();
  const droppedValues = new Set<number>();

  // With `noFields` only the clauses use the template engine, and nothing else in it
  const runTemplate = (text: string): string =>
    renderTemplate(text, {
      metadata,
      values,
      tracker: options.fieldTracker,
      onRead: path => reads.set(path.join('.'), path),
      onUnresolved: name => unresolved.add(name),
      onClause: (clause, value) => {
        if (translated.clauses[clause]?.key !== undefined && isNotYesOrNo(value)) {
          droppedValues.add(clause);
        }
      },
      valueRules: { bracketedAsPending: options.bracketedAsPending },
      highlightBranches: options.enableFieldTracking && options.logicBranchHighlighting,
    });

  let processedContent: string;
  try {
    if (!options.noFields) {
      processedContent = runTemplate(template);
    } else if (translated.clauses.length === 0) {
      processedContent = template;
    } else {
      processedContent = literals.showTemplates(
        runTemplate(literals.hideTemplates(template, CLAUSE_HELPER))
      );
    }
  } catch (error) {
    if (!(error instanceof LocatedTemplateError)) throw error;
    const message = values.toText(literals.restore(error.message)).replaceAll(literals.mark, '');
    if (error.clause !== undefined) {
      throw conditionError(literals.content, translated.clauses[error.clause], locate, message);
    }
    throw new TemplateError(`${locate(error.line)}: ${message}`, undefined, {
      cause: error.cause ?? error,
    });
  }
  processedContent = finishClauses(processedContent, literals.mark, values);
  // The Markdown is read without them, so that it is the same with and without tracking
  const { text: finalContent, boundaries } = values.takeBoundaries(processedContent);

  if (options.debug) {
    logger.debug('Template loops processed');
    logger.debug('Final content length', finalContent.length);
  }

  return {
    content: finalContent,
    boundaries,
    metadata,
    literals,
    values,
    unresolvedFields: [...unresolved],
    fieldReads: [...reads.values()],
    // An import can repeat a place
    warnings: [
      ...new Set([
        ...translated.warnings,
        ...droppedValueWarnings(
          literals.content,
          translated.clauses.filter((_clause, index) => droppedValues.has(index)),
          locate
        ),
      ]),
    ],
  };
}

/** A text, a number, a date, a list or an object: more than `[{{key}}text]` asks for. */
function isNotYesOrNo(value: unknown): boolean {
  return value !== undefined && value !== null && typeof value !== 'boolean';
}

/**
 * Puts a marker, which prints nothing, in each `|key|` after a `l.`: it says the line
 * of the document. What is inside a template tag stays as it is.
 */
function markDefinitions(text: string, mark: string, values: ValueTable): string {
  const tag = '\\{\\{[^{}]*\\}\\}';
  const pattern = new RegExp(
    `${tag}|(?<![\\p{L}\\p{N}])l{1,9}\\.[ \\t](?:${tag}|[ \\t${mark}])*\\|(?=[^|\\n]+\\|)`,
    'gu'
  );
  let line = 1;
  let position = 0;
  return text.replace(pattern, (match: string, offset: number) => {
    if (match.startsWith('{{')) return match;
    line += text.slice(position, offset).split('\n').length - 1;
    position = offset;
    return match + values.add({ type: 'value', text: '', markdown: false, line });
  });
}

/** A line that may be a title: a legal header, or a Markdown heading. */
const TITLE_LINE = /(?<![\p{L}\p{N}])l{1,9}\.[ \t]|^ {0,3}#{1,6}[ \t]/u;
const KEY_OR_TAG = /\{\{[^{}]*\}\}|(?<!\\)\|[\p{L}\p{M}\p{N}_.-]+\|/gu;

/**
 * Puts a marker, which prints nothing, after the last `|key|` of each line that may be a
 * title: it says the line of the document, and that nothing is escaped there. If the key
 * ends up at the end of a title that defines nothing, the warning has them. What is
 * inside a template tag stays as it is, and an escaped pipe is no key.
 */
function markTrailingKeys(text: string, values: ValueTable): string {
  return text
    .split('\n')
    .map((line, index) => {
      if (!TITLE_LINE.test(line)) return line;
      const key = [...line.matchAll(KEY_OR_TAG)]
        .filter(([found]) => !found.startsWith('{{'))
        .at(-1);
      if (!key) return line;
      const end = key.index + key[0].length;
      const marker = values.add({ type: 'value', text: '', markdown: false, line: index + 1 });
      return line.slice(0, end) + marker + line.slice(end);
    })
    .join('\n');
}
