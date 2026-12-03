/**
 * @fileoverview T72: the links of a DOCX look as the stylesheet says, go somewhere, and
 * what does not go anywhere does not look like a link.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { docxGenerator, processLegalMarkdown } from '../../src/index.js';
import { generateDocxBuffer } from '../../src/extensions/generators/docx-browser.js';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;
const at = (name: string) => path.join(dir, name);
beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t72-links-')));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

async function read(docx: Buffer | Uint8Array) {
  const zip = await JSZip.loadAsync(docx);
  const part = async (name: string) => (await zip.file(`word/${name}`)?.async('string')) ?? '';
  const document = await part('document.xml');
  const rels = await part('_rels/document.xml.rels');
  const links = [...document.matchAll(/<w:hyperlink ([^>]*)>(.*?)<\/w:hyperlink>/gs)].map(m => ({
    to:
      /w:anchor="([^"]*)"/.exec(m[1])?.[1] ??
      new RegExp(`Id="${/r:id="([^"]*)"/.exec(m[1])?.[1]}"[^>]*Target="([^"]*)"`).exec(rels)?.[1],
    text: [...m[2].matchAll(/<w:t(?: [^>]*)?>([^<]*)</g)].map(t => t[1]).join(''),
    xml: m[2],
  }));
  const styles = await part('styles.xml');
  const style = /<w:style [^>]*w:styleId="Hyperlink".*?<\/w:style>/s.exec(styles)![0];
  /** The bookmarks and the text of the paragraph that holds each one */
  const bookmarks = Object.fromEntries(
    [...document.matchAll(/<w:p>.*?<\/w:p>/gs)].flatMap(([p]) =>
      [...p.matchAll(/<w:bookmarkStart [^>]*w:name="([^"]*)"/g)].map(b => [
        b[1],
        [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)</g)].map(t => t[1]).join(''),
      ])
    )
  );
  const ids = [...document.matchAll(/<w:bookmarkStart [^>]*w:id="([^"]*)"/g)].map(m => m[1]);
  expect(new Set(ids).size).toBe(ids.length);
  const marked = [...document.matchAll(/<w:r>(?:(?!<\/w:r>).)*w:val="Hyperlink".*?<\/w:r>/gs)]
    .length;
  return { document, links, style, bookmarks, marked };
}

const SOURCE = `[web](https://example.com) [http](http://a.com) <legal@acme.com> [mail](mailto:a@b.c)
[tel](tel:+34600) www.acme.com [rel](other.md) [gone](#gone) note[^1].

[^1]: The note.
`;

it('in the CLI, plain and in review, and in the library', async () => {
  fs.writeFileSync(at('a.md'), SOURCE);
  expect((await runCli(['a.md', '--docx', '--highlight'], { dir })).exitCode).toBe(0);
  const { ast } = await processLegalMarkdown(SOURCE);
  const all = [
    fs.readFileSync(at('a.docx')),
    fs.readFileSync(at('a.HIGHLIGHT.docx')),
    await docxGenerator.generateDocx(ast, at('b.docx')),
  ];
  for (const docx of all) {
    const { links, bookmarks, document, style, marked } = await read(docx);
    expect(links.slice(0, 6).map(l => [l.text, l.to])).toEqual([
      ['web', 'https://example.com'],
      ['http', 'http://a.com'],
      ['legal@acme.com', 'mailto:legal@acme.com'],
      ['mail', 'mailto:a@b.c'],
      ['tel', 'tel:+34600'],
      ['www.acme.com', 'http://www.acme.com'],
    ]);
    const note = links.find(l => l.text === '1')!;
    expect(bookmarks[note.to!]).toContain('The note.');
    expect(note.xml).toContain('<w:vertAlign w:val="superscript"/>');
    for (const link of links) expect(link.xml).toContain('<w:rStyle w:val="Hyperlink"/>');
    // Nothing else looks like a link
    expect(marked).toBe(links.length);
    for (const text of ['rel', 'gone']) expect(document).toContain(text);
    expect(links.map(l => l.text)).not.toContain('rel');
    // The default stylesheet
    expect(style).toContain('<w:color w:val="0891B2"/>');
    expect(style).not.toContain('<w:u ');
  }
});

