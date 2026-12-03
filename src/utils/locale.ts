/**
 * The language of amounts, dates and ordinals.
 *
 * It comes from the document or from the configuration, and is English
 * otherwise. Nothing here reads the language of the machine or of the browser:
 * every `Intl` call that formats a value takes a locale from {@link outputLocale}.
 *
 * @module utils/locale
 */

/** The language when neither the document nor the configuration has one. */
export const DEFAULT_LOCALE = 'en';

/**
 * The canonical form of a language tag (`ES-es` is `es-ES`), or `undefined` when
 * it is not one or there is no data for its language. `Intl` would replace the
 * latter with the language of the machine.
 */
export function recognizedLocale(tag: unknown): string | undefined {
  if (typeof tag !== 'string') return undefined;
  try {
    return Intl.DateTimeFormat.supportedLocalesOf(tag.trim())[0];
  } catch {
    return undefined; // Not a language tag
  }
}

/** The locale to print with: the one given, or English when it is not recognized. */
export function outputLocale(locale: string | undefined): string {
  return recognizedLocale(locale) ?? DEFAULT_LOCALE;
}

/** The `locale` of a document as written, or `undefined` when it has none. */
export function documentLocale(metadata: Record<string, unknown>): string | undefined {
  const { locale } = metadata;
  if (locale === undefined || locale === null) return undefined;
  return String(locale).trim() || undefined;
}

/** What to warn about the `locale` of a document, if anything. */
export function documentLocaleWarning(metadata: Record<string, unknown>): string | undefined {
  const locale = documentLocale(metadata);
  if (locale === undefined || recognizedLocale(locale)) return undefined;
  return `Unknown locale ${JSON.stringify(locale)}: amounts, dates and ordinals are in English. Use a language tag such as "es" or "en-GB"`;
}
