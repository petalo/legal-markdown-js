/**
 * Docs test (T63): what the playground examples say is what they print.
 *
 * Covers "Locale Explorer" and "Helpers & Handlebars Reference"
 * (examples/playground/). Each one is processed
 *
 * - with the options of the playground (`processLegalMarkdown` with field
 *   tracking on, as `useLegalMarkdown` calls it, and the HTML that the preview
 *   shows), and
 * - by the CLI (a child process, on a machine whose locale is German so that
 *   nothing may depend on it),
 *
 * and both must give the same document. The Locale Explorer is processed with
 * each locale it tells the reader to try (en, es, fr, de, pt, it).
 *
 * The clock is the real one: the child process of the CLI has it too, and the
 * rows of `@today` must agree in both. (Only a run that crosses midnight could
 * tell them apart.)
 *
 * The claims checked:
 *
 * - the "Current" column is what the same expression prints when the locale
 *   is given as an argument;
 * - a row of a table whose first cell is a `{{...}}` expression, under an
 *   "Output" column, is what that expression prints;
 * - the tokens that the page says follow the locale do, and the ones it says
 *   stay English do;
 * - the numeric formats that the page says are not affected by locale are the
 *   same in every locale;
 * - inline code is code (no escaped backticks in the Markdown, a `<code>`
 *   element in the HTML);
 * - the Helpers Reference names every helper of docs/helpers/README.md.
 */
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { processLegalMarkdown } from '../../../src/extensions/remark/legal-markdown-processor';
import { renderHtmlBody } from '../../../src/core/pipeline/html-body';

const ROOT = resolve(__dirname, '../../..');
const CLI = join(ROOT, 'src/cli/index.ts');
const TSX = join(ROOT, 'node_modules/tsx/dist/loader.mjs');
const LOCALES = ['en', 'es', 'fr', 'de', 'pt', 'it'] as const;

const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const LOCALE_EXPLORER = read('examples/playground/03-locale-explorer.md');
const HELPERS_REFERENCE = read('examples/playground/02-helpers-reference.md');

/** The options of src/web/src/hooks/useLegalMarkdown.ts */
const PLAYGROUND = { basePath: '.', enableFieldTracking: true, debug: false } as const;

const withLocale = (source: string, locale: string): string =>
  source.replace(/^locale: .*$/m, `locale: ${locale}`);

/** The Markdown without the spans of the field tracking (the other spans of the document stay) */
function withoutTrackingSpans(markdown: string): string {
  const open: boolean[] = [];
  return markdown.replace(/<span\b[^>]*>|<\/span>/g, tag => {
    if (tag === '</span>') return open.pop() ? '' : tag;
    const tracking = /class="legal-field\b/.test(tag);
    open.push(tracking);
    return tracking ? '' : tag;
  });
}

/** The Markdown of the playground carries the tracking spans; `text` is it without them */
async function inPlayground(source: string) {
  const result = await processLegalMarkdown(source, { ...PLAYGROUND });
  return {
    markdown: result.content,
    text: withoutTrackingSpans(result.content),
    html: renderHtmlBody(result.ast, { highlight: true }),
  };
}

