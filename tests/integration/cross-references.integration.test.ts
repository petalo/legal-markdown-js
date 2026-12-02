/**
 * T47: a reference prints what the header it cites prints, and nothing else between
 * pipes is touched. Checks of F13 (C9, D16), F49 (C73, C76) and F92 (C81), through the
 * library and the CLI.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as cheerio from 'cheerio';
import JSZip from 'jszip';
import yaml from 'js-yaml';
import { generateHtml, processLegalMarkdown } from '../../src/index';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-crossrefs-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const document = (data: Record<string, unknown>, body: string): string =>
  `---\n${yaml.dump(data)}---\n\n${body}\n`;

const write = (name: string, text: string): void => fs.writeFileSync(path.join(dir, name), text);

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** The text of the body, by blocks. */
async function blocks(content: string, includeHighlighting = false): Promise<string[]> {
  const $ = cheerio.load(await generateHtml(content, { basePath: dir, includeHighlighting }));
  return $('h1,h2,h3,h4,h5,h6,p,li,td,pre')
    .toArray()
    .map(element => oneLine($(element).text()));
}

/** The document with and without tracking, and its HTML for review or not: all the same text. */
async function text(content: string): Promise<{ markdown: string; html: string[] }> {
  const plain = await processLegalMarkdown(content, { basePath: dir });
  const tracked = await processLegalMarkdown(content, { basePath: dir, enableFieldTracking: true });
  // A span is wider than its text in a table, and a number inside it is no list
  const shape = (markdown: string): string =>
    markdown
      .replace(/<\/?span[^>]*>/g, '')
      .replace(/ +|-{2,}/g, ' ')
      .replace(/ +/g, ' ')
      .replace(/\\\./g, '.');
  expect(shape(tracked.content)).toBe(shape(plain.content));
  expect(tracked.unresolvedFields).toEqual(plain.unresolvedFields);
  expect(tracked.content).not.toMatch(/<span[^>]*><\/span>|[-]/);
  expect(plain.content).not.toMatch(/[-]/);
  const html = await blocks(content);
  expect(await blocks(content, true)).toEqual(html);
  return { markdown: plain.content.trim(), html };
}

const unresolved = async (content: string): Promise<string[]> =>
  (await processLegalMarkdown(content, { basePath: dir })).unresolvedFields;

