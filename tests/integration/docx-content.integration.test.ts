/**
 * @fileoverview T74: the cells of a table and the items of a list have in a DOCX what they
 * have in the HTML, read from each output on its own (see docx-model.ts).
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { docxGenerator, processLegalMarkdown } from '../../src/index.js';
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
      'p 0:1.|e',
      'p 1:◦|f',
      'quote|g',
      'quote|h',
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
      'p 0:1.|a |{b:b}',
      'p item|c |{i:d}',
      'quote item|e',
      'quote item|f',
      'quote 1:◦|g',
      'pre item|{code:h}|⏎|{code:  i}',
      'TABLE item',
      'ROW',
      'CELL 0 1x1',
      'p|j',
      'ROW',
      'CELL 0 1x1',
      'p|{code:k}',
      'END',
      'p 1:◦|l',
      'p item|m',
      'p item|n',
      'p 0:2.|o',
      'p item|p',
    ],
  ],
  'text after a nested list': [
    '1. a\n   - b\n\n   c\n2. d\n',
    ['p 0:1.|a', 'p 1:◦|b', 'p item|c', 'p 0:2.|d'],
  ],
  'an item that starts with a heading, code, a table or a list': [
    '1. ## a\n\n   b\n2. ```\n   c\n   ```\n3. - d\n\n<ol><li><table><tr><td>e</td></tr></table></li></ol>\n',
    [
      'h2 0:1.|a',
      'p item|b',
      'pre 0:2.|{code:c}',
      'p 0:3.',
      'p 1:◦|d',
      'p 0:1.',
      'TABLE item',
      'ROW',
      'CELL 0 1x1',
      'p|e',
      'END',
    ],
  ],
  'an item with nothing, one with a section and one with an image': [
    `<ul><li></li><li><section><p>a</p><p>b <b>c</b></p></section><hr></li><li><p>d</p><p><img src="${PNG}"></p></li></ul>\n`,
    ['p 0:•', 'p 0:•|a', 'p item|b |{b:c}', 'hr item', 'p 0:•|d', 'p item|{img}'],
  ],
  'a note with paragraphs, and where it is linked from': [
    'x[^1]\n\n[^1]: a\n\n    b **c**\n',
    ['p|x|{sup,link=#a@1:1}', 'p 0:1.|a', 'p item|b |{b:c}'],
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
