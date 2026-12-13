/**
 * T44: one way to print a value, in fields, helpers and loops. Checks of F51 (C78),
 * F58, F93 and F95, through the library and the CLI.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import yaml from 'js-yaml';
import { processLegalMarkdown } from '../../src/index';
import type { LegalMarkdownProcessorOptions } from '../../src/extensions/remark/legal-markdown-processor';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

const DATA = {
  price: 5,
  zero: 0,
  no: false,
  empty: '',
  nul: null,
  nan: NaN,
  name: 'Acme',
  word: 'abc',
  ambiguous: '1.500',
  redacted: '[REDACTED]',
  escaped: '\\[Acme\\]',
  obj: { a: 1 },
  objs: [{ a: 1 }],
  list: ['a', 0, false],
  holes: ['a', null],
  map: { k1: 'v1', k2: null },
};

// The count does not depend on the browser, which may not be installed
vi.mock('../../src/extensions/generators/pdf-connectors/resolver.js', async importOriginal => ({
  ...(await importOriginal<object>()),
  resolvePdfConnector: async () => ({
    name: 'stub',
    isAvailable: async () => true,
    generatePdf: async (_html: string, file: string) => fs.writeFileSync(file, '%PDF-1.4'),
  }),
}));

async function process(
  body: string,
  options: LegalMarkdownProcessorOptions = {},
  data: Record<string, unknown> = DATA
) {
  const front = `---\n${yaml.dump(data)}d: 2025-03-01\n---\n\n`;
  const result = await processLegalMarkdown(`${front}${body}\n`, options);
  return { ...result, text: result.content.trim() };
}

describe('F51 (C78): dates', () => {
  it('print as calendar dates in loops, in any time zone', async () => {
    const body =
      '{{#each ms}}Loop {{d}} {{this.d}} {{formatDate d "US"}} {{concat d "!"}};{{/each}}';
    const text = async (front: string) =>
      (await processLegalMarkdown(`---\n${front}\n---\n${body}`)).content.trim();

    expect(await text('ms: [{d: 2025-03-01}]')).toBe(
      'Loop 2025-03-01 2025-03-01 03/01/2025 2025-03-01!;'
    );
    expect(await text('ms: [{d: 2025-03-01}]\ndate-format: EU')).toBe(
      'Loop 01/03/2025 01/03/2025 03/01/2025 01/03/2025!;'
    );
  });

  it('a Date that is not one is a missing value', async () => {
    const { content, unresolvedFields } = await processLegalMarkdown(
      '{{when}} {{formatDate when "US"}}',
      { additionalMetadata: { when: new Date(NaN) } }
    );
    expect(content.trim()).toBe('{{when}} {{formatDate when "US"}}');
    expect(unresolvedFields).toEqual(['when', 'formatDate when "US"']);
  });

  it('a list of dates prints each one, and one Date from the caller prints its day', async () => {
    const { content } = await processLegalMarkdown('{{days}} {{join days}}', {
      additionalMetadata: { days: [new Date('2025-01-15'), new Date('2025-01-16')] },
    });
    expect(content.trim()).toBe('2025-01-15,2025-01-16 2025-01-15, 2025-01-16');
  });
});

describe('F58: a missing operand', () => {
  it.each([
    'multiply price quantity',
    'multiply price nul',
    'multiply price',
    'formatDate missing',
    'formatDate missing "US"',
    'addYears d missing',
    'addYears d',
    'addDays missing 3',
    'max price missing',
    'min missing 1',
    'add price',
    'abs missing',
    'round missing 2',
    'abs nan',
    'formatEuro (multiply price quantity)',
    'formatDate (addYears missing 1) "US"',
    'formatDate d missingFormat',
    'formatCurrency price "EUR" 2 inputFormat=missing',
    'upper missing',
    'truncate name',
    'concat name missing',
    'join missing',
    'join holes',
    'join objs',
    'concat name obj',
    'length missing',
    'contains missing "x"',
    'eq missing 1',
    'default missing other',
    'default missing',
    'lookup map "nope"',
    'parseToday "other"',
    'join undefined',
    'add @index 1',
  ])('leaves {{%s}} literal and unresolved', async expression => {
    const { text, unresolvedFields, warnings } = await process(`{{${expression}}}`);

    expect(text.replaceAll('\\', '')).toBe(`{{${expression}}}`);
    expect(unresolvedFields).toEqual([expression]);
    expect(warnings).toEqual([`Unresolved field: {{${expression}}}`]);
  });

  it('keeps the form of the tag, on one line', async () => {
    const { text, unresolvedFields } = await process(
      'A {{{upper missing}}} B {{~multiply\n  price\n  quantity~}} C'
    );
    expect(text).toBe('A {{{upper missing}}} B{{multiply price quantity}}C');
    expect(unresolvedFields).toEqual(['upper missing', 'multiply price quantity']);
  });

  it('is missing for the tracking, and its fields are empty in the report', async () => {
    const { text, fieldReport } = await process(
      '{{upper missing}} {{multiply price quantity}} {{default other "x"}}',
      { enableFieldTracking: true }
    );
    expect(text).toContain(
      '<span class="legal-field missing-value" data-field="missing">{{upper missing}}</span>'
    );
    expect(text).toContain(
      '<span class="legal-field missing-value" data-field="multiply">{{multiply price quantity}}</span>'
    );
    expect(fieldReport?.fields.get('quantity')?.status).toBe('empty');
    expect(fieldReport?.fields.get('missing')?.status).toBe('empty');
    expect(fieldReport?.fields.get('price')?.status).toBe('filled');
    expect(fieldReport?.fields.has('other')).toBe(false);
  });

  it('makes a condition false and never stops the document', async () => {
    const { text, unresolvedFields } = await process(
      [
        '{{#if (gt (multiply price quantity) 3)}}Y{{else}}N{{/if}}',
        '{{#if (formatDate missing "US")}}Y{{else}}N{{/if}}',
        '{{#unless (upper missing)}}U{{/unless}}',
        '{{#if (eq (length missing) 0)}}zero{{/if}}',
        '{{#if (contains missing "x")}}Y{{else}}N{{/if}}',
        '{{#if (and name (not (upper missing)))}}Y{{/if}}',
        '{{#each (lookup map "nope")}}E{{else}}none{{/each}}',
        '[clause]{(multiply price quantity)}',
        '{{#trackField missing}}{{name}}{{/trackField}}',
      ].join(' ')
    );
    expect(text).toBe('N N U zero N Y none  Acme');
    expect(unresolvedFields).toEqual([]);
  });

  it('can be skipped on purpose and replaced', async () => {
    const { text } = await process(
      '{{formatDate d null "es"}} {{formatInteger price undefined}} {{default missing "x"}} {{default name missing}} {{default empty "y"}} {{default zero}}'
    );
    expect(text).toBe('2025-03-01 5 x Acme y 0');
  });
});

describe('F58: a helper never prints NaN', () => {
  it.each([
    ['multiply word 2', 'multiply needs a number, got "abc"'],
    ['round word', 'round needs a number, got "abc"'],
    ['max no 2', 'max needs a number, got false'],
    ['add ambiguous 1', 'Ambiguous number "1.500"'],
    ['divide 1 0', 'divide of 1 and 0 is not a number'],
    ['power 10 1000', 'power of 10 and 1000 is not a number'],
  ])('{{%s}} is a template error', async (expression, message) => {
    await expect(process(`{{${expression}}}`)).rejects.toMatchObject({
      code: 'TEMPLATE_ERROR',
      message: expect.stringContaining(message),
    });
  });

  it('reads numbers held as text, in a declared format too', async () => {
    const { text } = await process(
      '{{add "1e3" 1}} {{multiply ambiguous 2 inputFormat="eu"}} {{max "1,234.5" 2}}'
    );
    expect(text).toBe('1001 3000 1234.5');
  });
});

describe('F95: absent, null and empty', () => {
  it('are literal and unresolved, or nothing and filled, everywhere', async () => {
    const { text, unresolvedFields, fieldReport } = await process(
      [
        '{{missing}} {{nul}} ({{empty}}) {{{missing}}} {{obj.a.b}}',
        '{{upper missing}} {{upper nul}} ({{upper empty}})',
        '{{#each rows}}<{{name}} {{this.name}} ({{upper name}})>{{/each}}',
      ].join('\n\n'),
      { enableFieldTracking: true },
      { ...DATA, rows: [{}, { name: null }, { name: '' }, { name: 'Ana' }] }
    );
    const plain = text.replace(/<\/?span[^>]*>/g, '').replaceAll('\\', '');

    expect(plain).toBe(
      [
        '{{missing}} {{nul}} () {{{missing}}} {{obj.a.b}}',
        '{{upper missing}} {{upper nul}} ()',
        '<{{name}} {{this.name}} ({{upper name}})>'.repeat(2) + '<  ()><Ana Ana (ANA)>',
      ].join('\n\n')
    );
    expect(unresolvedFields).toEqual(
      ['missing', 'nul', 'obj.a.b', 'upper missing', 'upper nul', 'name', 'this.name'].concat(
        'upper name'
      )
    );
    expect(fieldReport?.fields.get('empty')?.status).toBe('filled');
    expect(text).not.toContain('undefined');
  });

  it('a loop, a with and an else read only their own scope', async () => {
    const { text, unresolvedFields } = await process(
      [
        '{{#each rows}}{{name}} {{../name}} {{@root.name}} {{#if x}}{{else}}{{price}}{{/if}};{{/each}}',
        '{{#with obj}}{{a}} {{name}}{{/with}}',
        '{{#each rows as |row i|}}{{row.name}} {{i}}{{/each}}',
        '{{#each missing}}x{{else}}{{name}} {{other}}{{/each}}',
      ].join('\n\n'),
      {},
      { ...DATA, rows: [{}] }
    );
    expect(text).toBe(
      ['{{name}} Acme Acme {{price}};', '1 {{name}}', '{{row.name}} 0', 'Acme {{other}}'].join(
        '\n\n'
      )
    );
    expect(unresolvedFields).toEqual(['name', 'price', 'row.name', 'other']);
  });

  it('items and loop variables follow the same rule', async () => {
    const { text, unresolvedFields } = await process(
      '{{#each holes}}{{.}} {{this}};{{/each}} {{#each map}}{{@key}}={{this}};{{/each}} {{@key}} {{@index}}'
    );
    expect(text).toBe('a a;{{.}} {{this}}; k1=v1;k2={{this}}; {{@key}} {{@index}}');
    expect(unresolvedFields).toEqual(['.', 'this', '@key', '@index']);
  });

  it('an empty operand of a helper prints nothing', async () => {
    const { text, unresolvedFields } = await process(
      ['multiply empty 2', 'add 1 empty', 'round empty', 'max empty 1', 'formatDate empty']
        .concat(['addDays empty 1', 'addYears d empty', 'formatBasicDate empty'])
        .concat(['formatEuro empty', 'pluralize empty "item"', 'upper empty'])
        .map(expression => `({{${expression}}})`)
        .join('')
    );
    expect(text).toBe('()'.repeat(11));
    expect(unresolvedFields).toEqual([]);
  });

  it('false, 0 and numbers are values, in text helpers too', async () => {
    const { text } = await process(
      '{{zero}} {{no}} {{upper zero}} {{upper no}} {{capitalize price}} {{concat zero no}} {{padStart zero 3 "-"}} {{formatBasicDate d "DD/MM/YYYY"}}'
    );
    expect(text).toBe('0 false 0 FALSE 5 0false --0 01/03/2025');
  });

  it('a list prints its items; what has no text is unresolved', async () => {
    const { text, unresolvedFields } = await process(
      '{{list}} {{join list}} {{holes}} {{obj}} {{objs}} {{nan}}'
    );
    expect(text).toBe('a,0,false a, 0, false {{holes}} {{obj}} {{objs}} {{nan}}');
    expect(unresolvedFields).toEqual(['holes', 'obj', 'objs', 'nan']);
  });

  it('a list inside itself has no text', async () => {
    const loop: LegalMarkdownProcessorOptions['additionalMetadata'] = { loop: ['x'] };
    (loop.loop as unknown[]).push(loop.loop);
    const { content, unresolvedFields } = await processLegalMarkdown('{{loop}}\n', {
      additionalMetadata: loop,
    });
    expect(content.trim()).toBe('{{loop}}');
    expect(unresolvedFields).toEqual(['loop']);
  });

  it('holds in destinations, titles, tables and HTML, and code stays as written', async () => {
    const { text, unresolvedFields } = await process(
      [
        '[l](<{{multiply price quantity}}> "{{upper missing}}") ![{{missing}}]({{empty}})',
        '| a | b |\n| - | - |\n| {{missing}} | {{multiply price quantity}} |\n| {{empty}} | {{zero}} |',
        '`{{missing}}` `{{upper missing}}`',
        '<a href="{{missing}}" title="{{upper missing}}">x</a>',
      ].join('\n\n'),
      { enableFieldTracking: true }
    );
    const plain = text.replace(/<\/?span[^>]*>/g, '').replace(/ {2,}/g, ' ');

    expect(plain).toContain(
      '[l](<{{multiply price quantity}}> "{{upper missing}}") ![{{missing}}]()'
    );
    expect(plain).toContain('| {{missing}} | {{multiply price quantity}} |\n| | 0 |');
    expect(text).toContain('`{{missing}}` `{{upper missing}}`');
    expect(text).toContain('<a href="{{missing}}" title="{{upper missing}}">x</a>');
    expect(unresolvedFields).toEqual(['multiply price quantity', 'upper missing', 'missing']);
  });

  it('--no-mixins leaves fields as written and reports none', async () => {
    const { text, unresolvedFields } = await process('{{missing}} {{multiply price quantity}}', {
      noMixins: true,
    });
    expect(text).toBe('{{missing}} {{multiply price quantity}}');
    expect(unresolvedFields).toEqual([]);
  });
});

describe('F93: a value between brackets', () => {
  const body =
    '{{redacted}} {{{redacted}}} {{upper redacted}} {{escaped}} {{#each rows}}{{name}} {{.}} {{upper name}}{{/each}}';
  const data = { ...DATA, rows: [{ name: '[X]' }] };
  const items = { ...DATA, rows: ['[X]'] };

  it('is an ordinary value by default', async () => {
    const { text, unresolvedFields, fieldReport } = await process(
      body.replace(' {{.}}', ''),
      { enableFieldTracking: true },
      data
    );
    expect(text.replace(/<\/?span[^>]*>/g, '').replaceAll('\\', '')).toBe(
      '[REDACTED] [REDACTED] [REDACTED] [Acme] [X] [X]'
    );
    expect(text).not.toContain('missing-value');
    expect(unresolvedFields).toEqual([]);
    expect(fieldReport?.fields.get('redacted')?.status).toBe('filled');
  });

  it('is pending with the option, in fields, helpers and loops', async () => {
    const options = { bracketedAsPending: true, enableFieldTracking: true };
    const { text, unresolvedFields, fieldReport } = await process(
      body.replace(' {{.}}', ''),
      options,
      data
    );
    expect(text.replace(/<\/?span[^>]*>/g, '').replaceAll('\\', '')).toBe(
      '{{redacted}} {{{redacted}}} {{upper redacted}} [Acme] {{name}} {{upper name}}'
    );
    expect(unresolvedFields).toEqual(['redacted', 'upper redacted', 'name', 'upper name']);
    expect(fieldReport?.fields.get('redacted')?.status).toBe('empty');

    const loop = await process(
      '{{#each rows}}{{.}}{{/each}} {{rows}} {{join rows}}',
      options,
      items
    );
    expect(loop.unresolvedFields).toEqual(['.', 'rows', 'join rows']);
  });

  it('with the option, a literal of the template or a comparison is not a value', async () => {
    const { text, unresolvedFields } = await process(
      '{{concat "[x]" name}} {{default redacted "[y]"}} {{#if (eq redacted "[REDACTED]")}}same{{/if}}',
      { bracketedAsPending: true }
    );
    expect(text.replaceAll('\\', '')).toBe('[x]Acme [y] same');
    expect(unresolvedFields).toEqual([]);
  });
});

describe('the command line', () => {
  let dir: string;
  const write = (name: string, text: string) => fs.writeFileSync(path.join(dir, name), text);
  const run = (args: string[]) => runCli(args, { dir });

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-render-'));
    write(
      'doc.md',
      '---\nprice: 5\nempty: ""\nredacted: "[REDACTED]"\nrows: [{a: 1}]\n---\n\n' +
        '{{empty}} {{redacted}} {{multiply price quantity}} {{missing}} {{#each rows}}{{price}}{{/each}}\n'
    );
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const SUMMARY = '3 unresolved fields: multiply price quantity, missing, price';

  it.each([
    ['Markdown', ['doc.md', './out.md']],
    ['HTML', ['doc.md', './out.html', '--html']],
    ['PDF', ['doc.md', './out.pdf', '--pdf']],
    ['DOCX', ['doc.md', './out.docx', '--docx']],
  ])('counts the same in %s, with and without --strict', async (_name, args) => {
    const plain = await run(args);
    expect(plain.exitCode, plain.stderr).toBe(0);
    expect(plain.stderr.match(/^\[WARN\].*$/gm)).toEqual([`[WARN] ${SUMMARY}`]);

    const strict = await run([...args, '--strict']);
    expect(strict.exitCode).toBe(7);
    expect(strict.stderr).toContain(SUMMARY);
  });

  it.each([
    ['the flag', ['--bracketed-as-pending'], ''],
    ['the configuration', [], 'processing:\n  bracketedAsPending: true\n'],
  ])('%s makes bracketed values pending', async (_name, flags, config) => {
    if (config) write('.legalmdrc.yaml', config);
    const result = await run(['doc.md', './out.md', ...flags]);

    expect(result.stderr).toContain('4 unresolved fields: redacted, ');
    expect(fs.readFileSync(path.join(dir, 'out.md'), 'utf8')).toContain('{{redacted}}');
  });
});
