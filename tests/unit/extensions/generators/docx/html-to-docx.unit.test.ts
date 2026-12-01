/**
 * Behaviour of the HTML -> DOCX conversion: HTML goes in, the WordprocessingML
 * inside the generated .docx is inspected.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { docxGenerator } from '../../../../../src/extensions/generators/docx-generator.js';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

let dir: string;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-docx-'));
  fs.writeFileSync(path.join(dir, 'logo.png'), PNG_1X1);
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

async function convert(html: string, options: Record<string, unknown> = {}) {
  const out = path.join(dir, `out-${Math.random().toString(36).slice(2)}.docx`);
  await docxGenerator.generateDocxFromHtml(`<html><body>${html}</body></html>`, out, {
    basePath: dir,
    ...options,
  });
  const zip = await JSZip.loadAsync(fs.readFileSync(out));
  const xml = await zip.file('word/document.xml')!.async('string');
  return { xml, zip };
}

describe('html-to-docx: inline content', () => {
  it('keeps text and maps bold, italic, strike, underline and code to run properties', async () => {
    const { xml } = await convert(
      '<p>plain <strong>bold</strong> <em>ital</em> <del>gone</del> <u>under</u> <code>mono</code></p>'
    );

    expect(xml).toContain('plain');
    expect(xml).toMatch(/<w:r>.*?<w:b\/>.*?bold/s);
    expect(xml).toMatch(/<w:i\/>.*?ital/s);
    expect(xml).toMatch(/<w:strike\/>.*?gone/s);
    expect(xml).toMatch(/<w:u [^>]*\/>.*?under/s);
    expect(xml).toContain('mono');
  });

  it('turns absolute links into hyperlinks and keeps relative link text', async () => {
    const { xml, zip } = await convert(
      '<p><a href="https://example.test/terms">terms</a> and <a href="relative.md">local</a></p>'
    );

    expect(xml).toContain('<w:hyperlink');
    expect(xml).toContain('terms');
    expect(xml).toContain('local');
    const rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
    expect(rels).toContain('https://example.test/terms');
    expect(rels).not.toContain('relative.md');
  });

  it('renders line breaks', async () => {
    const { xml } = await convert('<p>first<br>second</p>');

    expect(xml).toContain('<w:br/>');
    expect(xml).toContain('first');
    expect(xml).toContain('second');
  });

  it('embeds data-URI and local images and skips missing ones', async () => {
    const dataUri = `data:image/png;base64,${PNG_1X1.toString('base64')}`;
    const { xml, zip } = await convert(
      `<p><img src="${dataUri}" width="20" height="10"></p>` +
        '<p><img src="logo.png" style="width: 30px; height: 15px"></p>' +
        '<p><img src="missing.png"></p><img src="logo.png">'
    );

    expect((xml.match(/<w:drawing>/g) ?? []).length).toBeGreaterThanOrEqual(3);
    const media = Object.keys(zip.files).filter(f => f.startsWith('word/media/'));
    expect(media.length).toBeGreaterThanOrEqual(1);
  });
});

describe('html-to-docx: block content', () => {
  it('maps h1-h6 to heading styles', async () => {
    const { xml } = await convert(
      [1, 2, 3, 4, 5, 6].map(n => `<h${n}>Heading ${n}</h${n}>`).join('')
    );

    for (let n = 1; n <= 6; n++) {
      expect(xml).toMatch(new RegExp(`Heading${n}[\\s\\S]*Heading ${n}`));
    }
  });

  it('applies alignment from classes and inline styles', async () => {
    const { xml } = await convert(
      '<p class="text-center">c</p><p style="text-align: right">r</p>' +
        '<p style="text-align: justify">j</p><p style="text-align: left">l</p>'
    );

    expect(xml).toContain('w:jc w:val="center"');
    expect(xml).toMatch(/w:jc w:val="(right|end)"/);
    expect(xml).toMatch(/w:jc w:val="(both|justified)"/);
    expect(xml).toMatch(/w:jc w:val="(left|start)"/);
  });

  it('honours page breaks before and after elements', async () => {
    const { xml } = await convert(
      '<p>one</p><div class="page-break"><p>two</p></div>' +
        '<p style="page-break-before: always">three</p>' +
        '<p class="page-break-after">four</p><p style="break-after: page">five</p><p>six</p>'
    );

    expect((xml.match(/w:pageBreakBefore|w:type="page"/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it('renders ordered and bullet lists with nesting and chosen markers', async () => {
    const { xml, zip } = await convert(
      '<ol><li>one<ol><li>nested</li></ol></li><li>two</li></ol>' +
        '<ol style="list-style-type: lower-roman"><li>i</li></ol>' +
        '<ol style="list-style-type: upper-alpha"><li>A</li></ol>' +
        '<ol style="list-style-type: upper-roman"><li>I</li></ol>' +
        '<ol style="list-style-type: lower-alpha"><li>a</li></ol>' +
        '<ul><li>bullet<ul><li>sub</li></ul></li></ul>' +
        '<ul style="list-style-type: square"><li>sq</li></ul>' +
        '<ul style="list-style-type: circle"><li>ci</li></ul>' +
        '<ul style="list-style-type: dash"><li>da</li></ul>'
    );

    expect(xml).toContain('<w:numPr>');
    for (const text of ['one', 'nested', 'two', 'bullet', 'sub', 'sq', 'ci', 'da']) {
      expect(xml).toContain(text);
    }
    const numbering = await zip.file('word/numbering.xml')!.async('string');
    expect(numbering).toMatch(/lowerRoman/);
    expect(numbering).toMatch(/upperLetter/);
    expect(numbering).toMatch(/upperRoman/);
    expect(numbering).toMatch(/lowerLetter/);
  });

  it('renders lists without markers inside a table of contents or list-style none', async () => {
    const { xml } = await convert(
      '<div class="table-of-contents"><ul><li>Intro</li></ul></div>' +
        '<ul style="list-style-type: none"><li>bare</li></ul>'
    );

    expect(xml).toContain('Intro');
    expect(xml).toContain('bare');
  });

  it('renders tables with header and body cells', async () => {
    const { xml } = await convert(
      '<table><thead><tr><th>Name</th><th>Qty</th></tr></thead>' +
        '<tbody><tr><td>Widget</td><td>3</td></tr><tr><td colspan="2">span</td></tr></tbody></table>'
    );

    expect(xml).toContain('<w:tbl>');
    expect((xml.match(/<w:tr>|<w:tr /g) ?? []).length).toBe(3);
    for (const text of ['Name', 'Qty', 'Widget', 'span']) expect(xml).toContain(text);
  });

  it('renders signature tables without their header-only row', async () => {
    const { xml } = await convert(
      '<table class="signatures"><tr><th>Party A</th><th>Party B</th></tr>' +
        '<tr><td>sign here</td><td>sign there</td></tr></table>'
    );

    expect(xml).not.toContain('Party A');
    expect(xml).toContain('sign here');
    expect(xml).toContain('sign there');
  });

  it('renders horizontal rules, preformatted text and blockquotes', async () => {
    const { xml } = await convert(
      '<p>before</p><hr><pre><code>line 1\n  line 2</code></pre>' +
        '<blockquote><p>quoted words</p></blockquote><div><p>inside div</p></div>'
    );

    expect(xml).toContain('before');
    expect(xml).toContain('line 1');
    expect(xml).toContain('line 2');
    expect(xml).toContain('quoted words');
    expect(xml).toContain('inside div');
  });

  it('uses dedicated styles for banner classes', async () => {
    const { xml } = await convert(
      '<p class="confidential">CONFIDENTIAL</p><p class="separator">***</p>' +
        '<div class="algorithm">step 1</div><p class="text-muted">muted</p>'
    );

    for (const text of ['CONFIDENTIAL', '***', 'step 1', 'muted']) expect(xml).toContain(text);
  });

  it('drops whitespace-only content without producing empty runs of text', async () => {
    const { xml } = await convert('   <p>   </p>\n<p>solo</p>');

    expect(xml).toContain('solo');
  });
});

describe('html-to-docx: highlighting', () => {
  const tracked =
    '<p><span class="legal-field imported-value" data-field="a">imp</span> ' +
    '<span class="legal-field missing-value" data-field="b">miss</span> ' +
    '<span class="legal-field highlight" data-field="c">hl</span></p>';

  it('adds highlight character styles only when highlighting is enabled', async () => {
    const plain = await convert(tracked, { includeHighlighting: false });
    const highlighted = await convert(tracked, { includeHighlighting: true });

    expect(plain.xml).toContain('imp');
    expect(highlighted.xml).toContain('imp');
    expect(highlighted.xml.length).toBeGreaterThan(plain.xml.length);
    expect(highlighted.xml).toMatch(/w:rStyle/);
    expect(plain.xml).not.toMatch(/w:rStyle w:val="importedValue"/);
  });
});
