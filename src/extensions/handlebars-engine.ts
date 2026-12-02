/* eslint-disable @typescript-eslint/no-explicit-any -- Handlebars helper registration requires any for untyped callback arguments injected by the Handlebars runtime */
/**
 * The helpers of the template engine
 *
 * Each one returns a plain value. How a value is printed and tracked is decided in
 * `template-loops.ts`, so a helper works the same at the top level and as an operand.
 *
 * @module handlebars-engine
 */

import { CalendarDate, documentDateFormat } from '../core/dates/calendar-date.js';
import Handlebars from 'handlebars';
import { extensionHelpers } from './helpers/index.js';
import {
  normalizeInputFormat,
  parseNumber,
  type NumberInputFormat,
} from './helpers/number-helpers.js';
import { coreHelpers } from '../core/helpers/index.js';
import { TemplateError } from '../errors/index.js';

// Helpers only: what belongs to one document travels in the runtime options of a render
const handlebarsInstance = Handlebars.create();
const builtinIfHelper = handlebarsInstance.helpers.if;
const builtinUnlessHelper = handlebarsInstance.helpers.unless;

/** The plain value of a helper operand: a custom helper may return a SafeString. */
function unwrapSafeString(value: unknown): any {
  return value instanceof Handlebars.SafeString ? value.toString() : value;
}

/** The value `eq` and `neq` compare: a date is its ISO text. */
function comparable(value: unknown): unknown {
  const raw = unwrapSafeString(value);
  return raw instanceof CalendarDate ? raw.toISO() : raw;
}

/** The operand of a text helper: `0`, `false` and a date are their text. */
function textOperand(value: unknown): any {
  const raw = unwrapSafeString(value);
  const isScalar = ['number', 'boolean', 'bigint'].includes(typeof raw);
  return isScalar || raw instanceof CalendarDate ? String(raw) : raw;
}

function isBlank(value: unknown): boolean {
  return typeof value === 'string' && value.trim() === '';
}

/** Reads a number held as text, in a local format or as JavaScript writes it (`1e3`). */
function readNumber(text: string, format?: NumberInputFormat): number {
  const number = parseNumber(text, format);
  return Number.isNaN(number) && !format ? Number(text) : number;
}

/**
 * Calls a helper of numbers. An empty operand prints nothing, as an empty field
 * does. The result is always a number.
 *
 * @throws {TemplateError} When an operand or the result is not a number
 */
function calculate(
  name: string,
  operands: unknown[],
  run: (...numbers: number[]) => number,
  format?: NumberInputFormat
): number | string {
  const values = operands.map(unwrapSafeString);
  if (values.some(isBlank)) return '';
  const numbers = values.map(value => {
    const number = typeof value === 'string' ? readNumber(value, format) : value;
    if (typeof number === 'number' && Number.isFinite(number)) return number;
    throw new TemplateError(`${name} needs a number, got ${JSON.stringify(value)}`);
  });
  const result = run(...numbers);
  if (!Number.isFinite(result)) {
    throw new TemplateError(`${name} of ${numbers.join(' and ')} is not a number`);
  }
  return result;
}

function stripHandlebarsOptions<T>(value: T): T | undefined {
  // Handlebars always passes an `options` object as the last argument to every
  // helper. That object has a `hash` property. TypeScript cannot statically
  // narrow `T` to a type that has `hash`, so `as any` is required here to
  // perform the duck-type check at runtime.
  if (value && typeof value === 'object' && 'hash' in (value as any)) {
    return undefined;
  }
  return value;
}

function isHandlebarsOptions(value: unknown): value is Handlebars.HelperOptions {
  // Same rationale as stripHandlebarsOptions: duck-typing `hash` to detect the
  // implicit Handlebars options object injected as the final helper argument.
  return Boolean(value && typeof value === 'object' && 'hash' in (value as any));
}

/**
 * Reads the declared `inputFormat="en|eu"` hash argument of a number helper
 * from whichever argument carries the Handlebars options object.
 */
function inputFormatOf(...args: unknown[]): NumberInputFormat | undefined {
  for (const arg of args) {
    if (isHandlebarsOptions(arg)) return normalizeInputFormat(arg.hash?.inputFormat);
  }
  return undefined;
}

