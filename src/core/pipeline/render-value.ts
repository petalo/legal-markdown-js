/**
 * How a value is printed. Fields, helpers and loops all print through
 * {@link renderValue}, so a value gives the same text wherever it is read.
 *
 * | Value                                  | What it prints                       |
 * | -------------------------------------- | ------------------------------------ |
 * | absent, `null`, not a number or date   | nothing to print: it is unresolved   |
 * | an object, or a list that holds one    | nothing to print: it is unresolved   |
 * | empty text                             | nothing, and it counts as filled     |
 * | `false`, `0`                           | `false`, `0`                         |
 * | a date                                 | in its own format, or ISO            |
 * | a list                                 | its items, joined by commas          |
 * | `[TEXT]`                               | `[TEXT]`, or pending with the option |
 *
 * @module core/pipeline/render-value
 */

import Handlebars from 'handlebars';
import { CalendarDate, toCalendarDate } from '../dates/calendar-date.js';

/** How values are read. */
export interface ValueRules {
  /** A value such as `[To be defined]` is still pending: it counts as unresolved */
  bracketedAsPending?: boolean;
}

/** What a helper gives when one of its operands has no value. */
export class Unresolved {
  /** @param inCondition - What the call is worth in a condition or a comparison */
  constructor(readonly inCondition?: unknown) {}
}

/** Whether there is no value, or not yet. */
export function isMissing(value: unknown, { bracketedAsPending }: ValueRules = {}): boolean {
  if (value === undefined || value === null || value instanceof Unresolved) return true;
  if (typeof value === 'number') return Number.isNaN(value);
  if (value instanceof Date) return Number.isNaN(value.getTime());
  return bracketedAsPending === true && typeof value === 'string' && /^\[.*\]$/s.test(value);
}

/** The text of a value, or `undefined` when it has none and stays unresolved. */
export function renderValue(
  value: unknown,
  rules: ValueRules = {},
  /** The lists the value is in: YAML aliases can put a list inside itself */
  inside: unknown[] = []
): string | undefined {
  if (isMissing(value, rules)) return undefined;
  if (typeof value === 'string') {
    // `\[text\]` is how a document writes a value with brackets
    return value.startsWith('\\[') && value.endsWith('\\]') ? `[${value.slice(2, -2)}]` : value;
  }
  if (value instanceof Date) return String(toCalendarDate(value));
  if (value instanceof CalendarDate || value instanceof Handlebars.SafeString) {
    return value.toString();
  }
  if (Array.isArray(value)) {
    if (inside.includes(value)) return undefined;
    const items = value.map(item => renderValue(item, rules, [...inside, value]));
    return items.includes(undefined) ? undefined : items.join(',');
  }
  return typeof value === 'object' || typeof value === 'function' ? undefined : String(value);
}