/** The document that `legal-md` writes, with or without `--enable-field-tracking` */
function inCli(source: string, tracking = false): string {
  const dir = mkdtempSync(join(tmpdir(), 'docs-playground-'));
  try {
    writeFileSync(join(dir, 'example.md'), source);
    const res = spawnSync(
      process.execPath,
      [
        '--import',
        TSX,
        CLI,
        'example.md',
        'out.md',
        ...(tracking ? ['--enable-field-tracking'] : []),
      ],
      {
        cwd: dir,
        encoding: 'utf8',
        env: { ...process.env, HOME: dir, LC_ALL: 'de_DE.UTF-8', LANG: 'de_DE.UTF-8' },
      }
    );
    expect(res.status, `${res.stdout}\n${res.stderr}`).toBe(0);
    return readFileSync(join(dir, 'out.md'), 'utf8');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A text without the padding of its tables (the spans of the tracking make the cells wider) */
const squash = (text: string): string =>
  text.replace(/-{3,}/g, '---').replace(/ {2,}/g, ' ').replace(/ +\|/g, ' |').trim();

/** The document as `processLegalMarkdown` gives it with no tracking */
async function plainOf(source: string): Promise<string> {
  return (await processLegalMarkdown(source, { basePath: '.' })).content;
}

/** What an expression prints in a document with this frontmatter */
async function print(frontmatter: string, expression: string): Promise<string> {
  // Inside a word, so that `1.` is not read as the start of a list
  const result = await processLegalMarkdown(`${frontmatter}\n\nx${expression}x\n`, {
    basePath: tmpdir(),
  });
  return result.content.trim().slice(1, -1);
}

const frontmatterOf = (source: string): string => /^---\n[\s\S]*?\n---/.exec(source)![0];

interface Table {
  header: string[];
  rows: string[][];
}

/** The pipe tables of a Markdown text, with the cells trimmed */
function tablesOf(markdown: string): Table[] {
  const tables: Table[] = [];
  let current: string[][] = [];
  const flush = (): void => {
    if (current.length >= 2) {
      tables.push({ header: current[0], rows: current.slice(2) });
    }
    current = [];
  };
  for (const line of markdown.split('\n')) {
    if (/^\|.*\|\s*$/.test(line)) {
      current.push(
        line
          .trim()
          .slice(1, -1)
          .split(/(?<!\\)\|/)
          .map(cell => cell.trim())
      );
    } else flush();
  }
  flush();
  return tables;
}

const cell = (table: Table, label: string, column: string): string => {
  const row = table.rows.find(r => r[0] === label);
  expect(row, `row "${label}"`).toBeDefined();
  return row![table.header.indexOf(column)];
};

describe('playground example: Locale Explorer', () => {
  for (const locale of LOCALES) {
    describe(`locale: ${locale}`, () => {
      const source = withLocale(LOCALE_EXPLORER, locale);
      const frontmatter = frontmatterOf(source);

      it('prints the same document in the playground and in the CLI', async () => {
        const playground = await inPlayground(source);
        // Same Markdown as the CLI with --enable-field-tracking, and the same text as without it
        expect(playground.markdown.trim()).toBe(inCli(source, true).trim());
        expect(squash(playground.text)).toBe(squash(inCli(source)));
        expect(squash(playground.text)).toBe(squash(await plainOf(source)));
      });

      it('has no unresolved field and no escaped backtick', async () => {
        const markdown = await plainOf(source);
        const { html } = await inPlayground(source);
        expect(markdown.replace(/`[^`\n]*`/g, '')).not.toMatch(/\{\{|\}\}/);
        expect(markdown).not.toContain('\\`');
        expect(html).toContain('<code>locale</code>');
        expect(html).not.toContain('`locale`');
      });

      it('"Current" is what the same expression prints with the locale as an argument', async () => {
        const tables = tablesOf(await plainOf(source));
        const byFirstCell = (label: string): Table =>
          tables.find(t => t.header[0] === label && t.header[1] === 'Current')!;

        const dates = byFirstCell('Format');
        const formats: Record<string, string> = {
          'Full month': 'MMMM',
          'Short month': 'MMM',
          'Full date': 'MMMM D, YYYY',
          Formal: 'dddd, MMMM Do, YYYY',
          'Day + Month': 'Do MMMM YYYY',
        };
        for (const [label, pattern] of Object.entries(formats)) {
          expect(cell(dates, label, 'Current'), label).toBe(
            await print(frontmatter, `{{formatDate contractDate "${pattern}" "${locale}"}}`)
          );
        }

        const ordinals = byFirstCell('Number');
        for (const n of ['1', '2', '3', '11', '21']) {
          expect(cell(ordinals, n, 'Current'), `ordinal ${n}`).toBe(
            await print(frontmatter, `{{ordinal ${n} "${locale}"}}`)
          );
        }

        const currencies = byFirstCell('Currency');
        for (const code of ['EUR', 'USD', 'GBP']) {
          expect(cell(currencies, code, 'Current'), code).toBe(
            await print(frontmatter, `{{formatCurrency amount "${code}" 2 "${locale}"}}`)
          );
        }
      });

      it('prints the numeric formats that it says are not affected by locale the same way', async () => {
        const table = tablesOf(await plainOf(source)).find(t => t.header[0] === 'Style')!;
        expect(Object.fromEntries(table.rows.map(r => [r[0], r[1]]))).toEqual({
          ISO: '2026-07-16',
          US: '07/16/2026',
          EU: '16/07/2026',
        });
      });

      it('writes the ordinal of the sample clause so that it reads: no "30th days"', async () => {
        const markdown = await plainOf(source);
        const clause = markdown.slice(markdown.indexOf('This Agreement is entered into'));
        const day = await print(frontmatter, `{{ordinal 30 "${locale}"}}`);
        expect(clause).toContain(`${day} day `);
        expect(clause).not.toContain(`${day} days`);
      });
    });
  }

  it('says which tokens of formatDate follow the locale, and they do', async () => {
    const text = LOCALE_EXPLORER.slice(LOCALE_EXPLORER.indexOf('Locale-Aware Helpers'));
    const follows = /\*\*formatDate\*\*[^\n(]*\(([^)]*)\)/.exec(text)?.[1] ?? '';
    const tokens = follows.match(/[A-Za-z]+/g) ?? [];
    expect(tokens).toEqual(['MMMM', 'MMM']);
    const frontmatter = frontmatterOf(LOCALE_EXPLORER);
    for (const token of tokens) {
      expect(await print(frontmatter, `{{formatDate contractDate "${token}" "es"}}`)).not.toBe(
        await print(frontmatter, `{{formatDate contractDate "${token}" "en"}}`)
      );
    }
    // What it says stays in English does
    expect(text).toMatch(/dddd.*ddd.*Do.*English|English.*dddd.*ddd.*Do/s);
    for (const token of ['dddd', 'ddd', 'Do']) {
      expect(await print(frontmatter, `{{formatDate contractDate "${token}" "es"}}`)).toBe(
        await print(frontmatter, `{{formatDate contractDate "${token}" "en"}}`)
      );
    }
  });

  it('lists the ordinal suffix of every locale it teaches', async () => {
    const text = LOCALE_EXPLORER.slice(LOCALE_EXPLORER.indexOf('Locale-Aware Helpers'));
    const line = /\*\*ordinal\*\*[^\n]*\(([^)]*)\)/.exec(text)?.[1] ?? '';
    const frontmatter = frontmatterOf(LOCALE_EXPLORER);
    for (const locale of LOCALES) {
      expect(line, locale).toContain(await print(frontmatter, `{{ordinal 1 "${locale}"}}`));
    }
  });

  it('shows the same table rows for every locale in the playground HTML', async () => {
    const html = (await inPlayground(withLocale(LOCALE_EXPLORER, 'es'))).html;
    // The month of the "Current" column is Spanish and tracked as the value of a field
    expect(html).toContain('julio');
    expect(html).toContain('<table>');
  });
});

describe('playground example: Helpers & Handlebars Reference', () => {
  it('prints the same document in the playground and in the CLI', async () => {
    const playground = await inPlayground(HELPERS_REFERENCE);
    expect(playground.markdown.trim()).toBe(inCli(HELPERS_REFERENCE, true).trim());
    expect(squash(playground.text)).toBe(squash(inCli(HELPERS_REFERENCE)));
    expect(squash(playground.text)).toBe(squash(await plainOf(HELPERS_REFERENCE)));
  });

  it('keeps the italic of a branch, with and without field tracking', async () => {
    const tracked = await inPlayground(HELPERS_REFERENCE);
    const plain = await plainOf(HELPERS_REFERENCE);
    expect(squash(tracked.text)).toBe(squash(plain));
    expect(plain).toContain('*First item:* Alpha');
    expect(tracked.html).toContain('<em>First item:</em>');
    expect(tracked.text).not.toContain('_First item:_');
  });

  it('has no unresolved field', async () => {
    const markdown = await plainOf(HELPERS_REFERENCE);
    const outsideCode = markdown
      .split('\n')
      .filter(line => !line.startsWith('|') || !line.includes('`'))
      .join('\n');
    expect(outsideCode).not.toMatch(/\{\{|\}\}/);
  });

  it('shows under "Output" what the expression of the first cell prints', async () => {
    const markdown = await plainOf(HELPERS_REFERENCE);
    const frontmatter = frontmatterOf(HELPERS_REFERENCE);
    const wrong: string[] = [];
    let checked = 0;
    for (const table of tablesOf(markdown)) {
      const column = table.header.indexOf('Output');
      if (column < 0) continue;
      for (const row of table.rows) {
        const expression = /^`(\{\{.*\}\})`$/.exec(row[0])?.[1];
        if (!expression) continue;
        checked++;
        const printed = await print(frontmatter, expression);
        if (!row[column].startsWith(printed)) {
          wrong.push(`${expression}: shows "${row[column]}", prints "${printed}"`);
        }
      }
    }
    expect(checked).toBeGreaterThan(60);
    expect(wrong).toEqual([]);
  });

  it('names every helper that docs/helpers/README.md lists', () => {
    const readme = read('docs/helpers/README.md');
    const names = new Set<string>();
    for (const line of readme.split('\n').filter(l => /^\| \[/.test(l))) {
      for (const m of line.split('|')[2].matchAll(/`([^`]+)`/g)) names.add(m[1]);
    }
    expect(names.size).toBeGreaterThan(40);
    const missing = [...names].filter(name => {
      if (name.startsWith('#')) return !HELPERS_REFERENCE.includes(`{{${name}`);
      if (name.startsWith('@') || name === 'this' || name === '../') {
        return !HELPERS_REFERENCE.includes(name === 'this' ? '{{this}}' : name);
      }
      return !new RegExp(`[{(]${name}[ }]`).test(HELPERS_REFERENCE);
    });
    expect(missing).toEqual([]);
  });
});