function resolveLocaleArg(thisArg: any, localeArg: any, optionsArg?: any): string | undefined {
  const safeLocale = stripHandlebarsOptions(localeArg);
  if (typeof safeLocale === 'string' && safeLocale.trim()) {
    return safeLocale;
  }

  const options = isHandlebarsOptions(optionsArg)
    ? optionsArg
    : isHandlebarsOptions(localeArg)
      ? localeArg
      : undefined;

  const contextLocale = typeof thisArg?.locale === 'string' ? thisArg.locale : undefined;
  if (contextLocale && contextLocale.trim()) {
    return contextLocale;
  }

  const rootLocale =
    typeof options?.data?.root?.locale === 'string' ? options.data.root.locale : undefined;
  if (rootLocale && rootLocale.trim()) {
    return rootLocale;
  }

  return undefined;
}

// ============================================================================
// CORE HELPERS REGISTRATION
// ============================================================================

handlebarsInstance.registerHelper('today', coreHelpers.today);
handlebarsInstance.registerHelper('formatBasicDate', function (date: any, format?: any) {
  const base = unwrapSafeString(date);
  return isBlank(base)
    ? ''
    : coreHelpers.formatBasicDate(base, stripHandlebarsOptions(format) as string | undefined);
});
handlebarsInstance.registerHelper('parseToday', coreHelpers.parseToday);

handlebarsInstance.registerHelper('if', function (this: any, condition: any, options: any) {
  return (builtinIfHelper as any).call(this, unwrapSafeString(condition), options);
});
handlebarsInstance.registerHelper('unless', function (this: any, condition: any, options: any) {
  return (builtinUnlessHelper as any).call(this, unwrapSafeString(condition), options);
});

/**
 * Block of an optional clause: `if` without its highlight, because the text of a
 * clause can be a whole section, headers included.
 */
export const CLAUSE_HELPER = '__lmClause';
handlebarsInstance.registerHelper(
  CLAUSE_HELPER,
  function (this: any, condition: any, options: any) {
    return (builtinIfHelper as any).call(this, unwrapSafeString(condition), options);
  }
);

/** The helpers that are blocks (`{{#name}}`), besides those of the renderer itself. */
export const BLOCK_HELPERS = new Set(['if', 'unless', 'each', 'with', CLAUSE_HELPER]);

handlebarsInstance.registerHelper('eq', function (a: any, b: any) {
  return comparable(a) === comparable(stripHandlebarsOptions(b));
});
handlebarsInstance.registerHelper('neq', function (a: any, b: any) {
  return comparable(a) !== comparable(stripHandlebarsOptions(b));
});
handlebarsInstance.registerHelper('gt', function (a: any, b: any) {
  return (unwrapSafeString(a) as any) > (unwrapSafeString(stripHandlebarsOptions(b)) as any);
});
handlebarsInstance.registerHelper('gte', function (a: any, b: any) {
  return (unwrapSafeString(a) as any) >= (unwrapSafeString(stripHandlebarsOptions(b)) as any);
});
handlebarsInstance.registerHelper('lt', function (a: any, b: any) {
  return (unwrapSafeString(a) as any) < (unwrapSafeString(stripHandlebarsOptions(b)) as any);
});
handlebarsInstance.registerHelper('lte', function (a: any, b: any) {
  return (unwrapSafeString(a) as any) <= (unwrapSafeString(stripHandlebarsOptions(b)) as any);
});
handlebarsInstance.registerHelper('and', function (...args: any[]) {
  args.pop(); // Handlebars options
  return args.every(operand => Boolean(unwrapSafeString(operand)));
});
handlebarsInstance.registerHelper('or', function (...args: any[]) {
  args.pop(); // Handlebars options
  return args.some(operand => Boolean(unwrapSafeString(operand)));
});
handlebarsInstance.registerHelper('not', function (a: any) {
  return !a;
});

// ============================================================================
// EXTENSION HELPERS REGISTRATION - Date
// ============================================================================

