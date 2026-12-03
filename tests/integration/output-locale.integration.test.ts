/**
 * The language of amounts, dates and ordinals: the one of the document, else
 * `processing.locale`, else English. Never the one of the machine.
 */
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { processLegalMarkdown } from '../../src/index';
import { CLI_PATHS } from '../utils/cli-paths';

const BODY =
  '{{formatCurrency 1234.56 "USD"}} | {{formatCurrency 1234.56}} | {{formatDollar 1234.56}} | ' +
  '{{formatEuro 1234.56}} | {{formatPound 1234.56}} | {{ordinal 3}} | ' +
  '{{formatDate "2025-10-05" "MMMM D, YYYY"}} | {{formatDate "2025-10-05" "MMM"}}';
const ENGLISH =
  '$1,234.56 | 1,234.56 € | $1,234.56 | 1,234.56 € | £1,234.56 | 3rd | October 5, 2025 | Oct';
const SPANISH =
  '1234,56 US$ | 1234,56 € | 1234,56 US$ | 1234,56 € | 1234,56 GBP | 3.º | octubre 5, 2025 | oct';

/** Document with a `locale`, as written in the frontmatter. */
const document = (locale?: string, body = BODY) =>
  (locale === undefined ? '' : `---\nlocale: ${locale}\n---\n\n`) + `${body}\n`;
const spaces = (text: string) => text.replace(/[  ]/g, ' ').trim();

async function render(locale?: string, body = BODY) {
  const result = await processLegalMarkdown(document(locale, body), {});
  return { text: spaces(result.content), warnings: result.warnings };
}

describe('output locale (library)', () => {
  it('is English in a document without a locale', async () => {
    expect(await render()).toEqual({ text: ENGLISH, warnings: [] });
  });

  it.each(['es', 'es-ES', 'ES', '"es "'])('is the one of the document: %s', async locale => {
    expect(await render(locale)).toEqual({ text: SPANISH, warnings: [] });
  });

  it.each(['xx', 'zz-ES', 'es_ES', 'not_a_locale', 'English', '5'])(
    'is English, with a warning, when that of the document is unknown: %s',
    async locale => {
      const { text, warnings } = await render(locale);
      expect(text).toBe(ENGLISH);
      expect(warnings).toEqual([
        `Unknown locale ${JSON.stringify(locale)}: amounts, dates and ordinals are in English. ` +
          'Use a language tag such as "es" or "en-GB"',
      ]);
    }
  );

  it('is English for an unknown locale given to a helper', async () => {
    const body =
      '{{formatCurrency 1234.56 "EUR" 2 "xx"}} | {{ordinal 3 "xx"}} | {{formatDate "2025-10-05" "MMMM" "es_ES"}}';
    expect((await render('es', body)).text).toBe('1,234.56 € | 3rd | October');
  });

  it('applies to the dates that print with date-format', async () => {
    const source = '---\nd: 2025-10-05\ndate-format: D MMMM YYYY\n';
    const plain = await processLegalMarkdown(`${source}---\n\n{{d}} {{addDays d 1}}\n`, {});
    const spanish = await processLegalMarkdown(
      `${source}locale: es\n---\n\n{{d}} {{addDays d 1}}\n`,
      {}
    );
    const unknown = await processLegalMarkdown(
      `${source}locale: xx\n---\n\n{{d}} {{addDays d 1}}\n`,
      {}
    );
    expect(plain.content.trim()).toBe('5 October 2025 6 October 2025');
    expect(spanish.content.trim()).toBe('5 octubre 2025 6 octubre 2025');
    expect(unknown.content.trim()).toBe('5 October 2025 6 October 2025');
  });

  it('applies to @today with a format', async () => {
    const months = (locale: string) =>
      new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date());
    expect((await render(undefined, '{{@today[MMMM]}}')).text).toBe(months('en'));
    expect((await render('es', '{{@today[MMMM]}}')).text).toBe(months('es'));
  });
});

describe('formatDollar, formatEuro and formatPound are formatCurrency with a currency', () => {
  const CURRENCY = { formatDollar: 'USD', formatEuro: 'EUR', formatPound: 'GBP' };

  for (const locale of [undefined, 'en', 'en-GB', 'es', 'fr', 'de', 'pt', 'it', 'ja', 'xx']) {
    it(`in the locale ${locale}`, async () => {
      const calls = Object.entries(CURRENCY).flatMap(([helper, currency]) =>
        ['', ' 0', ' 1', ' 3', ' 2 "de"', ' 2 "en"'].flatMap(args =>
          ['1234.565', '-26250.105', '1.005', '0', '"1.500,25"'].map(amount => [
            `{{${helper} ${amount}${args}}}`,
            `{{formatCurrency ${amount} "${currency}"${args || ' 2'}}}`,
          ])
        )
      );
      const column = (index: number) => render(locale, calls.map(call => call[index]).join('\n\n'));
      expect((await column(0)).text.split('\n\n')).toEqual((await column(1)).text.split('\n\n'));
    });
  }

  it('also with inputFormat', async () => {
    expect((await render('de', '{{formatEuro "1.500" inputFormat="eu"}}')).text).toBe('1.500,00 €');
  });
});

describe('output locale (command line)', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-locale-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function cli(machine: string, locale?: string, config?: string) {
    fs.writeFileSync(path.join(dir, 'doc.md'), document(locale));
    if (config) fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), config);
    const run = spawnSync(process.execPath, [CLI_PATHS.main, 'doc.md', '--stdout'], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, HOME: dir, LC_ALL: machine, LANG: machine, LANGUAGE: machine },
    });
    return { status: run.status, text: spaces(run.stdout), stderr: run.stderr };
  }

  const MACHINES = [
    ['es_ES.UTF-8', 'es-ES'],
    ['de_DE.UTF-8', 'de-DE'],
  ];

  it.each(MACHINES)('a machine in %s is noticed by Intl', (machine, tag) => {
    const run = spawnSync(
      process.execPath,
      ['-p', 'new Intl.NumberFormat().resolvedOptions().locale'],
      { encoding: 'utf8', env: { ...process.env, LC_ALL: machine } }
    );
    expect(run.stdout.trim()).toBe(tag);
  });

  it.each(MACHINES)('does not depend on a machine in %s', machine => {
    expect(cli(machine)).toEqual({ status: 0, text: ENGLISH, stderr: '' });
    expect(cli(machine, 'en').text).toBe(ENGLISH);
    expect(cli(machine, 'es').text).toBe(SPANISH);

    const unknown = cli(machine, 'xx');
    expect(unknown).toMatchObject({ status: 0, text: ENGLISH });
    expect(unknown.stderr.match(/\[WARN\] Unknown locale "xx"/g)).toHaveLength(1);
  });

  it('takes processing.locale, which the document wins over', () => {
    const config = 'processing:\n  locale: es-ES\n';
    expect(cli('de_DE.UTF-8', undefined, config).text).toBe(SPANISH);
    expect(cli('de_DE.UTF-8', 'en', config).text).toBe(ENGLISH);
    expect(cli('de_DE.UTF-8', 'xx', config).text).toBe(ENGLISH);
  });
});
