/**
 * T46: the legal headers. Checks of F61 and F62, and the levels 7 to 9 of F42 (D21),
 * through the library and the CLI.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as cheerio from 'cheerio';
import yaml from 'js-yaml';
import JSZip from 'jszip';
import { generateDocx, generateHtml, processLegalMarkdown } from '../../src/index';
import { isLegalHeader, type LegalHeaderNode } from '../../src/plugins/remark/nodes';
import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import { parseMarkdown } from '../../src/core/pipeline/markdown-syntax';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-headers-'));
});

afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

type Options = NonNullable<Parameters<typeof processLegalMarkdown>[1]>;

const document = (data: Record<string, unknown>, body: string): string =>
  `---\n${yaml.dump(data)}---\n\n${body}\n`;

const markdown = async (content: string, options: Options = {}): Promise<string> =>
  (await processLegalMarkdown(content, { noIndent: true, ...options })).content.trim();

async function html(content: string, includeHighlighting = false): Promise<string> {
  const $ = cheerio.load(await generateHtml(content, { includeHighlighting }));
  return $('body').html()!.trim();
}

const HEADER = '[class*="legal-header-level-"]';

/** The text of the headers in every output. */
async function outputs(content: string): Promise<Record<string, string[]>> {
  const headersOf = (page: string): string[] => {
    const $ = cheerio.load(page);
    return [...$(HEADER)].map(header => $(header).text().trim());
  };
  const prefixes = async (enableFieldTracking: boolean): Promise<string[]> => {
    const { ast, content: text } = await processLegalMarkdown(content, { enableFieldTracking });
    const found: string[] = [];
    visit(ast, isLegalHeader, (node: LegalHeaderNode) => {
      found.push(node.data.legalHeader.prefix);
    });
    // What a Markdown reader sees
    const lines: string[] = [];
    visit(parseMarkdown(text), ['heading', 'paragraph'], node => {
      lines.push(toString(node));
    });
    for (const prefix of found) {
      expect(lines.some(line => line.startsWith(`${prefix} `)), prefix).toBe(true);
    }
    return found;
  };
  const docx = await JSZip.loadAsync(await generateDocx(content, path.join(dir, 'a.docx')));
  const xml = await docx.file('word/document.xml')!.async('string');
  const paragraphs = [...xml.matchAll(/<w:p>.*?<\/w:p>/g)].map(([paragraph]) =>
    [...paragraph.matchAll(/<w:t[^>]*>([^<]*)/g)].map(match => match[1]).join('')
  );
  const pages = [await generateHtml(content), await generateHtml(content, { includeHighlighting: true })];
  return {
    markdown: await prefixes(false),
    tracked: await prefixes(true),
    html: headersOf(pages[0]),
    highlighted: headersOf(pages[1]),
    docx: paragraphs,
  };
}

/** Every output numbers the headers the same way. */
async function expectPrefixes(content: string, expected: string[]): Promise<void> {
  const { markdown: plain, tracked, html: normal, highlighted, docx } = await outputs(content);
  expect(plain).toEqual(expected);
  expect(tracked).toEqual(expected);
  expect(highlighted).toEqual(normal);
  expect(normal.map((text, index) => text.startsWith(`${expected[index]} `))).toEqual(
    expected.map(() => true)
  );
  for (const text of normal) expect(docx.some(paragraph => paragraph.includes(text)), text).toBe(true);
}

describe('the numbering does not read the title (F61)', () => {
  it.each([
    'J. Smith',
    'Section 2 overview',
    'Section 2 Summary',
    'Article 5 GDPR compliance',
    'Chapter 3. Start',
    'A. Smith obligations',
    'Mix. Ingredients',
    '(1) One',
    '(a) Letter',
    '(iv) Roman',
    '1. One',
    '1.1 Two',
    '{{title}}',
    '[Section 9]{yes}',
    '**Section 2** overview',
    '[1. Link](https://example.com)',
    '`1.` code',
    '![1.](logo.png)',
    '|co|',
  ])('%s', async title => {
    const content = document(
      { title: 'Section 2 Summary', yes: true, 'level-one': 'Article %n.' },
      `l. Intro\n\nl. ${title}\n\nl. End`
    );
    const result = await processLegalMarkdown(content);
    expect(result.content.match(/^# Article \d\./gm)).toEqual([
      '# Article 1.',
      '# Article 2.',
      '# Article 3.',
    ]);
    const page = cheerio.load(await generateHtml(content));
    expect([...page('h1')].map(header => page(header).text().slice(0, 10))).toEqual([
      'Article 1.',
      'Article 2.',
      'Article 3.',
    ]);
  });
});

