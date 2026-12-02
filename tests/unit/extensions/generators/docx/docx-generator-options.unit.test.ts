/**
 * DOCX page setup, header/footer and CSS-driven styling, checked in the
 * generated package (document.xml, styles.xml and header/footer parts).
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { docxGenerator } from '../../../../../src/extensions/generators/docx-generator.js';

let dir: string;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-docx-opts-'));
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

async function generate(html: string, options: Record<string, unknown> = {}) {
  const out = path.join(dir, 'nested', `out-${Math.random().toString(36).slice(2)}.docx`);
  const buffer = await docxGenerator.generateDocxFromHtml(
    `<html><body>${html}</body></html>`,
    out,
    options
  );
  expect(fs.existsSync(out)).toBe(true);
  const zip = await JSZip.loadAsync(buffer);
  const part = async (name: string) => (await zip.file(name)?.async('string')) ?? '';
  const names = Object.keys(zip.files);
  return { zip, names, part };
}

function pageSize(xml: string) {
  const match = xml.match(/<w:pgSz[^>]*>/)?.[0] ?? '';
  return {
    w: Number(match.match(/w:w="(\d+)"/)?.[1]),
    h: Number(match.match(/w:h="(\d+)"/)?.[1]),
    landscape: /w:orient="landscape"/.test(match),
  };
}

function margins(xml: string) {
  const tag = xml.match(/<w:pgMar[^>]*>/)?.[0] ?? '';
  const get = (name: string) => Number(tag.match(new RegExp(`w:${name}="(\\d+)"`))?.[1]);
  return { top: get('top'), right: get('right'), bottom: get('bottom'), left: get('left') };
}

describe('page setup', () => {
  it('defaults to A4 portrait with one-inch margins', async () => {
    const { part } = await generate('<p>x</p>');
    const xml = await part('word/document.xml');

    const size = pageSize(xml);
    expect(size.landscape).toBe(false);
    expect(size.w).toBeLessThan(size.h);
    expect(margins(xml)).toEqual({ top: 1440, right: 1440, bottom: 1440, left: 1440 });
  });

  it('uses different page sizes for A4, Letter and Legal', async () => {
    const sizes: Record<string, { w: number; h: number }> = {};
    for (const format of ['A4', 'Letter', 'Legal']) {
      const { part } = await generate('<p>x</p>', { format });
      const { w, h } = pageSize(await part('word/document.xml'));
      sizes[format] = { w, h };
    }

    expect(sizes.Letter.w).toBe(12240);
    expect(sizes.Letter.h).toBe(15840);
    expect(sizes.Legal.h).toBeGreaterThan(sizes.Letter.h);
    expect(sizes.A4.w).not.toBe(sizes.Letter.w);
  });

  it('marks landscape pages with the landscape orientation', async () => {
    const portrait = pageSize(
      await (await generate('<p>x</p>', { format: 'Letter' })).part('word/document.xml')
    );
    const landscape = pageSize(
      await (
        await generate('<p>x</p>', { format: 'Letter', landscape: true })
      ).part('word/document.xml')
    );

    expect(portrait.landscape).toBe(false);
    expect(landscape.landscape).toBe(true);
    // Not asserted: the page dimensions. Today the document keeps portrait
    // width/height together with orient="landscape" (reported separately).
  });

  it('converts margin units to twips', async () => {
    const { part } = await generate('<p>x</p>', {
      margin: { top: '1in', right: '2.54cm', bottom: '25.4mm', left: '72pt' },
    });
    const m = margins(await part('word/document.xml'));

    expect(m.top).toBe(1440);
    expect(Math.abs(m.right - 1440)).toBeLessThanOrEqual(1);
    expect(Math.abs(m.bottom - 1440)).toBeLessThanOrEqual(1);
    expect(m.left).toBe(1440);
  });

  it('accepts pixel and unitless margins and falls back for garbage', async () => {
    const { part } = await generate('<p>x</p>', {
      margin: { top: '96px', right: '500', bottom: 'wide', left: undefined },
    });
    const m = margins(await part('word/document.xml'));

    expect(m.top).toBe(1440);
    expect(m.right).toBe(500);
    expect(m.bottom).toBe(1440);
    expect(m.left).toBe(1440);
  });
});

describe('header and footer', () => {
  const textOf = async (part: (n: string) => Promise<string>, names: string[], prefix: string) => {
    const file = names.find(n => n.startsWith(`word/${prefix}`) && n.endsWith('.xml'));
    return file ? part(file) : '';
  };

  it('renders HTML header and footer templates', async () => {
    const { part, names } = await generate('<p>body</p>', {
      headerTemplate: '<p>Confidential header</p>',
      footerTemplate: '<p>Page footer text</p>',
    });

    expect(await textOf(part, names, 'header')).toContain('Confidential header');
    expect(await textOf(part, names, 'footer')).toContain('Page footer text');
  });

  it('prints the version in the footer when asked and nothing otherwise', async () => {
    const withVersion = await generate('<p>body</p>', { version: '9.8.7' });
    const without = await generate('<p>body</p>');

    expect(await textOf(withVersion.part, withVersion.names, 'footer')).toContain('v9.8.7');
    expect(await textOf(without.part, without.names, 'footer')).not.toContain('v9.8.7');
  });

  it('ignores blank templates', async () => {
    const { part, names } = await generate('<p>body</p>', {
      headerTemplate: '   ',
      footerTemplate: '',
    });

    expect(await textOf(part, names, 'header')).not.toContain('<w:t>   </w:t>');
    expect(await part('word/document.xml')).toContain('body');
  });
});

describe('CSS-driven styles', () => {
  const writeCss = (css: string) => {
    const file = path.join(dir, `style-${Math.random().toString(36).slice(2)}.css`);
    fs.writeFileSync(file, css);
    return file;
  };

  it('takes heading and body colors from the stylesheet in hex, rgb, rgba and named forms', async () => {
    const css = `
      h1 { color: #0a0; }
      h2 { color: rgb(255, 0, 128); }
      h3 { color: rgba(1, 2, 3, 0.5); }
      h4 { color: navy; }
      body { color: #123456 !important; }
    `;
    const { part } = await generate('<h1>a</h1><h2>b</h2><h3>c</h3><h4>d</h4><p>e</p>', {
      cssPath: writeCss(css),
    });
    const styles = (await part('word/styles.xml')).toUpperCase();

    expect(styles).toContain('00AA00');
    expect(styles).toContain('FF0080');
    expect(styles).toContain('010203');
    expect(styles).toContain('123456');
  });

  it('fails on a missing stylesheet, naming it', async () => {
    await expect(
      generate('<p>still here</p>', { cssPath: path.join(dir, 'nope.css') })
    ).rejects.toMatchObject({
      code: 'INPUT_READ_ERROR',
      message: expect.stringContaining('nope.css'),
    });
  });

  it('survives malformed CSS', async () => {
    const { part } = await generate('<h1>ok</h1>', {
      cssPath: writeCss('h1 { color: ; } @media print { h1 { color: red } '),
    });

    expect(await part('word/document.xml')).toContain('ok');
  });
});
