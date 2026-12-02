/**
 * Calendar dates: a year, a month and a day, with no instant and no time zone.
 *
 * Every date of a document is one of these, from the front matter to the
 * helpers, so the day that prints never depends on where the document is
 * processed. "Today" is the local date of whoever runs the tool.
 *
 * @module
 */

import { getConfig } from '../../config/index.js';
import { ValidationError } from '../../errors/index.js';

const ISO_FORMAT = 'YYYY-MM-DD';

/** Formats with a name, for `formatDate`, `@today[name]` and `date-format`. */
const NAMED_FORMATS: Record<string, string> = {
  iso: ISO_FORMAT,
  'yyyy-mm-dd': ISO_FORMAT,
  us: 'MM/DD/YYYY',
  'mm/dd/yyyy': 'MM/DD/YYYY',
  eu: 'DD/MM/YYYY',
  european: 'DD/MM/YYYY',
  'dd/mm/yyyy': 'DD/MM/YYYY',
  legal: 'MMMM D, YYYY',
  long: 'MMMM D, YYYY',
  medium: 'MMM D, YYYY',
  short: 'MMM D, YY',
};

const TOKEN = /YYYY|MMMM_ES|MMMM|MMM|dddd|ddd|YY|MM|DD|Do|M|D/g;

/**
 * Where a pattern has tokens: a run of them as a whole word (`YYMMDD`), one of a
 * single letter or `Do` as a whole word, or one of three or more letters anywhere.
 */
const FORMAT_TOKENS =
  /(?<![\p{L}\p{N}_])(?:(?:YYYY|MMMM_ES|MMMM|MMM|dddd|ddd|YY|MM|DD)+|Do|M|D)(?![\p{L}\p{N}_])|YYYY|MMMM_ES|MMMM|MMM|dddd|ddd/gu;

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** How a date prints when nothing else gives it a format. */
interface DateDisplay {
  format: string;
  locale?: string;
  /** The value itself asked for the format (`@today[long]`), so exports keep it. */
  explicit?: boolean;
}

/** A day of the calendar. Prints in ISO unless it carries a display format. */
export class CalendarDate {
  readonly year: number;
  /** 1 to 12 */
  readonly month: number;
  readonly day: number;
  readonly display?: DateDisplay;

  /** @throws {ValidationError} When the calendar has no such day */
  constructor(year: number, month: number, day: number, display?: DateDisplay) {
    const date = utcDate(year, month, day);
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      throw new ValidationError(`Invalid date: ${isoText(year, month, day)}`, 'date');
    }
    this.year = year;
    this.month = month;
    this.day = day;
    if (display) this.display = display;
  }

  /** The local date of whoever runs the tool. */
  static today(): CalendarDate {
    return CalendarDate.fromLocal(new Date());
  }

  /** The local day of an instant. */
  static fromLocal(date: Date): CalendarDate {
    return new CalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }

  withDisplay(display: DateDisplay | undefined): CalendarDate {
    return new CalendarDate(this.year, this.month, this.day, display);
  }

  /** 0 (Sunday) to 6 */
  get weekday(): number {
    return utcDate(this.year, this.month, this.day).getUTCDay();
  }

  addDays(days: number): CalendarDate {
    return this.move(this.year, this.month, this.day + days);
  }

  /** Adds months; a day the target month does not have becomes its last day. */
  addMonths(months: number): CalendarDate {
    const index = this.year * 12 + (this.month - 1) + months;
    const year = Math.floor(index / 12);
    const month = index - year * 12 + 1;
    const lastDay = utcDate(year, month + 1, 0).getUTCDate();
    return this.move(year, month, Math.min(this.day, lastDay));
  }

  /** Adds years; February 29 becomes March 1 in a year that does not have it. */
  addYears(years: number): CalendarDate {
    return this.move(this.year + years, this.month, this.day);
  }

  private move(year: number, month: number, day: number): CalendarDate {
    const date = utcDate(year, month, day);
    if (Number.isNaN(date.getTime())) {
      throw new ValidationError(`Date out of range, from ${this.toISO()}`, 'date');
    }
    return new CalendarDate(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      date.getUTCDate(),
      this.display
    );
  }

  toISO(): string {
    return isoText(this.year, this.month, this.day);
  }

  toString(): string {
    return this.display
      ? formatCalendarDate(this, this.display.format, this.display.locale)
      : this.toISO();
  }

  /** ISO, except for a value that asked for its own format. */
  toJSON(): string {
    return this.display?.explicit ? this.toString() : this.toISO();
  }

  /** Comparisons (`<`, `>=`) order by ISO text, so they also work against an ISO string. */
  [Symbol.toPrimitive](hint: string): string {
    return hint === 'number' ? this.toISO() : this.toString();
  }

  /** js-yaml prints a mapping key with `toString` only if it is not a plain object. */
  get [Symbol.toStringTag](): string {
    return 'CalendarDate';
  }
}

/** `Date.UTC` reads the years 0 to 99 as 1900 to 1999; this does not. */
function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

function isoText(year: number, month: number, day: number): string {
  const pad = (value: number, length: number) => String(value).padStart(length, '0');
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** An ISO date, with or without a time; YAML accepts a space before the time. */
export const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:(?:[Tt]|[ \t]+)\d{1,2}:\d{2}.*)?$/;