describe('HTML', () => {
  const convert = async (html: string, css = '', options = {}) => {
    fs.writeFileSync(at('x.css'), css);
    return read(
      await docxGenerator.generateDocxFromHtml(html, at('a.docx'), {
        cssPath: at('x.css'),
        ...options,
      })
    );
  };

  it('neither a target that is not there, nor a script, a relative file or no target', async () => {
    const { links, marked, document } = await convert(
      '<p><a href="#x">a</a><a href="#">b</a><a href="javascript:x()">c</a><a href="d.md">d</a>' +
        '<a>e</a><a href="data:text/html,x">f</a></p>'
    );
    expect(links).toEqual([]);
    expect(marked).toBe(0);
    expect(document).not.toContain('javascript');
  });

  it('internal: headings, items, cells, names, encoded, containers and empty ones', async () => {
    const targets: [string, string][] = [
      ['h', '<h2 id="h">Heading</h2>'],
      ['p', '<p id="p">Paragraph</p>'],
      ['li', '<ul><li id="li">Item</li></ul>'],
      ['td', '<table><tr><td id="td">Cell</td></tr></table>'],
      ['t', '<table id="t"><tr><td>Table</td></tr></table>'],
      ['d', '<div id="d"><p>Division</p></div>'],
      ['b', '<div id="b">Bare <b>text</b></div>'],
      ['s', '<p>In <span id="s">a span</span></p>'],
      ['n', '<p><a name="n"></a>Name</p>'],
      ['e', '<div id="e"></div><p>Empty</p>'],
      ['ol', '<ol id="ol"><li>List</li></ol>'],
      ['q', '<blockquote id="q"><p>Quote</p></blockquote>'],
      ['ñ o', '<p id="ñ o">Encoded</p>'],
    ];
    const { links, bookmarks } = await convert(
      targets.map(([id]) => `<p><a href="#${encodeURIComponent(id)}">${id}</a></p>`).join('') +
        targets.map(([, html]) => html).join('')
    );
    const words =
      'Heading,Paragraph,Item,Cell,Table,Division,Bare text,In a span,Name,Empty,List,Quote,Encoded';
    expect(links.map(l => bookmarks[l.to!]?.trim())).toEqual(words.split(','));
  });

  it('in a cell, with the text around it', async () => {
    const { links, document } = await convert(
      '<table><tr><td> See <a href="https://e.com">here</a>, <b>now</b>. </td></tr></table>'
    );
    expect(links.map(l => l.text)).toEqual(['here']);
    expect(document.match(/<w:p>/g)).toHaveLength(1);
  });

  it('its own format stays', async () => {
    const { links } = await convert(
      '<p><a href="https://e.com"><b>b</b> <code>c</code> <span class="imported-value">v</span></a></p>',
      'a { color: #112233; text-decoration: underline }',
      { includeHighlighting: true }
    );
    const runs = links[0].xml.match(/<w:r>.*?<\/w:r>/gs)!;
    expect(runs[0]).toMatch(/Hyperlink.*<w:b\/>/s);
    expect(runs[2]).toMatch(/inlineCode.*<w:u [^>]*w:color="112233"/s);
    expect(runs[4]).toMatch(/importedValue.*<w:u /s);
  });

  it('the color of a link is its own in muted text', async () => {
    const { links } = await convert('<p class="text-muted">x <a href="https://e.com">y</a></p>');
    expect(links[0].xml).not.toContain('<w:color');
  });

  it.each([
    ['nothing', '', '0000EE', true],
    ['color', 'a { color: #123456 }', '123456', true],
    ['no underline', 'a { color: red; text-decoration: none }', 'FF0000', false],
    ['the line', 'a { text-decoration-line: none }', '0000EE', false],
    ['over a variable', ':root { --color-link: #111111 } a { color: #222222 }', '222222', true],
    ['a variable', ':root { --color-link: #111111 }', '111111', true],
    ['inherit', 'body { color: #333333 } a { color: inherit }', '333333', true],
    ['a:link', 'a:link { color: #444444; text-decoration: underline dotted }', '444444', true],
  ])('CSS of the user: %s', async (_name, css, color, underline) => {
    const { style } = await convert('<p>x</p>', css);
    expect(style).toContain(`<w:color w:val="${color}"/>`);
    expect(style.includes('<w:u ')).toBe(underline);
  });

  it('in templates, without repeating bookmarks', async () => {
    const part = '<p id="a"><a href="#a">x</a></p>';
    const buffer = await docxGenerator.generateDocxFromHtml(part, at('a.docx'), {
      headerTemplate: part,
      footerTemplate: part,
    });
    const zip = await JSZip.loadAsync(buffer);
    const names = [];
    for (const name of ['document', 'header1', 'footer1']) {
      const xml = await zip.file(`word/${name}.xml`)!.async('string');
      names.push(/<w:bookmarkStart [^>]*w:name="([^"]*)"/.exec(xml)![1]);
      expect(xml).toContain(`w:anchor="${names.at(-1)}"`);
    }
    expect(new Set(names).size).toBe(3);
  });

  it('in the browser', async () => {
    const blob = await generateDocxBuffer(
      '<h1 id="x">X</h1><p><a href="#x">a</a> <a href="https://e.com">b</a></p>',
      'a { color: #123456 }'
    );
    const { links, style } = await read(new Uint8Array(await blob.arrayBuffer()));
    expect(links.map(l => l.text)).toEqual(['a', 'b']);
    expect(style).toContain('123456');
  });
});