/**
 * Adds an amount to a date. A result with no format of its own prints in the
 * document's `date-format`.
 */
function dateArithmetic(
  add: (date: any, amount: any) => CalendarDate,
  date: any,
  amount: any,
  options: any
): CalendarDate | string {
  const base = unwrapSafeString(date);
  const value = unwrapSafeString(amount);
  if (isBlank(base) || isBlank(value)) return '';

  const result = add(base, value);
  const format = documentDateFormat(options?.data?.root ?? {});
  return result.display || !format
    ? result
    : result.withDisplay({ format, locale: resolveLocaleArg(undefined, undefined, options) });
}

handlebarsInstance.registerHelper('addYears', function (date: any, n: any, options?: any) {
  const safeN = stripHandlebarsOptions(n);
  return dateArithmetic(extensionHelpers.addYears, date, safeN, options);
});
handlebarsInstance.registerHelper('addMonths', function (date: any, n: any, options?: any) {
  const safeN = stripHandlebarsOptions(n);
  return dateArithmetic(extensionHelpers.addMonths, date, safeN, options);
});
handlebarsInstance.registerHelper('addDays', function (date: any, n: any, options?: any) {
  const safeN = stripHandlebarsOptions(n);
  return dateArithmetic(extensionHelpers.addDays, date, safeN, options);
});
handlebarsInstance.registerHelper(
  'formatDate',
  function (this: any, date: any, format?: any, locale?: any, options?: any) {
    const safeFormat = stripHandlebarsOptions(format);
    if (isBlank(unwrapSafeString(date))) return '';
    const resolvedLocale = resolveLocaleArg(this, locale, options ?? locale ?? format);
    return extensionHelpers.formatDate(
      unwrapSafeString(date),
      unwrapSafeString(safeFormat),
      resolvedLocale
    );
  }
);

// ============================================================================
// EXTENSION HELPERS REGISTRATION - Number
// ============================================================================

handlebarsInstance.registerHelper(
  'formatCurrency',
  function (this: any, value: any, currency?: any, decimals?: any, locale?: any, options?: any) {
    // Capture the Handlebars options before any args are nullified.
    // The options object migrates toward the front when fewer positional args
    // are supplied (e.g. {{formatCurrency amount}} puts options in `currency`).
    const hbsOptions =
      options ??
      (isHandlebarsOptions(locale) ? locale : undefined) ??
      (isHandlebarsOptions(decimals) ? decimals : undefined) ??
      (isHandlebarsOptions(currency) ? currency : undefined);
    if (isHandlebarsOptions(locale)) locale = undefined;
    if (isHandlebarsOptions(decimals)) decimals = undefined;
    if (isHandlebarsOptions(currency)) currency = undefined;
    const resolvedLocale = resolveLocaleArg(this, locale, hbsOptions ?? locale ?? decimals);
    return extensionHelpers.formatCurrency(
      unwrapSafeString(value),
      currency,
      decimals,
      resolvedLocale,
      normalizeInputFormat(hbsOptions?.hash?.inputFormat)
    );
  }
);
handlebarsInstance.registerHelper(
  'formatInteger',
  function (value: any, separator?: any, options?: any) {
    const safeSeparator = isHandlebarsOptions(separator) ? undefined : separator;
    return extensionHelpers.formatInteger(
      unwrapSafeString(value),
      safeSeparator,
      inputFormatOf(options, separator)
    );
  }
);
handlebarsInstance.registerHelper(
  'formatPercent',
  function (value: any, decimals?: any, symbol?: any, options?: any) {
    const safeSymbol = isHandlebarsOptions(symbol) ? undefined : symbol;
    const safeDecimals = isHandlebarsOptions(decimals) ? undefined : decimals;
    return extensionHelpers.formatPercent(
      unwrapSafeString(value),
      safeDecimals,
      safeSymbol,
      inputFormatOf(options, symbol, decimals)
    );
  }
);
handlebarsInstance.registerHelper(
  'formatEuro',
  function (value: any, decimals?: any, options?: any) {
    const safeDecimals = isHandlebarsOptions(decimals) ? undefined : decimals;
    return extensionHelpers.formatEuro(
      unwrapSafeString(value),
      safeDecimals,
      inputFormatOf(options, decimals)
    );
  }
);
handlebarsInstance.registerHelper(
  'formatDollar',
  function (value: any, decimals?: any, options?: any) {
    const safeDecimals = isHandlebarsOptions(decimals) ? undefined : decimals;
    return extensionHelpers.formatDollar(
      unwrapSafeString(value),
      safeDecimals,
      inputFormatOf(options, decimals)
    );
  }
);
handlebarsInstance.registerHelper(
  'formatPound',
  function (value: any, decimals?: any, options?: any) {
    const safeDecimals = isHandlebarsOptions(decimals) ? undefined : decimals;
    return extensionHelpers.formatPound(
      unwrapSafeString(value),
      safeDecimals,
      inputFormatOf(options, decimals)
    );
  }
);
handlebarsInstance.registerHelper('numberToWords', function (value: any, options?: any) {
  return extensionHelpers.numberToWords(unwrapSafeString(value), inputFormatOf(options));
});
handlebarsInstance.registerHelper(
  'ordinal',
  function (this: any, value: any, locale?: any, options?: any) {
    const resolvedLocale = resolveLocaleArg(this, locale, options ?? locale);
    return extensionHelpers.ordinal(unwrapSafeString(value), resolvedLocale);
  }
);
handlebarsInstance.registerHelper('abs', function (value: any, options?: any) {
  const format = inputFormatOf(options);
  return calculate('abs', [value], number => extensionHelpers.abs(number), format);
});
for (const name of ['max', 'min'] as const) {
  handlebarsInstance.registerHelper(name, function (a: any, b: any, options?: any) {
    const format = inputFormatOf(options, b);
    const run = extensionHelpers[name];
    return calculate(name, [a, b], (x, y) => run(x, y), format);
  });
}
handlebarsInstance.registerHelper('round', function (value: any, decimals?: any, options?: any) {
  const safeDecimals = (stripHandlebarsOptions(decimals) ?? 0) as number;
  const format = inputFormatOf(options, decimals);
  return calculate(
    'round',
    [value],
    number => extensionHelpers.round(number, safeDecimals),
    format
  );
});

