/**
 * @fileoverview T72: every ordered list of a DOCX numbers on its own, from where the
 * HTML does. What is compared is the number that Word writes, not the XML.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { docxGenerator, generateDocx, processLegalMarkdown } from '../../src/index.js';
import { generateDocxBuffer } from '../../src/extensions/generators/docx-browser.js';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';
import { docxLines } from '../utils/docx-numbers.js';

let dir: string;
const at = (name: string) => path.join(dir, name);
beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t72-lists-')));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const CASES: [string, string, string[]][] = [
  [
    'two in a row, and one that starts at 7',
    '1. a\n2. b\n\nText\n\n1. c\n2. d\n\nText\n\n7. e\n8. f\n',
    ['1. a', '2. b', 'Text', '1. c', '2. d', 'Text', '7. e', '8. f'],
  ],
  ['one that starts at 0', '0. a\n1. b\n', ['0. a', '1. b']],
  [
    'the nested one starts again in every item',
    '1. a\n   1. b\n   2. c\n2. d\n   1. e\n3. f\n',
    ['1. a', '1. b', '2. c', '2. d', '1. e', '3. f'],
  ],
  [
    'the nested one starts where it says',
    '1. a\n\n   4. b\n   5. c\n\n2. d\n',
    ['1. a', '4. b', '5. c', '2. d'],
  ],
  [
    'five levels',
    '1. a\n   1. b\n      1. c\n         1. d\n            1. e\n            2. f\n2. g\n   1. h\n      1. i\n',
    ['1. a', '1. b', '1. c', '1. d', '1. e', '2. f', '2. g', '1. h', '1. i'],
  ],
  [
    'bullets in between and around',
    '1. a\n   - b\n     1. c\n     2. d\n   - e\n     1. f\n2. g\n\n- h\n  1. i\n- j\n  1. k\n',
    ['1. a', '◦ b', '1. c', '2. d', '◦ e', '1. f', '2. g', '• h', '1. i', '• j', '1. k'],
  ],
  [
    'quotes',
    '1. a\n\n> Said:\n>\n> 1. b\n> 2. c\n>\n> **End** now\n\n> 3. d\n\n1. e\n',
    ['1. a', 'Said:', '1. b', '2. c', 'End now', '3. d', '1. e'],
  ],
  [
    'a quote inside an item',
    '1. a\n\n   > 1. b\n   > 2. c\n\n2. d\n',
    ['1. a', '1. b', '2. c', '2. d'],
  ],
  [
    'an indented paragraph does not split it',
    '1. a\n\n   more\n\n2. b\n',
    ['1. a', 'more', '2. b'],
  ],
  ['a paragraph splits it', '1. a\n\nmore\n\n2. b\n', ['1. a', 'more', '2. b']],
  ['a comment splits it, as in HTML', '1. a\n\n<!-- x -->\n\n1. b\n', ['1. a', '1. b']],
  ['a comment inside an item does not', '1. a <!-- x -->\n2. b\n', ['1. a', '2. b']],
  ['blank lines and line breaks do not', '1. a  \n   x\n\n\n2. b\n', ['1. ax', '2. b']],
  [
    'a clause that is left out neither splits nor joins',
    '---\ny: false\n---\n\n1. a\n[2. x\n]{y}3. b\n',
    ['1. a', '2. b'],
  ],
  [
    'a clause between two lists',
    '---\ny: false\n---\n\n1. a\n\nText\n\n[Gone]{y}\n\n1. b\n',
    ['1. a', 'Text', '1. b'],
  ],
];

const normal = (lines: string[]) => lines.map(l => l.replace(/\s+/g, ' ')).filter(Boolean);

describe('Markdown', () => {
  it.each(CASES)('%s', async (_name, source, expected) => {
    const wanted = normal(expected);
    const { ast } = await processLegalMarkdown(source);
    expect(normal(await docxLines(await docxGenerator.generateDocx(ast, at('a.docx'))))).toEqual(
      wanted
    );
    fs.writeFileSync(at('b.md'), source);
    await runCli(['b.md', '--docx', '--html', '--highlight'], { dir });
    for (const name of ['b.docx', 'b.HIGHLIGHT.docx']) {
      expect(normal(await docxLines(fs.readFileSync(at(name))))).toEqual(wanted);
    }
    const blob = await generateDocxBuffer(fs.readFileSync(at('b.html'), 'utf8'), '');
    expect(normal(await docxLines(new Uint8Array(await blob.arrayBuffer())))).toEqual(wanted);
  });

  it('the same values as the HTML', async () => {
    const source = CASES.map(([, text]) => text.replace(/^---[^]*?\n---\n/, '')).join(
      '\n\nEnd.\n\n'
    );
    fs.writeFileSync(at('b.md'), source.replace(/\[[^\]]*\]\{y\}/g, ''));
    await runCli(['b.md', '--docx', '--html'], { dir });
    const { document } = new JSDOM(fs.readFileSync(at('b.html'), 'utf8')).window;
    const inHtml = [...document.querySelectorAll('ol > li')].map(
      li =>
        (li.parentElement as HTMLOListElement).start + [...li.parentElement!.children].indexOf(li)
    );
    const inDocx = (await docxLines(fs.readFileSync(at('b.docx')))).flatMap(line => {
      const marker = /^(\d+)\. /.exec(line)?.[1];
      return marker === undefined ? [] : [Number(marker)];
    });
    expect(inDocx).toEqual(inHtml);
  });
});

describe('HTML', () => {
  const lines = async (html: string, cssPath?: string) =>
    normal(
      await docxLines(await docxGenerator.generateDocxFromHtml(html, at('a.docx'), { cssPath }))
    );
  const li = (...texts: string[]) => texts.map(t => `<li>${t}</li>`).join('');

  it.each<[string, string, string[]]>([
    [
      'type',
      `<ol type="a">${li('x', 'y')}</ol><ol type="i" start="4">${li('z')}</ol>`,
      ['a. x', 'b. y', 'iv. z'],
    ],
    [
      'type A and I',
      `<ol type="A">${li('x')}</ol><ol type="I">${li('y', 'z')}</ol>`,
      ['A. x', 'I. y', 'II. z'],
    ],
    [
      'type of a nested one',
      `<ol><li>x<ol type="1">${li('y')}</ol></li><li>z<ol type="I">${li('w')}</ol></li></ol>`,
      ['1. x', '1. y', '2. z', 'I. w'],
    ],
    [
      'type of an item',
      '<ol><li>x</li><li type="a">y</li><li>z</li></ol>',
      ['1. x', 'b. y', '3. z'],
    ],
    [
      'CSS over type',
      `<ol type="a" style="list-style: lower-roman inside">${li('x', 'y')}</ol>`,
      ['i. x', 'ii. y'],
    ],
    ['value', '<ol><li>x</li><li value="5">y</li><li>z</li></ol>', ['1. x', '5. y', '6. z']],
    [
      'value and what is not a number',
      '<ol start="x"><li value="">x</li><li value="3b">y</li></ol>',
      ['1. x', '3. y'],
    ],
    ['reversed', `<ol reversed>${li('x', 'y', 'z')}</ol>`, ['3. x', '2. y', '1. z']],
    [
      'a hidden marker counts',
      '<ol><li>x</li><li style="list-style-type: none">y</li><li>z</li></ol>',
      ['1. x', 'y', '3. z'],
    ],
    [
      'letters below 1 are numbers',
      `<ol type="a" start="0">${li('x', 'y')}</ol>`,
      ['0. x', 'a. y'],
    ],
    [
      'in cells',
      `<table><tr><td><ol>${li('x', 'y')}</ol></td><td><ol start="3">${li('z')}</ol></td></tr></table><ol>${li('w')}</ol>`,
      ['1. x', '2. y', '3. z', '1. w'],
    ],
    [
      'in a section and a banner',
      `<section>a<b>b</b><ol>${li('x')}</ol></section><div class="algorithm"><ol>${li('y')}</ol></div>`,
      ['ab', '1. x', '1. y'],
    ],
    [
      'nested in a division of an item',
      `<ol><li>x<div><ol>${li('y')}</ol></div></li><li>z</li></ol>`,
      ['1. x', '1. y', '2. z'],
    ],
    ['beyond the last level', '<ol><li>x'.repeat(11) + `<li>y` + '</ol>'.repeat(11), []],
  ])('%s', async (name, html, expected) => {
    const got = await lines(html);
    if (expected.length) expect(got).toEqual(expected);
    else expect(got, name).toHaveLength(12);
  });

  it.each<[string, string, string[]]>([
    ['a', '<ol type="a" start="26">', ['z.', 'aa.', 'ab.']],
    ['A', '<ol type="A" start="52">', ['AZ.', 'BA.', 'BB.']],
    ['after zz', '<ol type="a" start="701">', ['zy.', 'zz.', 'aaa.']],
    ['i', '<ol type="i" start="3998">', ['mmmcmxcviii.', 'mmmcmxcix.', '4000.']],
    ['I', '<ol type="I" start="49">', ['XLIX.', 'L.', 'LI.']],
    ['reversed', '<ol type="a" reversed start="28">', ['ab.', 'aa.', 'z.']],
  ])('letters and Roman numbers: %s', async (_name, ol, expected) => {
    expect(await lines(`${ol}${li('x', 'x', 'x')}</ol>`)).toEqual(expected.map(m => `${m} x`));
  });

  it('a type of its own in its level only, also from the stylesheet', async () => {
    const nested = (type: string) =>
      `<ol${type}><li>x<ol><li>y<ol style="list-style-type: upper-roman">${li('z')}</ol></li></ol></li></ol>`;
    expect(await lines(nested(' type="a"'))).toEqual(['a. x', '1. y', 'I. z']);
    fs.writeFileSync(at('x.css'), 'ol { list-style-type: lower-alpha }');
    expect(await lines(nested(''), at('x.css'))).toEqual(['a. x', 'a. y', 'I. z']);
  });

  it('the type of the stylesheet, and over the attribute', async () => {
    fs.writeFileSync(at('x.css'), 'ol { list-style-type: upper-roman }');
    expect(
      await lines(`<ol start="2">${li('x')}</ol><ol type="a">${li('y')}</ol>`, at('x.css'))
    ).toEqual(['II. x', 'I. y']);
  });

  it('in the header and the footer too', async () => {
    const docx = await generateDocx('1. a\n', at('a.docx'), {
      headerTemplate: `<ol start="4">${li('x')}</ol>`,
      footerTemplate: `<ol>${li('y')}</ol>`,
    });
    expect(await docxLines(docx)).toEqual(['1. a']);
  });
});