describe('a reference prints the prefix of its header (F13)', () => {
  it('C9: headers with no key count', async () => {
    const { markdown, html } = await text(
      'l. Intro\n\nl. Definitions\n\nl. |pay| Payment\n\nAs set out in |pay|.'
    );
    expect(markdown).toBe('# 1. Intro\n\n# 2. Definitions\n\n# 3. Payment\n\nAs set out in 3..');
    expect(html).toEqual(['1. Intro', '2. Definitions', '3. Payment', 'As set out in 3..']);
  });

  it('D16: the four headings', async () => {
    const body =
      'l. Intro\n\nl. |definitions| **Definitions**\n\nl. Other\n\nl. |grant| **Grant**\n\n' +
      'Refs: |definitions| and |grant|.';
    const { markdown } = await text(document({ 'level-one': 'Article %n.' }, body));
    expect(markdown).toContain('# Article 4. **Grant**');
    expect(markdown).toContain('Refs: Article 2. and Article 4..');
  });

  it.each([
    [{ 'level-1': '§ %n', 'level-2': '%l1.%n' }, ['§ 1', '1.1', '§ 2']],
    [{ level_one: '%02n)', 'level-two': '%A -' }, ['01)', 'A -', '02)']],
    [{ 'level-1': 'TÍTULO %R:', 'level-2': '【%n°】🔸' }, ['TÍTULO I:', '【1°】🔸', 'TÍTULO II:']],
    [{ 'level-1': 'A|B *%n*', 'level-2': '<%r> _%n_' }, ['A|B *1*', '<i> _1_', 'A|B *2*']],
  ])('with the formats %j', async (formats, [a, b, c]) => {
    const body = 'l. |a| A\n\nll. |b| B\n\nl. |c| C\n\nSee |a|, |b| and |c|.';
    const { html } = await text(document(formats, body));
    expect(html).toEqual([`${a} A`, `${b} B`, `${c} C`, `See ${a}, ${b} and ${c}.`]);
  });

  it('in every level', async () => {
    const levels = Array.from({ length: 9 }, (_, index) => index + 1);
    const { html } = await text(
      levels.map(level => `${'l'.repeat(level)}. |k${level}| T\n\nSee |k${level}|.`).join('\n\n')
    );
    expect(html).toEqual(levels.flatMap(() => ['1. T', 'See 1..']));
  });

  it('wherever it is: before, after, in a title, a list, a table, a link or emphasis', async () => {
    const { html } = await text(
      [
        'See |b|.',
        'l. |a| A, after |b|',
        'll. |b| As |a| says',
        'lll. |a|',
        '- in |a|\n- **in |b|**',
        '| x |\n| - |\n| \\|a\\| |',
        '[in |b|](https://e.com)',
        '|a||b|',
      ].join('\n\n')
    );
    expect(html.filter(line => line !== '')).toEqual([
      'See 1..',
      '1. A, after 1.',
      '1. As 1. says',
      '1. 1.',
      'in 1.',
      'in 1.',
      '1.',
      'in 1.',
      '1.1.',
    ]);
  });

  it('at the start of a paragraph it is not a list', async () => {
    const { markdown, html } = await text('l. |a| A\n\n|a| applies');
    expect(markdown).toBe('# 1. A\n\n1\\. applies');
    expect(html).toEqual(['1. A', '1. applies']);
  });

  it('a header with no number prints nothing, and it is said', async () => {
    const result = await processLegalMarkdown(
      document({ 'level-one': '' }, 'l. |a| A\n\nSee |a| |a|.')
    );
    expect(result.unresolvedFields).toEqual([]);
    expect(result.warnings).toEqual(['The reference |a| prints nothing: its header has no number']);
  });

  it('the metadata have the same prefix', async () => {
    const body = 'l. A\n\nl. |b| B {{x}} `c` |d|\n\nll. |d| D';
    const { metadata, stats } = await processLegalMarkdown(document({ x: '|b|' }, body));
    expect(stats.crossReferencesFound).toBe(2);
    expect(metadata._cross_references).toEqual([
      { key: 'b', sectionNumber: '2.', sectionText: '2. B |b| c 1.' },
      { key: 'd', sectionNumber: '1.', sectionText: '1. D' },
    ]);
  });

  it('in DOCX', async () => {
    write('a.md', 'l. Intro\n\nl. |pay| Payment\n\nPer |pay|, wire | cheque | cash.\n');
    expect((await runCli(['a.md', '--docx'], { dir })).exitCode).toBe(0);
    const zip = await JSZip.loadAsync(fs.readFileSync(path.join(dir, 'a.docx')));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml.replace(/<[^>]*>/g, '')).toContain('Per 2., wire | cheque | cash.');
  });
});

