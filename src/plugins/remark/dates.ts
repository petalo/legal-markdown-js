/**
 * Remark plugin for Legal Markdown date processing
 *
 * This plugin processes date references in Legal Markdown documents using
 * AST-based processing. It handles {{@today}} tokens with format specifiers and
 * arithmetic operations, integrating with the comprehensive date helper system.
 *
 * Features:
 * - {{@today}} token processing with format specifiers ({{@today[format]}})
 * - Date arithmetic with +/- operations ({{@today+30}}, {{@today-365}})
 * - Advanced date formatting (legal, ISO, US, European, etc.)
 * - Locale support
 * - Integration with field tracking for highlighting
 * - Comprehensive error handling
 *
 * Architecture:
 * 1. Scan document content for {{@today}} patterns
 * 2. Parse format specifiers and arithmetic operations
 * 3. Process dates using advanced date helpers
 * 4. Replace tokens with formatted dates
 * 5. Integrate with field tracker for highlighting support
 *
 * Ordering:
 * - Run before `remarkTemplateFields` so `{{@today...}}` arithmetic expressions
 *   are resolved before general `{{...}}` field expansion.
 *
 * @example
 * ```typescript
 * import { unified } from 'unified';
 * import remarkParse from 'remark-parse';
 * import remarkDates from './dates.js';
 *
 * const processor = unified()
 *   .use(remarkParse)
 *   .use(remarkDates, {
 *     metadata: { 'date-format': 'legal' },
 *     enableFieldTracking: true
 *   });
 *
 * const result = await processor.process('Contract signed on {{@today[legal]}}.');
 * // Result: "Contract signed on January 15, 2024."
 * ```
 *
 * @module
 */

import { CalendarDate, documentDateFormat } from '../../core/dates/calendar-date.js';
import { TemplateError } from '../../errors/index.js';
import { visit } from 'unist-util-visit';
import type { Plugin } from 'unified';
import type { Root, Text } from 'mdast';
// Date processing functionality is implemented directly in this plugin
import {
  addDays,
  addMonths,
  addYears,
  formatDate,
} from '../../extensions/helpers/advanced-date-helpers.js';
import { fieldTracker } from '../../extensions/tracking/field-tracker.js';
import { fieldSpan } from '../../extensions/tracking/field-span.js';
import type { YamlValue } from '../../types.js';
import { logger } from '../../utils/logger.js';

/**
 * Plugin options for date processing
 */
interface DateProcessingOptions {
  /** Document metadata containing date formatting options */
  metadata: Record<string, YamlValue>;
  /** Enable debug logging */
  debug?: boolean;
  /** Enable field tracking with highlighting during AST processing */
  enableFieldTracking?: boolean;
}

/**
 * Pattern to match @today with optional chained arithmetic and format specifiers.
 * Supports one or more arithmetic segments (e.g. +2y-90d) followed by an optional
 * format specifier (e.g. [US]), or a format specifier alone.
 *
 * Examples: @today, @today+30, @today+2y-90d, @today+2y-90d[US], @today[legal]
 */
const WRAPPED_DATE_PATTERN =
  /\{\{\s*(@today((?:[+-]\d+[dmy]?)+(?:\[[^\]]+\])?|\[[^\]]+\])?)\s*\}\}/g;

/** A single arithmetic step to apply to a date */
interface ArithmeticOp {
  type: 'days' | 'months' | 'years';
  amount: number;
}

/**
 * Parse date token to extract a list of arithmetic operations and an optional format.
 * @param token - Everything after @today (e.g. "+2y-90d[US]", "[legal]", "+1y", "")
 * @returns { arithmeticList, format, isValid }
 */
function parseDateToken(token: string): {
  arithmeticList: ArithmeticOp[];
  format: string | null;
  isValid: boolean;
} {
  if (!token) return { arithmeticList: [], format: null, isValid: true };

  // Valid token: zero-or-more arithmetic segments + optional [format]
  if (!/^(?:[+-]\d+[dmy]?)*(?:\[[^\]]+\])?$/.test(token)) {
    return { arithmeticList: [], format: null, isValid: false };
  }

  // Extract optional [format] specifier
  const formatMatch = token.match(/\[([^\]]+)\]/);
  const format = formatMatch ? formatMatch[1] : null;

  // Remove [format] to isolate arithmetic part
  const arithmeticPart = token.replace(/\[[^\]]+\]/, '');

  // Parse every [+-]\d+[dmy]? segment in order
  const arithmeticList: ArithmeticOp[] = [];
  const opRe = /([+-])(\d+)([dmy]?)/g;
  let m: RegExpExecArray | null;
  while ((m = opRe.exec(arithmeticPart)) !== null) {
    const [, sign, digits, suffix] = m;
    const amount = parseInt(digits) * (sign === '-' ? -1 : 1);
    switch (suffix) {
      case 'm':
        arithmeticList.push({ type: 'months', amount });
        break;
      case 'y':
        arithmeticList.push({ type: 'years', amount });
        break;
      default: // 'd' or no suffix → days
        arithmeticList.push({ type: 'days', amount });
    }
  }

  return { arithmeticList, format, isValid: true };
}

/**
 * Apply arithmetic operation to a date
 */
function applyDateArithmetic(
  baseDate: CalendarDate,
  arithmetic: { type: 'days' | 'months' | 'years'; amount: number } | null
): CalendarDate {
  if (!arithmetic) return baseDate;

  switch (arithmetic.type) {
    case 'days':
      return addDays(baseDate, arithmetic.amount);
    case 'months':
      return addMonths(baseDate, arithmetic.amount);
    case 'years':
      return addYears(baseDate, arithmetic.amount);
    default:
      return baseDate;
  }
}

