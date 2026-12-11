/**
 * @fileoverview T72: the headings of a DOCX are the built-in ones of Word, every
 * paragraph has one style and every style is based on one that exists.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { docxGenerator, generateDocx, processLegalMarkdown } from '../../src/index.js';
import { generateDocxBuffer } from '../../src/extensions/generators/docx-browser.js';
import { getDefaultCss } from '../../src/utils/package-resources.js';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;
const at = (name: string) => path.join(dir, name);

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t72-')));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const SOURCE = `---
title: Headings
name: Acme
---

l. One {{name}}

ll. Two {{missing}}

lll. Three

llll. Four

lllll. Five

llllll. Six

lllllll. Seven

llllllll. Eight

lllllllll. Nine

## Markdown heading

Body **bold** [link](https://example.com) \`code\` and a note[^1].

> A quote

- item
  - nested
1. first

| A | B |
| --- | --- |
| 1 | 2 |

\`\`\`text
code
\`\`\`

---

[^1]: The note.
`;

interface Parts {
  document: string;
  styles: string;
  header: string;
  footer: string;
}

async function partsOf(docx: string | Buffer | Uint8Array): Promise<Parts> {
  const zip = await JSZip.loadAsync(typeof docx === 'string' ? fs.readFileSync(docx) : docx);
  const read = async (name: string) => (await zip.file(`word/${name}.xml`)?.async('string')) ?? '';
  return {
    document: await read('document'),
    styles: await read('styles'),
    header: await read('header1'),
    footer: await read('footer1'),
  };
}

const paragraphs = (xml: string) =>
  [...xml.matchAll(/<w:p>.*?<\/w:p>|<w:p [^>]*>.*?<\/w:p>/gs)].map(([p]) => ({
    styles: [...p.matchAll(/<w:pStyle w:val="([^"]*)"/g)].map(m => m[1]),
    text: [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)</g)].map(m => m[1]).join(''),
  }));

/** The XML of the first paragraph whose text has `text`. */
const paragraphXml = (xml: string, text: string) =>
  [...xml.matchAll(/<w:p>.*?<\/w:p>|<w:p [^>]*>.*?<\/w:p>/gs)]
    .map(([p]) => p)
    .find(p =>
      [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)</g)]
        .map(m => m[1])
        .join('')
        .includes(text)
    ) ?? '';

const styleOf = (styles: string, id: string) =>
  [...styles.matchAll(/<w:style .*?<\/w:style>/gs)]
    .map(m => m[0])
    .filter(s => s.includes(`w:styleId="${id}"`));

/** What holds for any DOCX. `Normal` and `DefaultParagraphFont` are Word's own. */
function expectSound({ document, styles, header, footer }: Parts) {
  for (const part of [document, header, footer]) {
    for (const p of paragraphs(part)) expect(p.styles.length, p.text).toBeLessThan(2);
  }
  const ids = [...styles.matchAll(/w:styleId="([^"]*)"/g)].map(m => m[1]);
  expect(ids).toEqual([...new Set(ids)]);
  const known = new Set([...ids, 'Normal', 'DefaultParagraphFont']);
  const used = `${document}${header}${footer}${styles}`.matchAll(
    /<w:(?:pStyle|rStyle|tblStyle|basedOn|next|link) w:val="([^"]*)"/g
  );
  for (const [tag, id] of used) expect(known, tag).toContain(id);
  expect(`${styles}${document}`).not.toMatch(/Heading \d Legal|heading\dLegal/);
}

function expectHeadings(parts: Parts, texts: string[]) {
  expectSound(parts);
  texts.forEach((text, index) => {
    const found = paragraphs(parts.document).find(p => p.text.includes(text));
    expect(found?.styles, text).toEqual([`Heading${index + 1}`]);
    const [style, ...others] = styleOf(parts.styles, `Heading${index + 1}`);
    expect(others).toEqual([]);
    expect(style).toContain(`<w:outlineLvl w:val="${index}"/>`);
  });
}

const SIX = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'];