describe('where a key is defined', () => {
  it.each([
    ['l. |k| {{name}} x', '1. Ana x'],
    ['l. |k| [kept]{yes} [gone]{no}', '1. kept'],
    ['l. [|k| Clause]{yes}', '1. Clause'],
    ['l. {{#if yes}}|k| Branch{{/if}}', '1. Branch'],
    ['[l. |k| Whole]{yes}', '1. Whole'],
    ['{{#if yes}}\nl. |k| Block\n{{/if}}', '1. Block'],
    ['l. |k| [link](https://e.com) x', '1. link x'],
    ['l. |k| **bold** _it_', '1. bold it'],
    ['l. |k| `code |k|`', '1. code |k|'],
    ['l. |k| A\nl. B', '1. A'],
    ['l. |k|\tTabbed', '1. Tabbed'],
  ])('%j', async (header, title) => {
    const { html } = await text(
      document({ name: 'Ana', yes: true, no: false }, `${header}\n\nSee |k|.`)
    );
    expect(html[0]).toBe(title);
    expect(html.at(-1)).toBe('See 1..');
  });

  it.each([
    ['at the end', 'l. Title |k|', '1. Title |k|'],
    ['in the middle', 'l. Title |k| more', '1. Title |k| more'],
    ['in emphasis', 'l. **|k| Title**', '1. |k| Title'],
    ['with no blank', 'l. |k|Title', '1. |k|Title'],
    ['with no title', 'l. |k|', '1. |k|'],
    ['with the title removed', 'l. |k| {{#if no}}x{{/if}}', '1. |k|'],
    ['in a heading with no number', '# |k| Title', '|k| Title'],
    ['in code', 'l. `|k|` Title', '1. |k| Title'],
  ])('not %s: it is a reference with no definition', async (_where, header, title) => {
    const { html } = await text(document({ no: false }, `${header}\n\nSee |k|.`));
    expect(html).toEqual([title, 'See |k|.']);
    expect(await unresolved(document({ no: false }, `${header}\n\nSee |k|.`))).toEqual(['|k|']);
  });

  it('a removed clause takes its key', async () => {
    const content = document(
      { no: false },
      '[l. |k| Gone]{no}\n\nl. |j| [Gone]{no}\n\nSee |k| and |j|.'
    );
    expect((await text(content)).html).toEqual(['See |k| and |j|.']);
    expect(await unresolved(content)).toEqual(['|k|', '|j|']);
  });

  it('a value neither defines nor cites a key', async () => {
    const { html } = await text(
      document(
        { v: '|k|', d: '|z|', k: 'k' },
        'l. |k| A {{v}}\n\nl. {{d}} B\n\n{{v}} {{{v}}} |{{k}}|'
      )
    );
    expect(html).toEqual(['1. A |k|', '2. |z| B', '|k| |k| |k|']);
  });

  it('headers and references off leave the text as it is', async () => {
    const content = 'l. |k| A\n\nSee |k|.';
    const noReferences = await processLegalMarkdown(content, { noReferences: true });
    expect(noReferences.content).toBe('# 1. |k| A\n\nSee |k|.\n');
    expect(noReferences.unresolvedFields).toEqual([]);
    const noHeaders = await processLegalMarkdown(content, { noHeaders: true });
    expect(noHeaders.content).toBe('l. |k| A\n\nSee |k|.\n');
  });
});

describe('a key defined twice', () => {
  it('is fatal, with both places', async () => {
    fs.mkdirSync(path.join(dir, 'parts'));
    write('parts/b.md', '---\nx: 1\n---\n\nText.\n\nllllllll. |pay| Again\n');
    write(
      'a.md',
      document(
        { items: [1, 2, 3] },
        '{{#each items}}\n- {{this}}\n{{/each}}\n\nl. |pay| A\n\n@import parts/b.md'
      )
    );
    const result = await runCli(['a.md', '--stdout'], { dir });
    expect(result.exitCode).toBe(6);
    expect(result.stderr).toContain(
      'parts/b.md:7: the reference key "pay" is already defined at a.md:12'
    );
    expect(result.stdout).toBe('');
  });

  it.each([
    ['l. |k| A\n\nl. |k| B', 'document:7: the reference key "k" is already defined at document:5'],
    [
      'l. [|k| A]{yes}\n\n[l. |k| B]{yes}',
      'document:7: the reference key "k" is already defined at document:5',
    ],
    [
      '{{#each items}}\nl. |k| A\n{{/each}}',
      'document:6: the reference key "k" is already defined at document:6',
    ],
  ])('%j', async (body, message) => {
    const content = `---\nyes: true\nitems: [1, 2]\n---\n${body}`;
    for (const enableFieldTracking of [false, true]) {
      await expect(processLegalMarkdown(content, { enableFieldTracking })).rejects.toMatchObject({
        code: 'TEMPLATE_ERROR',
        message,
      });
    }
  });

  it('in branches of which only one is printed, it is not', async () => {
    const body = '{{#if yes}}\nl. |k| A\n{{else}}\nl. |k| B\n{{/if}}\n\n[l. |k| C]{no}\n\nSee |k|.';
    expect((await text(document({ yes: true, no: false }, body))).html).toEqual([
      '1. A',
      'See 1..',
    ]);
  });
});