describe('every output has the same prefixes (F61)', () => {
  it('fields, loops, clauses and code in the titles', async () => {
    const content = document(
      { t: 'Section 2 Summary', items: ['One', '1. Two'], yes: true, no: false, e: '' },
      [
        'l. Intro',
        'l. {{t}}',
        'll. A {{t}} and {{missing}}{{e}}',
        '{{#each items}}\nll. {{this}}\n{{/each}}',
        '{{#if yes}}l. Branch{{/if}}',
        '[l. Whole clause]{yes}',
        'l. [Gone]{no}',
        'll. Kept[ part]{yes}[ gone]{no}',
        'l. `code` and **bold**',
      ].join('\n\n')
    );
    await expectPrefixes(content, ['1.', '2.', '1.', '2.', '3.', '3.', '4.', '1.', '5.']);
  });

  it('references in the titles', async () => {
    const content = 'l. Payment |pay|\n\nll. As |pay| says\n\nl. |pay|, again\n\nl. End\n';
    const { html: headers, tracked, markdown: plain } = await outputs(content);
    expect(plain).toEqual(['1.', '1.', '2.', '3.']);
    expect(tracked).toEqual(plain);
    expect(headers.map(text => text.split(' ')[0])).toEqual(plain);
  });

  it.each([
    ['%n', '1 2 3'],
    ['Article %n.', 'Article 1.|Article 2.|Article 3.'],
    ['%R.', 'I.|II.|III.'],
    ['(%r)', '(i)|(ii)|(iii)'],
    ['%A)', 'A)|B)|C)'],
    ['%a', 'a b c'],
    ['%c', 'a b c'],
    ['%o', '1 2 3'],
    ['%03n', '001 002 003'],
    ['%02l1', '01 02 03'],
    ['%099n', ['1', '2', '3'].map(number => number.padStart(20, '0')).join(' ')],
    ['%n - ', '1 -|2 -|3 -'],
    ['  %n', '1 2 3'],
    ['* %n & <b>', '* 1 & <b>|* 2 & <b>|* 3 & <b>'],
  ])('format %j', async (format, expected) => {
    const content = document({ 'level-one': format }, 'l. A\n\nl. B\n\nl. C');
    const { markdown: plain, html: normal, tracked } = await outputs(content);
    const prefixes = expected.split(expected.includes('|') ? '|' : ' ');
    expect(plain).toEqual(prefixes);
    expect(tracked).toEqual(prefixes);
    const spaced = normal.map(text => text.replace(/\s+/g, ' '));
    expect(spaced).toEqual(prefixes.map((prefix, index) => `${prefix} ${'ABC'[index]}`));
  });

  it('a line break in a format', async () => {
    const content = document({ 'level-one': 'Part\n%n' }, 'l. A');
    expect(await markdown(content)).toBe('# Part 1 A');
  });

  it('combined tokens (C82)', async () => {
    const content = document(
      { 'level-four': '(%n%a)', 'level-five': '(%n%a%r)', 'level-two': '%n.%s' },
      'l. a\nl. b\nll. c\nll. d\nlll. e\nlll. f\nllll. g\nllll. h\nlllll. i\nlllll. j'
    );
    await expectPrefixes(content, [
      '1.', '2.', '1.2', '2.2', '1.', '2.', '(2a)', '(2b)', '(2bi)', '(2bii)',
    ]);
  });

  it('letters after z', async () => {
    const body = Array.from({ length: 28 }, () => 'l. Title').join('\n');
    const out = await markdown(document({ 'level-one': '(%c)' }, body));
    expect(out.split('\n\n').slice(-3)).toEqual(['# (z) Title', '# (aa) Title', '# (ab) Title']);
  });

  it('skipped levels, and levels 7 to 9', async () => {
    await expectPrefixes(
      document(
        { 'level-three': '%l1.%l2.%l3', 'level-seven': 'Item %n)', 'level-nine': '%s-%n' },
        'l. A\n\nlll. B\n\nll. C\n\nlllllll. D\n\nlllllll. E\n\nlllllllll. F\n\nl. G\n\nlllllll. H'
      ),
      ['1.', '1.0.1', '1.', 'Item 1)', 'Item 2)', '0-1', '2.', 'Item 1)']
    );
  });

  it('no reset', async () => {
    const content = 'l. A\nll. B\nlllllll. C\nl. D\nll. E\nlllllll. F';
    const numbers = (out: string) => out.match(/\d(?=\\?\. )/g)!.join('');
    expect(numbers(await markdown(content))).toBe('111211');
    expect(numbers(await markdown(content, { noReset: true }))).toBe('111222');
  });

  it('Windows line endings, blocks, setext and # headings', async () => {
    const content = [
      '---', 'a: 1', '---', 'l. A', 'll. B', 'text', '',
      '- l. C', '', '> l. D', '> text', '', '# l. Not legal', '', 'Title', '=====', '',
      'l. E  ', 'll. F', '',
    ];
    await expectPrefixes(content.join('\r\n'), ['1.', '1.', '2.', '3.', '4.', '1.']);
    const page = await html(content.join('\r\n'));
    expect(page).toContain('<h1>l. Not legal</h1>');
    expect(page).toContain('<h1>Title</h1>');
  });

  it('one header per line', async () => {
    expect(await markdown('l. A ll. B')).toBe('# 1. A ll. B');
  });

  it('a hard break does not join two headers (C82)', async () => {
    expect(await markdown('l. Title  \nll. Sub\\\ntext')).toBe('# 1. Title\n\n## 1. Sub\n\ntext');
  });
});

