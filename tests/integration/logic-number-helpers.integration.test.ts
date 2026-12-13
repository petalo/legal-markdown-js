/**
 * T33 (F55, F56): logic and number helpers, tested through processLegalMarkdown
 * and the CLI.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { processLegalMarkdown } from '../../src/extensions/remark/legal-markdown-processor';
import { TemplateError } from '../../src/errors/index.js';
import { CLI_PATHS } from '../utils/cli-paths';

const render = async (body: string, data: Record<string, unknown> = {}) => {
  const front = Object.keys(data).length ? `---\n${JSON.stringify(data)}\n---\n\n` : '';
  const result = await processLegalMarkdown(front + body);
  return result.content.trim();
};

describe('F55: and / or take any number of operands', () => {
  const t = (helper: 'and' | 'or', a: boolean, b: boolean, c: boolean) =>
    render(`{{#if (${helper} a b c)}}yes{{else}}no{{/if}}`, { a, b, c });

  it('and with c=false is false', async () => {
    expect(await t('and', true, true, false)).toBe('no');
  });
  it('and with all true is true', async () => {
    expect(await t('and', true, true, true)).toBe('yes');
  });
  it('or with only c=true is true', async () => {
    expect(await t('or', false, false, true)).toBe('yes');
  });
  it('or with all false is false', async () => {
    expect(await t('or', false, false, false)).toBe('no');
  });
  it('accepts four operands and two operands', async () => {
    expect(
      await render('{{#if (and a b c d)}}yes{{else}}no{{/if}}', { a: 1, b: 1, c: 1, d: 0 })
    ).toBe('no');
    expect(
      await render('{{#if (or a b c d)}}yes{{else}}no{{/if}}', { a: 0, b: 0, c: 0, d: 1 })
    ).toBe('yes');
    expect(await render('{{#if (and a b)}}yes{{else}}no{{/if}}', { a: 1, b: 0 })).toBe('no');
  });
});

describe('F56: decimals argument', () => {
  it('formatCurrency honours decimals', async () => {
    expect(await render('{{formatCurrency 1234.5678 "USD" 0}}')).toBe('$1,235');
    expect(await render('{{formatCurrency 1234.5678 "USD" 3}}')).toBe('$1,234.568');
  });
  it('formatEuro / formatDollar / formatPound honour decimals', async () => {
    expect(await render('{{formatEuro 1234.5678 0}}')).toBe('1,235 €');
    expect(await render('{{formatDollar 1234.5678 3}}')).toBe('$1,234.568');
    expect(await render('{{formatPound 1234.5678 1}}')).toBe('£1,234.6');
  });
  it('formatPercent honours decimals', async () => {
    expect(await render('{{formatPercent 0.12345 1}}')).toBe('12.3%');
  });
  it('without a decimals argument formatCurrency keeps its two-digit convention', async () => {
    expect(await render('{{formatCurrency 1234.5 "USD"}}')).toBe('$1,234.50');
  });
  it('round without decimals argument rounds to a whole number only for round itself', async () => {
    expect(await render('{{round 12.5}}')).toBe('13');
    expect(await render('{{round 12.3456 2}}')).toBe('12.35');
  });
});

describe('F56: string amounts', () => {
  it('an unambiguous English string is read as such', async () => {
    expect(await render('{{formatCurrency "1,234.56" "USD"}}')).toBe('$1,234.56');
    expect(await render('{{formatCurrency "1,234,567" "USD" 0}}')).toBe('$1,234,567');
  });
  it('an unambiguous European string is read as such', async () => {
    expect(await render('{{formatCurrency "1.234,56" "USD"}}')).toBe('$1,234.56');
  });
  it('a declared European input format reads "1.500,00" as 1500', async () => {
    expect(await render('{{formatCurrency "1.500,00" "USD" 0 inputFormat="eu"}}')).toBe('$1,500');
  });
  it('a declared European input format reads "1.500" as 1500', async () => {
    expect(await render('{{formatInteger "1.500" inputFormat="eu"}}')).toBe('1,500');
  });
  it('a declared English input format reads "1,500" as 1500', async () => {
    expect(await render('{{formatInteger "1,500" inputFormat="en"}}')).toBe('1,500');
  });
  it('an ambiguous string without declared format is a template error', async () => {
    await expect(render('{{formatCurrency "1.500" "USD"}}')).rejects.toBeInstanceOf(TemplateError);
    await expect(render('{{formatInteger "1,500"}}')).rejects.toThrow(/ambiguous/i);
    await expect(render('{{round "1.500" 0}}')).rejects.toBeInstanceOf(TemplateError);
  });
  it('a string that is not a number is left as it is', async () => {
    expect(await render('{{formatCurrency "n/a" "USD"}}')).toBe('n/a');
  });
});

describe('numberToWords spacing (spec fixture 93)', () => {
  it('has no doubled spaces', async () => {
    expect(await render('{{numberToWords 125000.5}}')).toBe(
      'one hundred twenty five thousand and fifty cents'
    );
    expect(await render('{{numberToWords 1000000}}')).toBe('one million');
    expect(await render('{{numberToWords 2000300}}')).toBe('two million three hundred');
  });
});

describe('pluralize argument order', () => {
  it('count first', async () => {
    expect(await render('{{pluralize 1 "item"}}')).toBe('item');
    expect(await render('{{pluralize 5 "item"}}')).toBe('items');
    expect(await render('{{pluralize 5 "person" "people"}}')).toBe('people');
    expect(await render('{{pluralize 1 "person" "people"}}')).toBe('person');
    expect(await render('{{pluralize n "box"}}', { n: 2 })).toBe('boxes');
  });
  it('the word-first form of the spec keeps working', async () => {
    expect(await render('{{pluralize "item" 5}}')).toBe('items');
    expect(await render('{{pluralize "item" 1}}')).toBe('item');
  });
});

describe('F56: exit code 6 from the CLI', () => {
  let dir: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t33-'));
  });
  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const run = (name: string, content: string) => {
    const input = path.join(dir, name);
    fs.writeFileSync(input, content);
    return spawnSync(
      'node',
      [CLI_PATHS.main, input, path.join(dir, name + '.out.md'), '--to-markdown'],
      {
        encoding: 'utf8',
        cwd: dir,
      }
    );
  };
  it('an ambiguous amount exits 6 and names the value', () => {
    const r = run('ambiguous.md', '{{formatCurrency "1.500" "USD"}}\n');
    expect(r.status).toBe(6);
    expect(r.stderr).toMatch(/1\.500/);
  });
  it('a declared format exits 0', () => {
    const r = run('declared.md', '{{formatCurrency "1.500,00" "USD" 0 inputFormat="eu"}}\n');
    expect(r.status).toBe(0);
    expect(fs.readFileSync(path.join(dir, 'declared.md.out.md'), 'utf8')).toContain('$1,500');
  });
});