describe('text between pipes that is not a key (F49, F92)', () => {
  const data = { cheque: 'REPLACED', party: 'ACME' };

  it('C76: the list of options', async () => {
    const { markdown, html } = await text(
      'l. |pay| Payment\n\nPer |pay|, choose one of: wire | cheque | cash.'
    );
    expect(html).toContain('Per 1., choose one of: wire | cheque | cash.');
    expect(markdown).toContain('Per 1., choose one of: wire | cheque | cash.');
  });

  it.each([
    'wire | cheque | cash',
    'one |a b| two',
    '| a | cheque |',
    'a || b || c',
    'x|y',
    '`|cheque|` and `|pay|`',
    'l. Fees | Costs | Taxes',
    '## Rates | Fees | Other',
    '| a | b |\n| - | - |\n| cheque | pay |',
    'wire | pay | cash',
  ])('C73, C81: %j does not change, nor warn', async body => {
    const content = document(data, `l. |pay| Payment\n\n${body}`);
    const plain = oneLine(body.replace(/^(l\.|##) /, '').replace(/`/g, ''));
    const { html, markdown } = await text(content);
    if (!body.includes('\n')) expect(html[1].replace(/^2\. /, '')).toBe(plain);
    else expect(html.slice(1)).toEqual(['cheque', 'pay']);
    expect(markdown).not.toMatch(/REPLACED|not extracted|⚠/);
    expect(await unresolved(content)).toEqual([]);
  });

  it('C73: a metadata key is not a reference: it stays, and counts as unresolved', async () => {
    const content = document(
      data,
      'l. |pay| Payment\n\nPer |pay|, |party| |cheque| and {{party}}.'
    );
    expect((await text(content)).html[1]).toBe('Per 1., |party| |cheque| and ACME.');
    expect(await unresolved(content)).toEqual(['|party|', '|cheque|']);
  });

  it('a reference next to prose with pipes is found', async () => {
    const { html } = await text('l. |pay| Payment\n\na | b |pay| c | d, x|y|pay|z');
    expect(html[1]).toBe('a | b 1. c | d, x|y1.z');
  });

  it('code, HTML and addresses keep their pipes', async () => {
    const result = await processLegalMarkdown(
      'l. |k| A\n\n`|k|` <b title="|k|">|k|</b> [a](<https://e.com/|k|>)\n\n```\n|k|\n```\n\n<div>|k|</div>\n'
    );
    expect(result.content).toContain('`|k|` <b title="|k|">1.</b>');
    expect(result.content).toContain('e.com/|k|');
    expect(result.content).toContain('```\n|k|\n```\n\n<div>|k|</div>');
    expect(result.unresolvedFields).toEqual([]);
  });

  it('C81: no output has a badge', async () => {
    write(
      'a.md',
      'l. Fees | Costs | Taxes\n\nl. Payment |pay| Terms\n\n## A |b| c\n\nSee |pay|.\n'
    );
    const result = await runCli(['a.md', '--html', '--highlight', '--to-markdown'], { dir });
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain('2 unresolved fields: |pay|, |b|');
    for (const name of fs.readdirSync(dir).filter(file => file !== 'a.md')) {
      expect(fs.readFileSync(path.join(dir, name), 'utf8')).not.toMatch(/not extracted|⚠/);
    }
    expect((await runCli(['a.md', '--stdout', '--strict'], { dir })).exitCode).toBe(7);
  });

  it('is reported as a field with no value when it looks like a reference', async () => {
    const { fieldReport } = await processLegalMarkdown('l. |a| A\n\n|a| |nope| | x |', {
      enableFieldTracking: true,
    });
    const names = [...fieldReport!.fields.keys()];
    expect(names).toEqual(['crossref.a', 'crossref.nope']);
    expect(fieldReport!.fields.get('crossref.a')).toMatchObject({ value: '1.', hasLogic: true });
  });
});

describe('the mark of a definition leaves no trace', () => {
  it.each([
    ['{{lower "l. |a|"}}', 'l. |a|'],
    ['x l. |{{v}}| y', 'x l. |V| y'],
    ['`l. |a| b`', '`l. |a| b`'],
    ['<div title="l. |a| b">x</div>', '<div title="l. |a| b">x</div>'],
    ['- l. |a b| c', '- # 1. |a b| c'],
  ])('%s', async (body, expected) => {
    for (const options of [{}, { noReferences: true }]) {
      const result = await processLegalMarkdown(document({ v: 'V' }, body), options);
      expect(result.content.trim()).toBe(expected);
      expect(result.unresolvedFields.filter(name => !/^\|[aV]\|$/.test(name))).toEqual([]);
    }
  });

  it('nor in an error', async () => {
    await expect(processLegalMarkdown('l. |a| A {{#if}} x')).rejects.toMatchObject({
      message: expect.not.stringMatching(/[-]/),
    });
  });
});