describe('what shares a paragraph with a header keeps its nodes (F62)', () => {
  it('a link and an emphasis in the next line', async () => {
    const content = 'l. Title\nSee [the docs](https://example.com) and *this* and **bold** now.\n';
    expect(await markdown(content)).toBe(
      '# 1. Title\n\nSee [the docs](https://example.com) and *this* and **bold** now.'
    );
    for (const highlighted of [false, true]) {
      expect(await html(content, highlighted)).toContain(
        '<p>See <a href="https://example.com">the docs</a> and <em>this</em> and <strong>bold</strong> now.</p>'
      );
    }
  });

  it('everything inline, in the title and around it', async () => {
    const inline =
      '[a](https://e.com/a "T") ![i](i.png) `x_y` a\\_b ~~d~~ [r][id] <kbd>k</kbd> https://e.com/u_v **b *c***';
    const content = `before ${inline}\nl. title ${inline}\nafter ${inline}\n\n[id]: /z\n`;
    const out = (await markdown(content)).split('\n\n');
    expect(out[0]).toBe(`before ${inline}`);
    expect(out[1]).toBe(`# 1. title ${inline}`);
    expect(out[2]).toBe(`after ${inline}`);
    const $ = cheerio.load(await html(content));
    const parts = ['p', 'h1'].map(tag => $(tag).first().html()!.replace(/^(before|1\. title) /, ''));
    expect(parts[0]).toBe(parts[1]);
  });

  it('a field in the destination of a link of the title', async () => {
    const content = document({ url: 'https://e.com/a_b' }, 'l. See [the {{url}} site]({{url}}) now');
    expect(await markdown(content)).toBe(
      '# 1. See [the https://e.com/a_b site](https://e.com/a_b) now'
    );
    expect(await html(content)).toContain('<a href="https://e.com/a_b">the https://e.com/a_b site</a>');
  });

  it('a footnote, a signature line and a comment in a title', async () => {
    const line = '_'.repeat(12);
    const content = `l. Sign ${line} *x* <!-- c -->\n\nl. Note[^1]\n\n[^1]: Text.\n`;
    const page = await html(content);
    expect(page).toContain(`1. Sign <span class="signature-line">${line}</span> <em>x</em>`);
    expect(page).toContain('2. Note<sup>');
    expect(await markdown(content)).toContain('# 2. Note[^1]');
  });

  it('the text between two headers and a tag in several lines', async () => {
    const content = 'l. A <b\nclass="x">b</b>\none *two\nthree* four  \nfive\nll. B\nsix';
    expect(await markdown(content)).toBe(
      '# 1. A <b class="x">b</b>\n\none *two\nthree* four\\\nfive\n\n## 1. B\n\nsix'
    );
  });

  it('a header line in the middle of an emphasis or of a link', async () => {
    expect(await markdown('l. A *x\nll. B* y\n\npre *q **w\nll. T** r* z\nend')).toBe(
      '# 1. A *x*\n\n## 1. *B* y\n\npre *q **w***\n\n## 2. ***T** r* z\n\nend'
    );
    expect(await markdown('[a\nl. b](u) c')).toBe('[a](u)\n\n# 1. [b](u) c');
    expect(await markdown('a *b\nc\nl. d\ne* f')).toBe('a *b\nc*\n\n# 1. *d*\n\n*e* f');
  });

  it('what is not a header stays as it was', async () => {
    for (const text of ['a *b\nc* d', '**l. A** b', 'l.A', 'l A', 'a l. b', 'llllllllll. Ten']) {
      expect(await markdown(text)).toBe(text);
    }
    expect(await markdown('[x\ny](u) l. z\n*l. c*')).toBe('[x\ny](u) l. z\n*l. c*');
  });
});