// ============================================================================
// EXTENSION HELPERS REGISTRATION - String
// ============================================================================

handlebarsInstance.registerHelper('capitalize', function (str: any) {
  return extensionHelpers.capitalize(textOperand(str) as string);
});
handlebarsInstance.registerHelper('capitalizeWords', function (str: any) {
  return extensionHelpers.capitalizeWords(textOperand(str) as string);
});
handlebarsInstance.registerHelper('upper', function (str: any) {
  return extensionHelpers.upper(textOperand(str) as string);
});
handlebarsInstance.registerHelper('uppercase', function (str: any) {
  return extensionHelpers.upper(textOperand(str) as string);
});
handlebarsInstance.registerHelper('lower', function (str: any) {
  return extensionHelpers.lower(textOperand(str) as string);
});
handlebarsInstance.registerHelper('lowercase', function (str: any) {
  return extensionHelpers.lower(textOperand(str) as string);
});
handlebarsInstance.registerHelper('titleCase', function (str: any) {
  return extensionHelpers.titleCase(textOperand(str) as string);
});
handlebarsInstance.registerHelper('kebabCase', function (str: any) {
  return extensionHelpers.kebabCase(textOperand(str) as string);
});
handlebarsInstance.registerHelper('snakeCase', function (str: any) {
  return extensionHelpers.snakeCase(textOperand(str) as string);
});
handlebarsInstance.registerHelper('camelCase', function (str: any) {
  return extensionHelpers.camelCase(textOperand(str) as string);
});
handlebarsInstance.registerHelper('pascalCase', function (str: any) {
  return extensionHelpers.pascalCase(textOperand(str) as string);
});
handlebarsInstance.registerHelper('truncate', function (str: any, length: any, suffix?: any) {
  const safeSuffix = isHandlebarsOptions(suffix) ? undefined : suffix;
  return extensionHelpers.truncate(textOperand(str), length, safeSuffix);
});
handlebarsInstance.registerHelper('clean', function (str: any) {
  return extensionHelpers.clean(textOperand(str) as string);
});
handlebarsInstance.registerHelper('trim', function (str: any) {
  return extensionHelpers.clean(textOperand(str) as string);
});
handlebarsInstance.registerHelper('pluralize', function (first: any, second: any, third?: any) {
  // {{pluralize count "word" "plural"}}; the spec form {{pluralize "word" count}}
  // is still read when the first argument is not a number and the second is.
  const isCount = (v: unknown) =>
    (typeof v === 'number' && Number.isFinite(v)) ||
    (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)));
  const a = unwrapSafeString(first);
  const b = unwrapSafeString(second);
  let count: unknown;
  let word: unknown;
  if (isCount(a)) {
    count = a;
    word = b;
  } else if (isCount(b)) {
    count = b;
    word = a;
  } else if (isBlank(a) || isBlank(b)) {
    return '';
  } else {
    throw new TemplateError(
      `pluralize needs a count and a word: {{pluralize 3 "item"}} (got ${JSON.stringify(a)}, ${JSON.stringify(b)}).`
    );
  }
  const safePlural = stripHandlebarsOptions(third);
  return extensionHelpers.pluralize(String(word), Number(count), safePlural as any);
});
handlebarsInstance.registerHelper('padStart', function (str: any, length: any, char?: any) {
  const safeChar = stripHandlebarsOptions(char) ?? ' ';
  return extensionHelpers.padStart(textOperand(str), length, safeChar);
});
handlebarsInstance.registerHelper('padEnd', function (str: any, length: any, char?: any) {
  const safeChar = stripHandlebarsOptions(char) ?? ' ';
  return extensionHelpers.padEnd(textOperand(str), length, safeChar);
});
handlebarsInstance.registerHelper(
  'contains',
  function (str: any, substring: any, caseSensitive?: any) {
    const safeCaseSensitive = stripHandlebarsOptions(caseSensitive) ?? false;
    return extensionHelpers.contains(textOperand(str), textOperand(substring), safeCaseSensitive);
  }
);
handlebarsInstance.registerHelper('replaceAll', function (str: any, search: any, replace?: any) {
  const safeReplace = stripHandlebarsOptions(replace) ?? '';
  return extensionHelpers.replaceAll(
    textOperand(str),
    textOperand(search),
    textOperand(safeReplace)
  );
});
handlebarsInstance.registerHelper('initials', function (name: any) {
  return extensionHelpers.initials(textOperand(name) as string);
});
handlebarsInstance.registerHelper('join', function (arr: any, separator?: any) {
  const safeSeparator = (isHandlebarsOptions(separator) ? ', ' : separator) ?? ', ';
  return extensionHelpers.join(arr, safeSeparator);
});
handlebarsInstance.registerHelper('length', function (value: any) {
  return extensionHelpers.length(unwrapSafeString(value));
});
handlebarsInstance.registerHelper('default', function (value: any, fallback?: any) {
  const safeFallback = stripHandlebarsOptions(fallback) ?? '';
  return extensionHelpers.defaultVal(unwrapSafeString(value), unwrapSafeString(safeFallback));
});

// ============================================================================
// MATHEMATICAL HELPERS
// ============================================================================

for (const name of ['multiply', 'divide', 'add', 'subtract', 'modulo', 'power'] as const) {
  handlebarsInstance.registerHelper(name, function (a: any, b: any, options?: any) {
    return calculate(name, [a, b], extensionHelpers[name], inputFormatOf(options, b));
  });
}

// ============================================================================
// STRING CONCATENATION HELPER
// ============================================================================

handlebarsInstance.registerHelper('concat', function (...args: any[]) {
  const values = args.slice(0, -1).map((v: any) => {
    const unwrapped = unwrapSafeString(v);
    return unwrapped === null || unwrapped === undefined ? '' : String(unwrapped);
  });
  return values.join('');
});

// ============================================================================
// EXPORTS
// ============================================================================

export { handlebarsInstance };

// Exported for testing - not part of public API
export { resolveLocaleArg as _resolveLocaleArg };