/**
 * Reads a date value as a calendar date.
 *
 * - ISO text gives the date as written; a time or zone after it is dropped.
 * - Any other text is read as JavaScript does, as a local date.
 * - A `Date` at exactly 00:00 UTC is a date without time, which is how JavaScript
 *   reads `new Date('2025-01-15')`. Any other gives its local day.
 *
 * @throws {ValidationError} When the value is not a date
 */
export function toCalendarDate(value: unknown): CalendarDate {
  if (value instanceof CalendarDate) return value;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw invalidDate(value);
    return value.getTime() % 86_400_000 === 0 ? fromUtc(value) : CalendarDate.fromLocal(value);
  }

  const text = String(value).trim();
  const iso = ISO_DATE.exec(text);
  if (iso) return new CalendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const date = new Date(text);
  if (Number.isNaN(date.getTime())) throw invalidDate(value);
  // JavaScript reads a bare year or year and month as UTC
  return /^\d{4}(?:-\d{2})?$/.test(text) ? fromUtc(date) : CalendarDate.fromLocal(date);
}

function fromUtc(date: Date): CalendarDate {
  return new CalendarDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function invalidDate(value: unknown): ValidationError {
  return new ValidationError(`Invalid date: ${value}`, 'date');
}

/**
 * The pattern for a format: a named one (in any case) or a pattern with at least
 * one date token.
 *
 * @throws {ValidationError} For any other text: printing it in place of a date
 *   would put the name of the format in the document
 */
export function resolveDateFormat(format: string): string {
  const named = NAMED_FORMATS[format.trim().toLowerCase()];
  if (named) return named;
  if (format.search(FORMAT_TOKENS) === -1) {
    throw new ValidationError(
      `Unknown date format "${format}": use legal, long, medium, short, US, EU, ISO ` +
        'or a pattern such as "MMMM D, YYYY"',
      'format'
    );
  }
  return format;
}

/** Formats a date with a named format or a pattern. Month names follow the locale. */
export function formatCalendarDate(date: CalendarDate, format: string, locale?: string): string {
  const pattern = resolveDateFormat(format);
  const { year, month, day } = date;
  const pad = (value: number) => String(value).padStart(2, '0');
  const lang = () => locale || getConfig().processing.locale || 'en';

  const tokens: Record<string, () => string> = {
    YYYY: () => String(year),
    YY: () => pad(year % 100),
    MMMM: () => monthName(month, lang(), 'long'),
    MMMM_ES: () => monthName(month, 'es', 'long'),
    MMM: () => monthName(month, lang(), 'short'),
    MM: () => pad(month),
    M: () => String(month),
    DD: () => pad(day),
    D: () => String(day),
    Do: () => `${day}${ordinalSuffix(day)}`,
    dddd: () => DAY_NAMES[date.weekday],
    ddd: () => DAY_NAMES[date.weekday].slice(0, 3),
  };

  // One pass, so a replaced month name is never read as a token again
  return pattern.replace(FORMAT_TOKENS, run => run.replace(TOKEN, token => tokens[token]()));
}

function monthName(month: number, locale: string, style: 'long' | 'short'): string {
  const name = (lang: string) =>
    new Intl.DateTimeFormat(lang, { month: style, timeZone: 'UTC' }).format(
      utcDate(2025, month, 1)
    );
  try {
    return name(locale);
  } catch {
    return name('en'); // Not a locale
  }
}

function ordinalSuffix(day: number): string {
  if (day >= 11 && day <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][day % 10] ?? 'th';
}

/**
 * Copies metadata with every date as a calendar date that prints in the
 * document's `date-format` and `locale`. Other values are kept as they are.
 *
 * @throws {ValidationError} When `date-format` is not a date format
 */
export function withDocumentDates<T extends Record<string, unknown>>(metadata: T): T {
  const dateFormat = documentDateFormat(metadata);
  if (dateFormat) resolveDateFormat(dateFormat);
  const locale = typeof metadata['locale'] === 'string' ? metadata['locale'].trim() : '';

  // YAML aliases make the metadata a graph: each object is copied once
  const copies = new Map<object, unknown>();

  const convert = (value: unknown): unknown => {
    if (value instanceof CalendarDate) {
      const display = value.display ?? (dateFormat ? { format: dateFormat } : undefined);
      return display ? value.withDisplay({ ...display, ...(locale && { locale }) }) : value;
    }
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? value : convert(toCalendarDate(value));
    }
    if (value === null || typeof value !== 'object') return value;
    if (copies.has(value)) return copies.get(value);

    if (Array.isArray(value)) {
      const copy: unknown[] = [];
      copies.set(value, copy);
      for (const item of value) copy.push(convert(item));
      return copy;
    }

    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return value;
    const copy: Record<string, unknown> = {};
    copies.set(value, copy);
    for (const [key, child] of Object.entries(value)) {
      Object.defineProperty(copy, key, {
        value: convert(child),
        configurable: true,
        enumerable: true,
        writable: true,
      });
    }
    return copy;
  };

  return convert(metadata) as T;
}

/** The `date-format` of a document, if it has one. */
export function documentDateFormat(metadata: Record<string, unknown>): string | undefined {
  const format = metadata['date-format'];
  return typeof format === 'string' && format.trim() ? format : undefined;
}
