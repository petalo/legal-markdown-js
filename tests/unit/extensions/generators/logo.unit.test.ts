/**
 * @fileoverview The logo a stylesheet names: what counts as one, where it may be
 * and what happens when it cannot be used. Shared by PDF and DOCX.
 */
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findLogo,
  loadLogo,
  loadPdfLogo,
  pngSize,
} from '../../../../src/extensions/generators/logo.js';
import { PdfGenerator } from '../../../../src/extensions/generators/pdf-generator.js';
import { generatePdf, generatePdfVersions } from '../../../../src/index.js';
import { makePng } from '../../../utils/png.js';

const MAX = 500 * 1024;
const PNG = makePng(12, 7);

let root: string;
let dir: string;
const at = (name: string) => path.join(root, name);
const css = (value: string) => `:root { --logo-filename: ${value}; }`;
const warnings = () => {
  const lines: string[] = [];
  vi.spyOn(process.stderr, 'write').mockImplementation(chunk => {
    lines.push(String(chunk));
    return true;
  });
  return lines;
};

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t57-logo-')));
  dir = at('doc');
  fs.mkdirSync(dir);
  fs.writeFileSync(at('doc/logo.png'), PNG);
  fs.writeFileSync(at('secret.png'), PNG);
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('findLogo', () => {
  it.each([
    ['no quotes', ':root { --logo-filename: logo.png; }', 'logo.png'],
    ['double quotes', ':root { --logo-filename: "company-logo.png"; }', 'company-logo.png'],
    ['single quotes', ":root { --logo-filename: 'my-logo.png'; }", 'my-logo.png'],
    ['spaces around', ':root { --logo-filename :   spaced.png  ; }', 'spaced.png'],
    ['no semicolon', ':root { --logo-filename: logo.png }\np { color: red; }', 'logo.png'],
    ['a URL', ':root { --logo-filename: "https://x.test/l.png"; }', 'https://x.test/l.png'],
    ['no property', 'p { color: red; }', null],
    ['a comment', ':root { /* --logo-filename: https://x.test/l.png; */ }', null],
    ['an empty value', ':root { --logo-filename: ""; }', null],
    ['none', ':root { --logo-filename: none; }', null],
  ])('%s', (_name, text, expected) => expect(findLogo(text)).toBe(expected));
});

describe('loadLogo', () => {
  const load = (value: string, roots: string[] = []) => loadLogo(css(value), { dir, roots });

  it('a PNG of the document directory', async () => {
    const { data, problem } = await load(at('doc/logo.png'));
    expect(data).toEqual(PNG);
    expect(problem).toBeUndefined();
    expect(pngSize(data!)).toEqual({ width: 12, height: 7 });
  });

  it('no logo, no request', async () => {
    const request = vi.spyOn(globalThis, 'fetch');
    expect(await loadLogo('p { color: red; }', { dir })).toEqual({ data: null });
    expect(await loadLogo('/* --logo-filename: http://x.test/a.png; */', { dir })).toEqual({
      data: null,
    });
    expect(request).not.toHaveBeenCalled();
  });

  it('outside the directories, with ../ and through a link, and inside an allowed one', async () => {
    fs.symlinkSync(at('secret.png'), at('doc/link.png'));
    for (const name of ['doc/../secret.png', 'doc/link.png']) {
      await expect(load(`${root}/${name}`)).rejects.toMatchObject({ code: 'INPUT_READ_ERROR' });
    }
    expect((await load(at('secret.png'), [root])).data).toEqual(PNG);
  });

  it.each([
    ['missing', undefined, /ENOENT/],
    ['a JPEG', Buffer.alloc(100, Buffer.from([0xff, 0xd8])), /not a PNG/],
    ['cut short', PNG.subarray(0, 6), /not a PNG/],
    ['one byte too large', Buffer.concat([PNG, Buffer.alloc(MAX + 1 - PNG.length)]), /larger than/],
  ])('left out: %s', async (_name, bytes, problem) => {
    if (bytes) fs.writeFileSync(at('doc/x.png'), bytes);
    const result = await load(at('doc/x.png'));
    expect(result.data).toBeNull();
    expect(result.problem).toMatch(problem);
  });

  it('a file of exactly the limit', async () => {
    fs.writeFileSync(at('doc/x.png'), Buffer.concat([PNG, Buffer.alloc(MAX - PNG.length)]));
    expect((await load(at('doc/x.png'))).data).toHaveLength(MAX);
  });

  it('a URL: downloaded, refused or not a PNG', async () => {
    const server = http.createServer((req, res) => {
      if (req.url === '/no') res.statusCode = 404;
      res.end(req.url === '/html' ? 'x'.repeat(100) : PNG);
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const lines = warnings();
    try {
      expect((await load(`${url}/logo.png`)).data).toEqual(PNG);
      expect(await load(`${url}/no`)).toEqual({ data: null });
      expect(lines.join('')).toContain('Skipping remote asset');
      expect((await load(`${url}/html`)).problem).toMatch(/not a PNG/);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});

describe('loadPdfLogo', () => {
  it('warns about a logo it leaves out, and reads nothing without a stylesheet', async () => {
    const lines = warnings();
    fs.writeFileSync(at('doc/x.css'), css(at('doc/nope.png')));
    expect(await loadPdfLogo(at('doc/x.css'), { dir })).toBeNull();
    expect(lines.join('')).toMatch(/\[WARN\] Logo ".*nope\.png" left out: ENOENT/);
    expect(await loadPdfLogo(undefined, { dir })).toBeNull();
  });

  it('a stylesheet that cannot be read is an error', async () => {
    await expect(loadPdfLogo(at('doc/x.css'), { dir })).rejects.toMatchObject({
      code: 'INPUT_READ_ERROR',
    });
  });
});

describe('library: a logo outside the directories, as in DOCX', () => {
  beforeEach(() => fs.writeFileSync(at('doc/x.css'), css(`${dir}/../secret.png`)));

  it.each(['puppeteer', 'system-chrome', 'weasyprint'] as const)('generatePdf, %s', async name => {
    const options = { cssPath: at('doc/x.css'), basePath: dir, pdfConnector: name };
    for (const run of [generatePdf, generatePdfVersions]) {
      await expect(run('Text.', at('doc/o.pdf'), options)).rejects.toMatchObject({
        code: 'INPUT_READ_ERROR',
        message: expect.stringMatching(/logo .*x\.css:1: .*paths\.imports/),
      });
    }
    expect(fs.existsSync(at('doc/o.pdf'))).toBe(false);
  });

  it('the generator objects', async () => {
    const generator = new PdfGenerator();
    const options = { cssPath: at('doc/x.css') };
    const expected = { code: 'INPUT_READ_ERROR' };
    await expect(
      generator.generatePdfFromHtml('<p>x</p>', at('doc/o.pdf'), options)
    ).rejects.toMatchObject(expected);
    await expect(
      generator.generatePdf('x' as never, at('doc/o.pdf'), options)
    ).rejects.toMatchObject(expected);
  });
});