describe('headings', () => {
  it('are Heading1 to Heading6 in the CLI, plain and in review; 7 to 9 are paragraphs', async () => {
    fs.writeFileSync(at('a.md'), SOURCE);
    expect((await runCli(['a.md', '--docx', '--highlight'], { dir })).exitCode).toBe(0);
    for (const name of ['a.docx', 'a.HIGHLIGHT.docx']) {
      const parts = await partsOf(at(name));
      expectHeadings(parts, SIX);
      const all = paragraphs(parts.document);
      for (const text of ['Seven', 'Eight', 'Nine']) {
        expect(all.find(p => p.text.includes(text))?.styles, text).toEqual(['legalBody']);
      }
      expect(all.find(p => p.text === 'Markdown heading')?.styles).toEqual(['Heading2']);
      expect(all.find(p => p.text.trim() === 'A quote')?.styles).toEqual(['blockQuote']);
    }
  });

  it('in the library, from what processLegalMarkdown gives', async () => {
    const { ast } = await processLegalMarkdown(SOURCE);
    expectHeadings(await partsOf(await docxGenerator.generateDocx(ast, at('a.docx'))), SIX);
    expectHeadings(await partsOf(await generateDocx(SOURCE, at('b.docx'))), SIX);
  });

  const html = SIX.map((t, i) => `<h${i + 1}>${t}</h${i + 1}>`).join('');

  it('from HTML, in the templates too', async () => {
    const parts = await partsOf(
      await docxGenerator.generateDocxFromHtml(html, at('a.docx'), {
        headerTemplate: '<h1>Top</h1>',
        footerTemplate: '<h2 class="text-center">Bottom</h2>',
      })
    );
    expectHeadings(parts, SIX);
    expect(paragraphs(parts.header)[0].styles).toEqual(['Heading1']);
    expect(paragraphs(parts.footer)[0].styles).toEqual(['Heading2']);
  });

  it('in the browser', async () => {
    const blob = await generateDocxBuffer(html, getDefaultCss());
    expectHeadings(await partsOf(new Uint8Array(await blob.arrayBuffer())), SIX);
  });

  it('take the CSS of the user', async () => {
    fs.writeFileSync(
      at('x.css'),
      'h1 { color: #123456; font-size: 30pt; text-align: right; margin-top: 7pt }' +
        '.legal-header-level-2 { color: #654321; font-weight: 400 }'
    );
    fs.writeFileSync(at('a.md'), SOURCE);
    await runCli(['a.md', '--docx', '--css', 'x.css'], { dir });
    const parts = await partsOf(at('a.docx'));
    expectHeadings(parts, SIX);
    const [first] = styleOf(parts.styles, 'Heading1');
    expect(first).toContain('<w:color w:val="123456"/>');
    expect(first).toContain('<w:sz w:val="60"/>');
    expect(first).toContain('<w:jc w:val="right"/>');
    expect(first).toContain('w:before="140"');
    // The class of a legal header formats its paragraph, over the Heading2 of `h2`
    const [second] = styleOf(parts.styles, 'Heading2');
    expect(second).not.toContain('654321');
    expect(second).toMatch(/<w:b\/>/);
    const two = paragraphXml(parts.document, 'Two');
    expect(two).toContain('<w:pStyle w:val="Heading2"/>');
    expect(two).toContain('<w:color w:val="654321"/>');
    expect(two).toContain('<w:b w:val="false"/>');
  });

  it('with the default stylesheet, a clause reads as text and the page may break after it', async () => {
    fs.writeFileSync(at('a.md'), SOURCE);
    await runCli(['a.md', '--docx'], { dir });
    const parts = await partsOf(at('a.docx'));
    expectHeadings(parts, SIX);
    // The styles are those of the headings the author writes, kept with what follows
    for (const level of [1, 2, 3]) {
      const [style] = styleOf(parts.styles, `Heading${level}`);
      expect(style).toContain('<w:keepNext/>');
      expect(style).toContain('<w:b/>');
    }
    // Level 1 is bold, a little larger than the text, and kept with what follows
    const one = paragraphXml(parts.document, 'One');
    expect(one).toContain('<w:jc w:val="left"/>');
    expect(one).not.toContain('<w:keepNext w:val="false"/>');
    expect(one).not.toContain('<w:b w:val="false"/>');
    expect(one).toContain('<w:sz w:val="26"/>');
    // Levels 2 and below: the size, weight and color of the text, indented by level
    for (const [text, level, indent] of [
      ['Two', 2, undefined],
      ['Three', 3, 360],
      ['Six', 6, 1440],
    ] as const) {
      const clause = paragraphXml(parts.document, text);
      expect(clause, text).toContain('<w:keepNext w:val="false"/>');
      expect(clause, text).toContain('<w:b w:val="false"/>');
      // Its own size, or that of its style if they are the same
      const size = /<w:sz w:val="(\d+)"\/>/;
      const [style] = styleOf(parts.styles, `Heading${level}`);
      expect((size.exec(clause) ?? size.exec(style))?.[1], text).toBe('24');
      expect(clause, text).toContain('<w:jc w:val="both"/>');
      if (indent) expect(clause, text).toContain(`<w:ind w:left="${indent}"/>`);
      else expect(clause, text).not.toContain('<w:ind');
    }
    // The Markdown heading has its style and nothing over it
    const markdown = paragraphXml(parts.document, 'Markdown heading');
    expect(markdown).not.toContain('w:val="false"');
    expect(markdown).not.toContain('<w:sz');
  });
});

it('a quote is based on the body, and neither justified nor spaced as it is', async () => {
  const { styles } = await partsOf(await generateDocx('> q\n', at('a.docx')));
  for (const id of ['blockQuote', 'tocContainer']) {
    const [style] = styleOf(styles, id);
    expect(style).toContain('<w:basedOn w:val="legalBody"/>');
    expect(style).toContain('<w:jc w:val="left"/>');
  }
  expect(styleOf(styles, 'blockQuote')[0]).toContain('w:after="0"');
});