// Internal function removed - functionality is implemented in processDateReferencesInAST

/**
 * Format date value with optional field tracking wrapper
 */
function formatDateValue(
  value: string,
  originalToken: string,
  enableFieldTracking: boolean = false,
  hasArithmetic: boolean = false
): string {
  if (!enableFieldTracking) {
    return value;
  }

  const fieldName = `date.${originalToken.replace(/[@[\]]/g, '')}`;
  const kind = hasArithmetic ? 'highlight' : 'imported';
  return fieldSpan(fieldName, value, kind);
}

/**
 * Process date references in text nodes with field tracking
 */
function processDateReferencesInAST(
  root: Root,
  metadata: Record<string, YamlValue>,
  enableFieldTracking: boolean = false
): void {
  const locale = typeof metadata['locale'] === 'string' ? metadata['locale'] : undefined;

  visit(root, 'text', (node: Text, index, parent) => {
    const originalValue = node.value;
    let modifiedValue = originalValue;
    let hasChanges = false;

    // Process wrapped {{@today...}} tokens with arithmetic
    modifiedValue = modifiedValue.replace(WRAPPED_DATE_PATTERN, (match, fullToken, token) => {
      try {
        // Parse the token to get arithmetic operations and format
        const { arithmeticList, format: tokenFormat, isValid } = parseDateToken(token);

        // If token is invalid, return original match
        if (!isValid) {
          return match;
        }

        // Use current date as base, then apply each arithmetic step in order
        let date = CalendarDate.today();
        const hasArithmetic = arithmeticList.length > 0;
        for (const op of arithmeticList) {
          date = applyDateArithmetic(date, op);
        }

        // Determine format
        const format = tokenFormat ?? documentDateFormat(metadata);

        // Format the date
        const formattedDate = formatDate(date, format, locale);

        // Track the date field for statistics
        fieldTracker.trackField(`date.${fullToken.replace(/[@[\]]/g, '')}`, {
          value: formattedDate,
          originalValue: match,
          hasLogic: hasArithmetic,
        });

        hasChanges = true;
        return formatDateValue(formattedDate, fullToken, enableFieldTracking, hasArithmetic);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new TemplateError(`Error in ${match}: ${reason}`, undefined, { cause: error });
      }
    });

    // Update node value if changes were made
    if (hasChanges) {
      // If we have HTML in the replacement (field tracking spans), we need to convert to HTML node
      if (enableFieldTracking && modifiedValue.includes('<span')) {
        // Replace the text node with an HTML node to preserve HTML
        if (parent && typeof index === 'number') {
          const htmlNode = {
            type: 'html',
            value: modifiedValue,
          };
          parent.children[index] = htmlNode as unknown as import('mdast').Content;
        }
      } else {
        node.value = modifiedValue;
      }
    }
  });

  // Also process HTML nodes that might contain date references
  visit(root, 'html', (node: { value: string }) => {
    if (!node.value || !node.value.includes('{{') || !node.value.includes('@today')) {
      return;
    }

    let modifiedValue = node.value;
    let hasChanges = false;

    // Process wrapped {{@today...}} tokens in HTML content
    modifiedValue = modifiedValue.replace(
      WRAPPED_DATE_PATTERN,
      (match: string, fullToken: string, token: string) => {
        try {
          const { arithmeticList, format: tokenFormat, isValid } = parseDateToken(token);
          if (!isValid) {
            return match;
          }

          let date = CalendarDate.today();
          const hasArithmetic = arithmeticList.length > 0;
          for (const op of arithmeticList) {
            date = applyDateArithmetic(date, op);
          }

          // Determine format
          const format = tokenFormat ?? documentDateFormat(metadata);

          // Format the date
          const formattedDate = formatDate(date, format, locale);

          // Track the date field for statistics
          fieldTracker.trackField(`date.${fullToken.replace(/[@[\]]/g, '')}`, {
            value: formattedDate,
            originalValue: match,
            hasLogic: hasArithmetic,
          });

          hasChanges = true;

          // For HTML nodes, generate HTML span if field tracking is enabled
          if (enableFieldTracking) {
            const fieldName = `date.${fullToken.replace(/[@[\]]/g, '')}`;
            return fieldSpan(fieldName, formattedDate, hasArithmetic ? 'highlight' : 'imported');
          } else {
            return formattedDate;
          }
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          throw new TemplateError(`Error in ${match}: ${reason}`, undefined, { cause: error });
        }
      }
    );

    // Update HTML node value if changes were made
    if (hasChanges) {
      node.value = modifiedValue;
    }
  });
}

/**
 * Remark plugin for processing date references in Legal Markdown documents
 */
const remarkDates: Plugin<[DateProcessingOptions], Root> = options => {
  const { metadata, debug = false, enableFieldTracking = false } = options;

  return (tree: Root) => {
    if (debug) {
      logger.debug('Processing date references with remark plugin');
    }

    // Process date references in the AST
    processDateReferencesInAST(tree, metadata, enableFieldTracking);

    if (debug) {
      logger.debug('Date reference processing completed');
    }
  };
};

export default remarkDates;
export type { DateProcessingOptions };

// Exported for testing - not part of public API
export {
  parseDateToken as _parseDateToken,
  applyDateArithmetic as _applyDateArithmetic,
  formatDateValue as _formatDateValue,
};
