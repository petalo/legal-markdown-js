/**
 * @fileoverview T74: the cells of a table and the items of a list have in a DOCX what they
 * have in the HTML, read from each output on its own (see docx-model.ts).
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { docxGenerator, htmlGenerator, processLegalMarkdown } from '../../src/index.js';
import { generateDocxBuffer } from '../../src/extensions/generators/docx-browser.js';
import { docxModel, htmlModel } from '../utils/docx-model.js';
import { makePng } from '../utils/png.js';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;
const at = (name: string) => path.join(dir, name);
beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t74-content-')));
  fs.writeFileSync(at('pic.png'), makePng(4, 4));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const PNG = `data:image/png;base64,${makePng(4, 4).toString('base64')}`;

const CASES: Record<string, [string, string[]]> = {
  'a cell with format and a field': [
    '---\namt: 5\n---\n\n| H | I |\n|---|---|\n| Pago de **100 EUR** y {{amt}} al mes | *a* `b` ~~c~~ [d](https://x.y) z<br>w |\n',
    [
      'CELL 0 1x1',
      'p|Pago de |{b:100 EUR}| y 5 al mes',
      'CELL 1 1x1',
      'p|{i:a}| |{code:b}| |{s:c}| |{link=https://x.y:d}| z⏎w',
      'END',
    ],
  ],
  'a cell with bold code in a link, and unknown elements': [
    '| H |\n|---|\n| [**`x`** y](https://x.y) <foo>z</foo> <!-- no --> w |\n',
    ['CELL 0 1x1', 'p|{b,code,link=https://x.y:x}|{link=https://x.y: y}| z w', 'END'],
  ],
  'a cell with paragraphs, lists, quotes, code and images': [
    `<table><tr><td>a <b>b</b><p>c <i>d</i></p><ol><li>e<ul><li>f</li></ul></li></ol><blockquote><p>g</p><p>h</p></blockquote><pre><code>i\n  j\n</code></pre><h3>k</h3><img src="${PNG}"> l</td></tr></table>\n`,
    [
      'CELL 0 1x1',
      'p|a |{b:b}',
      'p|c |{i:d}',
      'p >480 0:1.|e',
      'p >960 1:◦|f',
      'quote >720|g',
      'quote >720|h',
      'pre|{code:i}|⏎|{code:  j}',
      'h3|k',
      'p|{img} l',
      'END',
    ],
  ],
  'a table in a cell': [
    '<table><tr><td>a<table><tr><td>b</td></tr></table></td><td>c</td></tr></table>\n',
    ['CELL 0 1x1', 'p|a', 'TABLE', 'ROW', 'CELL 0 1x1', 'p|b', 'END', 'CELL 1 1x1', 'p|c', 'END'],
  ],
  'the alignment of the columns': [
    '| a | b | c | d |\n|:--|:-:|--:|---|\n| 1 | 2 | 3 | 4 |\n',
    [
      'CELL 0 1x1 left',
      'p|1',
      'CELL 1 1x1 center',
      'p|2',
      'CELL 2 1x1 right',
      'p|3',
      'CELL 3 1x1',
      'p|4',
      'END',
    ],
  ],
  'colspan and rowspan': [
    '<table><tr><td colspan="2" rowspan="2">a</td><td>b</td></tr><tr><td rowspan="9">c</td></tr><tr><td>d</td><td>e</td></tr></table>\n',
    [
      'TABLE',
      'ROW',
      'CELL 0 2x2',
      'p|a',
      'CELL 2 1x1',
      'p|b',
      'ROW',
      'CELL 2 1x2',
      'p|c',
      'ROW',
      'CELL 0 1x1',
      'p|d',
      'CELL 1 1x1',
      'p|e',
      'END',
    ],
  ],
  'a rowspan to the end of its group, and a gap before one': [
    '<table><thead><tr><th rowspan="0">a</th><th>b</th></tr><tr><th>c</th></tr></thead><tbody><tr><td>d</td><td>e</td><td rowspan="2">f</td></tr><tr><td>g</td></tr></tbody></table>\n',
    [
      'TABLE',
      'ROW',
      'CELL 0 1x2',
      'p|a',
      'CELL 1 1x1',
      'p|b',
      'ROW',
      'CELL 1 1x1',
      'p|c',
      'ROW',
      'CELL 0 1x1',
      'p|d',
      'CELL 1 1x1',
      'p|e',
      'CELL 2 1x2',
      'p|f',
      'ROW',
      'CELL 0 1x1',
      'p|g',
      'END',
    ],
  ],
  'a row with no cells under one that comes down': [
    '<table><tr><td rowspan="2">a</td></tr><tr></tr><tr><td>b</td></tr></table>\n',
    ['TABLE', 'ROW', 'CELL 0 1x2', 'p|a', 'ROW', 'ROW', 'CELL 0 1x1', 'p|b', 'END'],
  ],
  'an item with paragraphs, a quote, code, a table and lists': [
    '1. a **b**\n\n   c *d*\n\n   > e\n   >\n   > f\n   >\n   > - g\n\n   ```\n   h\n     i\n   ```\n\n   | j |\n   |---|\n   | `k` |\n\n   - l\n\n     m\n\n     n\n2. o\n\n   p\n',
    [
      'p >480 0:1.|a |{b:b}',
      'p >480|c |{i:d}',
      'quote >1200|e',
      'quote >1200|f',
      'quote >1680 1:◦|g',
      'pre >480|{code:h}|⏎|{code:  i}',
      'TABLE >480',
      'ROW',
      'CELL 0 1x1',
      'p|j',
      'ROW',
      'CELL 0 1x1',
      'p|{code:k}',
      'END',
      'p >960 1:◦|l',
      'p >960|m',
      'p >960|n',
      'p >480 0:2.|o',
      'p >480|p',
    ],
  ],
  'text after a nested list': [
    '1. a\n   - b\n\n   c\n2. d\n',
    ['p >480 0:1.|a', 'p >960 1:◦|b', 'p >480|c', 'p >480 0:2.|d'],
  ],
  'an item that starts with a heading, code, a table or a list': [
    '1. ## a\n\n   b\n2. ```\n   c\n   ```\n3. - d\n\n<ol><li><table><tr><td>e</td></tr></table></li></ol>\n',
    [
      'h2 >480 0:1.|a',
      'p >480|b',
      'pre >480 0:2.|{code:c}',
      'p >480 0:3.',
      'p >960 1:◦|d',
      'p >480 0:1.',
      'TABLE >480',
      'ROW',
      'CELL 0 1x1',
      'p|e',
      'END',
    ],
  ],
  'an item with nothing, one with a section and one with an image': [
    `<ul><li></li><li><section><p>a</p><p>b <b>c</b></p></section><hr></li><li><p>d</p><p><img src="${PNG}"></p></li></ul>\n`,
    ['p >480 0:•', 'p >480 0:•|a', 'p >480|b |{b:c}', 'hr >480', 'p >480 0:•|d', 'p >480|{img}'],
  ],
  'a note with paragraphs, and where it is linked from': [
    'x[^1]\n\n[^1]: a\n\n    b **c**\n',
    ['p|x|{sup,link=#a@1:1}', 'p >480 0:1.|a', 'p >480|b |{b:c}'],
  ],
  'code with several lines': [
    '```\na\n  b\n\nc\n```\n',
    ['pre|{code:a}|⏎|{code:  b}|⏎⏎|{code:c}'],
  ],
  checkboxes: [
    '- [ ] a\n- [x] **b**\n\n<input type="checkbox" checked> c\n',
    ['p >480 0:•|☐ a', 'p >480 0:•|☒ |{b:b}', 'p|☒ c'],
  ],
  'a quote with paragraphs, code, a table and another quote': [
    '> a\n>\n> b **c**\n>\n> ```\n> d\n> ```\n>\n> | e |\n> |---|\n>\n> > f\n',
    [
      'quote >720|a',
      'quote >720|b |{b:c}',
      'pre >720|{code:d}',
      'TABLE >720',
      'ROW',
      'CELL 0 1x1',
      'quote|e',
      'END',
      'quote >1440|f',
    ],
  ],
  'loose text in a division, a definition and a detail': [
    '<div>\n  In <b>x</b>, on <i>y</i> day\n</div>\n<dl><dt>T</dt><dd>D <b>z</b> w</dd></dl>\n<details open><summary>S <b>u</b></summary>v <i>t</i></details>\n',
    ['p|In |{b:x}|, on |{i:y}| day', 'p|T', 'p|D |{b:z}| w', 'p|S |{b:u}', 'p|v |{i:t}'],
  ],
  'a section, an article and a banner': [
    '<section><h2>T</h2><p>a</p>b <b>c</b></section>\n<article><p>d</p></article>\n<div class="confidential"><p>e</p><p>f</p></div>\n',
    ['h2|T', 'p|a', 'p|b |{b:c}', 'p|d', 'p|e', 'p|f'],
  ],
  'spaces, as a browser shows them': [
    'a  \nb\n\n<p>\n  c <span>d </span> e\n  <br>\n  f </p>\n\n<h2> g </h2>\n\n> h\n\nsee `x ` y\n',
    ['p|a⏎b', 'p|c d e⏎f', 'h2|g', 'quote >720|h', 'p|see |{code:x }|y'],
  ],
  'spaces that do not break': ['a&nbsp;b&#8239;c\n', ['p|a b c']],
  'braces that are text': ['A \\{{ y }} and \\{{ }}\n', ['p|A {{ y }} and {{ }}']],
  'the format of other elements': [
    'H<sub>2</sub> <kbd>a</kbd> <samp>b</samp> <tt>c</tt> <cite>d</cite> <var>e</var> <dfn>f</dfn> <ins>g</ins>\n',
    ['p|H|{sub:2}| |{code:a}| |{code:b}| |{code:c}| |{i:d}| |{i:e}| |{i:f}| |{u:g}'],
  ],
  'a caption': [
    '<table><caption>A <b>b</b></caption><tr><td>c</td></tr></table>\n',
    ['p|A |{b:b}', 'TABLE', 'ROW', 'CELL 0 1x1', 'p|c', 'END'],
  ],
  'the header of signatures': [
    '<table class="signatures"><tr><th>A</th><th>B</th></tr><tr><td>c</td><td>d</td></tr></table>\n',
    [
      'TABLE',
      'ROW',
      'CELL 0 1x1',
      'p|A',
      'CELL 1 1x1',
      'p|B',
      'ROW',
      'CELL 0 1x1',
      'p|c',
      'CELL 1 1x1',
      'p|d',
      'END',
    ],
  ],
  'bullets of every level': [
    '- a\n  - b\n    - c\n      - d\n        1. e\n           - f\n',
    [
      'p >480 0:•|a',
      'p >960 1:◦|b',
      'p >1440 2:▪|c',
      'p >1920 3:▪|d',
      'p >2400 4:1.|e',
      'p >2880 5:▪|f',
    ],
  ],
  'bullets that are given': [
    '<ul type="square"><li>a<ul type="disc"><li>b</li><li style="list-style: circle inside">c</li></ul></li></ul>\n<ul style="list-style: none"><li>d</li><li style="list-style-type: square">e</li></ul>\n',
    ['p >480 0:▪|a', 'p >960 1:•|b', 'p >960 1:◦|c', 'p >480|d', 'p >480 0:▪|e'],
  ],
  'items inside other elements, and what is no item': [
    '<ol><li>a</li><div><li>b</li></div><span><li>c</li></span>text <b>d</b><ol><li>e</li></ol><li>f</li></ol>\n',
    [
      'p >480 0:1.|a',
      'p >480 0:2.|b',
      'p >480 0:3.|c',
      'p >480|text |{b:d}',
      'p >960 1:1.|e',
      'p >480 0:4.|f',
    ],
  ],
  'an inline element and a link around blocks': [
    '<b>a <p>b <i>c</i></p></b>\n<a href="https://x.y"><div>d <code>e</code></div></a>\n',
    ['p|{b:a}', 'p|{b:b }|{b,i:c}', 'p|{link=https://x.y:d }|{code,link=https://x.y:e}'],
  ],
  'what is hidden': [
    '<p hidden>a</p>\n<p style="display: none">b</p>\n<ol><li>c</li><li hidden>d</li><li>e</li></ol>\n<p>f <span hidden>g</span></p>\n<template>h</template>\n',
    ['p >480 0:1.|c', 'p >480 0:2.|e', 'p|f'],
  ],
};

describe.each(Object.entries(CASES))('%s', (_name, [source, expected]) => {
  const tail = (lines: string[]) => lines.slice(-expected.length);

  it('the library', async () => {
    const { ast } = await processLegalMarkdown(source, { enableFieldTracking: true });
    expect(tail(await docxModel(await docxGenerator.generateDocx(ast, at('a.docx'))))).toEqual(
      expected
    );
  });

  it('the command, its review variant and the browser, as the HTML', async () => {
    fs.writeFileSync(at('b.md'), source);
    await runCli(['b.md', '--docx', '--html', '--highlight'], { dir });
    const html = fs.readFileSync(at('b.html'), 'utf8');
    expect(tail(htmlModel(html))).toEqual(expected);
    expect(tail(await docxModel(fs.readFileSync(at('b.docx'))))).toEqual(expected);
    expect(await docxModel(fs.readFileSync(at('b.HIGHLIGHT.docx')))).toEqual(
      htmlModel(fs.readFileSync(at('b.HIGHLIGHT.html'), 'utf8'))
    );
    const blob = await generateDocxBuffer(html, '');
    expect(tail(await docxModel(new Uint8Array(await blob.arrayBuffer())))).toEqual(expected);
  });
});

it('the color and the alignment of an item and of a cell are of their text', async () => {
  const html =
    '<ul><li class="text-muted text-center">a <b>b</b><p>c</p></li></ul>' +
    '<table><tr><td class="text-muted" style="text-align: justify">d<p>e</p></td><td align="justify">f</td></tr></table>';
  await docxGenerator.generateDocxFromHtml(html, at('a.docx'));
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(fs.readFileSync(at('a.docx')));
  const xml = await zip.file('word/document.xml')!.async('string');
  expect(xml.match(/<w:jc w:val="center"\/>/g)).toHaveLength(2);
  expect(xml.match(/<w:jc w:val="both"\/>/g)).toHaveLength(3);
  expect(xml.match(/<w:color w:val="64748B"\/>/g)).toHaveLength(5);
});

describe('the stylesheet', () => {
  const HTML =
    '<p class="x">a</p><p id="y">b</p><p hidden class="z">c</p><p style="display:none">d</p><p class="m">e</p><p class="n">f</p><p class="x" style="display:block">g</p><p>h</p>';
  const CSS =
    '/* .w{} */ @charset "utf-8"; .x, p:not(.q)::before { display: none } #y { display: none !important } #y { display: block }' +
    ' .z { display: block } @media print { .m { display: none } } @media screen { .n { display: none } }';

  it.each([false, true])(
    'hides in the DOCX what it hides in the HTML (review: %s)',
    async review => {
      fs.writeFileSync(at('x.css'), CSS);
      const { ast } = await processLegalMarkdown(HTML.replace(/<p/g, '\n\n<p'), {});
      const docx = await docxGenerator.generateDocx(ast, at('a.docx'), {
        cssPath: at('x.css'),
        includeHighlighting: review,
      });
      const shown = ['p|c', 'p|e', 'p|g', 'p|h'];
      expect(await docxModel(docx)).toEqual(shown);
      const blob = await generateDocxBuffer(HTML, CSS, { includeHighlighting: review });
      expect(await docxModel(new Uint8Array(await blob.arrayBuffer()))).toEqual(shown);
    }
  );

  it('a style of the document hides too', async () => {
    const html = '<style>.s { display: none }</style><p class="s">a</p><p>b</p>';
    expect(await docxModel(await docxGenerator.generateDocxFromHtml(html, at('a.docx')))).toEqual([
      'p|b',
    ]);
  });

  it('that of the user is over the alignment of a column, and the default one is not', async () => {
    const source = '| a |\n|:-:|\n| b |\n';
    fs.writeFileSync(at('x.css'), 'td { text-align: right }');
    const { ast } = await processLegalMarkdown(source);
    const cells = async (cssPath?: string) =>
      (await docxModel(await docxGenerator.generateDocx(ast, at('a.docx'), { cssPath }))).filter(
        line => line.startsWith('CELL')
      );
    expect(await cells()).toEqual(['CELL 0 1x1 center', 'CELL 0 1x1 center']);
    expect(await cells(at('x.css'))).toEqual(['CELL 0 1x1 center', 'CELL 0 1x1 right']);
    const html = await htmlGenerator.generateHtml(ast);
    const { window } = new JSDOM(html);
    const td = window.document.querySelector('td')!;
    expect(window.getComputedStyle(td).textAlign).toBe('center');
  });
});

it('the colors of the review in the browser', async () => {
  const html = '<p><span class="legal-field imported-value">a</span> b</p>';
  const model = async (includeHighlighting?: boolean) => {
    const blob = await generateDocxBuffer(html, '', { includeHighlighting });
    return docxModel(new Uint8Array(await blob.arrayBuffer()));
  };
  expect(await model()).toEqual(['p|a b']);
  expect(await model(true)).toEqual(['p|{imported:a}| b']);
});

it('a page break before a quote, a list and a table is one', async () => {
  const html =
    '<blockquote class="page-break"><p>a</p></blockquote><blockquote style="break-before: page"><ul><li>b</li></ul></blockquote><section class="page-break"><table><tr><td>c</td></tr></table></section><p>d</p>';
  expect(await docxModel(await docxGenerator.generateDocxFromHtml(html, at('a.docx')))).toEqual([
    'PAGE',
    'quote >720|a',
    'PAGE',
    'quote >1200 0:•|b',
    'PAGE',
    'TABLE',
    'ROW',
    'CELL 0 1x1',
    'p|c',
    'END',
    'p|d',
  ]);
});
