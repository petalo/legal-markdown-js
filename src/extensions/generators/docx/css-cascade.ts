/**
 * The value that a stylesheet gives to a property of an element, for the few that decide
 * what a document shows and not how it looks. Word runs no CSS.
 *
 * Rules inside `@media` count for `screen` and `all`, which is how the HTML is read.
 */
import type * as cheerio from 'cheerio';
import type { Element } from 'domhandler';

interface Rule {
  selector: string;
  declarations: Map<string, { value: string; important: boolean }>;
  specificity: number;
}

/** Ids, then classes, attributes and pseudo-classes, then tags. */
function specificityOf(selector: string): number {
  const count = (pattern: RegExp) => selector.match(pattern)?.length ?? 0;
  const ids = count(/#[\w-]+/g);
  const classes = count(/\.[\w-]+|\[[^\]]*\]|:(?!not\b|is\b|where\b|:)[\w-]+/g);
  const bare = selector.replace(/\[[^\]]*\]|::?[\w-]+|[#.][\w-]+/g, ' ');
  return ids * 1e6 + classes * 1e3 + (bare.match(/[a-z][\w-]*/gi)?.length ?? 0);
}

function splitSelectors(list: string): string[] {
  return list
    .split(/,(?![^([]*[)\]])/)
    .map(selector => selector.trim())
    .filter(Boolean);
}

function parse(css: string): Rule[] {
  const rules: Rule[] = [];
  let at = 0;
  while (at < css.length) {
    const open = css.indexOf('{', at);
    if (open < 0) break;
    let depth = 1;
    let end = open + 1;
    for (; end < css.length && depth; end += 1) {
      if (css[end] === '{') depth += 1;
      if (css[end] === '}') depth -= 1;
    }
    const prelude = css
      .slice(at, open)
      .replace(/^[^]*;/, '')
      .trim();
    const body = css.slice(open + 1, end - 1);
    at = end;
    if (prelude.startsWith('@')) {
      if (/^@media\s+(only\s+)?(screen|all)\s*$/i.test(prelude)) rules.push(...parse(body));
      continue;
    }
    const declarations: Rule['declarations'] = new Map();
    for (const declaration of body.split(';')) {
      const [, property, value, important] =
        /^\s*([\w-]+)\s*:\s*([^]*?)\s*(!\s*important)?\s*$/i.exec(declaration) ?? [];
      if (property) {
        declarations.set(property.toLowerCase(), {
          value: value.toLowerCase(),
          important: important !== undefined,
        });
      }
    }
    for (const selector of splitSelectors(prelude)) {
      rules.push({ selector, declarations, specificity: specificityOf(selector) });
    }
  }
  return rules;
}

/** The value of a property that the stylesheet or the `style` of each element gives it. */
export function cascade(
  $: cheerio.CheerioAPI,
  css: string,
  property: string
): Map<Element, string> {
  const winners = new Map<Element, { value: string; weight: number }>();
  const take = (element: Element, value: string, weight: number) => {
    const current = winners.get(element);
    if (!current || weight >= current.weight) winners.set(element, { value, weight });
  };
  for (const { selector, declarations, specificity } of parse(css.replace(/\/\*[^]*?\*\//g, ''))) {
    const found = declarations.get(property);
    if (!found) continue;
    let elements: Element[];
    try {
      elements = $<Element, string>(selector).toArray();
    } catch {
      // A selector that only a browser can match, such as a pseudo-element
      continue;
    }
    for (const element of elements) {
      take(element, found.value, specificity + (found.important ? 1e12 : 0));
    }
  }
  const own = new RegExp(
    `(?:^|;)\\s*${property}\\s*:\\s*([^;!]+?)\\s*(!\\s*important)?\\s*(?:;|$)`,
    'i'
  );
  for (const element of $<Element, string>('[style]').toArray()) {
    const [, value, important] = own.exec(element.attribs.style) ?? [];
    if (value) take(element, value.toLowerCase(), important ? 1e13 : 1e11);
  }
  return new Map([...winners].map(([element, { value }]) => [element, value]));
}
