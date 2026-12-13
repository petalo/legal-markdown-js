/**
 * The title of an output document, the same for HTML, PDF and DOCX.
 *
 * @module
 */

import { CalendarDate, toCalendarDate } from '../../core/dates/calendar-date.js';

/** Plain text for a head field, or undefined when the value is not usable there. */
export function headMetaText(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof CalendarDate) return value.toJSON();
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return toCalendarDate(value).toISO();
  }
  if (Array.isArray(value) && value.every(v => typeof v === 'string')) return value.join(', ');
  return undefined;
}

/**
 * The title asked for, then the `title` of the metadata, then the fallback. An
 * empty one counts as absent.
 */
export function documentTitle(
  explicit: string | undefined,
  metadata: Record<string, unknown> | undefined,
  fallback: string
): string {
  return explicit || headMetaText(metadata?.title)?.trim() || fallback;
}