describe('levels 7 to 9 (F42)', () => {
  const content = document(
    { 'level-seven': 'Item %n)', v: 'One\n\nTwo' },
    'lllllll. A **b** {{v}}\ntext\n\nllllllll. B\n\nlllllllll. C'
  );

  it('are numbered paragraphs in Markdown, with no # nor blanks', async () => {
    expect(await markdown(content, { noIndent: false })).toBe(
      'Item 1) A **b** One Two\n\ntext\n\n1\\. B\n\n1\\. C'
    );
  });

  it('are paragraphs with their class in HTML', async () => {
    expect((await html(content)).replace(/\n\s+/g, '\n')).toBe(
      [
        '<p class="legal-header-level-7">Item 1) A <strong>b</strong> One Two</p>',
        '<p>text</p>',
        '<p class="legal-header-level-8">1. B</p>',
        '<p class="legal-header-level-9">1. C</p>',
      ].join('\n')
    );
  });

  it('accept a reference key, and print its prefix where it is cited', async () => {
    const body = 'l. A\n\nlllllll. Deep |deep|\n\nlllllll. Other |other|\n\nSee |deep| and |other|.';
    const cited = document({ 'level-seven': 'Item %n)' }, body);
    const result = await processLegalMarkdown(cited);
    expect(result.content).toBe('# 1. A\n\nItem 1) Deep\n\nItem 2) Other\n\nSee Item 1) and Item 2).\n');
    expect(result.unresolvedFields).toEqual([]);
    expect(await html(cited)).toContain('<p>See Item 1) and Item 2).</p>');
  });
});

describe('the tree', () => {
  it('has the level and the prefix of each header', async () => {
    const { ast } = await processLegalMarkdown('---\nlevel-two: " (%a) "\n---\nl. A\nll. B\nlllllll. C');
    expect(ast.children.map(node => [node.type, (node as LegalHeaderNode).data])).toEqual([
      ['heading', {
        legalHeader: { level: 1, prefix: '1.', gap: ' ', indent: '' },
        hProperties: { className: ['legal-header-level-1'] },
      }],
      ['heading', {
        legalHeader: { level: 2, prefix: '(a)', gap: '  ', indent: '   ' },
        hProperties: { className: ['legal-header-level-2'] },
      }],
      ['paragraph', {
        legalHeader: { level: 7, prefix: '1.', gap: ' ' },
        hProperties: { className: ['legal-header-level-7'] },
      }],
    ]);
  });
});

describe('the CLI', () => {
  it('writes the same Markdown beside an HTML as alone', async () => {
    fs.writeFileSync(path.join(dir, 'a.md'), 'l. A\n\nll. B\n');
    const both = await runCli(['a.md', '--html', '--to-markdown'], { dir });
    expect(both.exitCode).toBe(0);
    expect(fs.readFileSync(path.join(dir, 'a.processed.md'), 'utf8')).toBe('# 1. A\n\n##   1. B\n');
    const flat = await runCli(['a.md', '--html', '--to-markdown', '--no-indent'], { dir });
    expect(flat.exitCode).toBe(0);
    expect(fs.readFileSync(path.join(dir, 'a.processed.md'), 'utf8')).toBe('# 1. A\n\n## 1. B\n');
    expect(fs.readFileSync(path.join(dir, 'a.html'), 'utf8')).toContain(
      '<h2 class="legal-header-level-2">1. B</h2>'
    );
  });
});
