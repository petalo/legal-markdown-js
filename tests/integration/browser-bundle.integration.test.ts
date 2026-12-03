/**
 * The browser bundle (`src/browser-modern.ts`, built as the playground builds it)
 * has no process and no files: what needs them says so instead of breaking.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { build } from 'vite';

type Bundle = typeof import('../../src/browser-modern');

const ROOT = path.resolve(import.meta.dirname, '../..');
let dir: string;
let bundle: Bundle;

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-bundle-'));
  await build({
    root: ROOT,
    configFile: path.join(ROOT, 'vite.config.ts'),
    logLevel: 'silent',
    build: { outDir: dir, sourcemap: false, copyPublicDir: false },
  });
  // The only part of a page the bundle needs to load
  vi.stubGlobal('document', new JSDOM('').window.document);
  const built = path.join(dir, 'legal-markdown-browser.js');
  const file = path.join(dir, 'bundle.mjs');
  fs.renameSync(built, file);
  const module = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as {
    default: Bundle;
  };
  bundle = module.default;
}, 60_000);

afterAll(() => {
  vi.unstubAllGlobals();
  fs.rmSync(dir, { recursive: true, force: true });
});

const PLAYGROUND = { basePath: '.', enableFieldTracking: true };

describe('browser bundle', () => {
  it('says that a file cannot be imported', async () => {
    await expect(
      bundle.processLegalMarkdown('Text.\n\n@import other.md\n', PLAYGROUND)
    ).rejects.toMatchObject({
      code: 'IMPORT_PROCESSING_ERROR',
      message:
        'document:3: @import other.md: files cannot be imported in the browser. ' +
        'Paste the text of the file in its place, or use the legal-md command',
    });
  });

  it('leaves the line as it is with noImports', async () => {
    const result = await bundle.processLegalMarkdown('@import other.md\n', {
      ...PLAYGROUND,
      noImports: true,
    });
    expect(result.content.trim()).toBe('@import other.md');
  });

  it('prints in English without a locale, and in the one of the document', async () => {
    const source = '{{formatDollar 1234.5}} {{formatDate "2025-10-05" "MMMM"}}\n';
    const plain = await bundle.processLegalMarkdown(source);
    const german = await bundle.processLegalMarkdown(`---\nlocale: de\n---\n\n${source}`);
    expect(plain.content.trim()).toBe('$1,234.50 October');
    expect(german.content.replace(/ /g, ' ').trim()).toBe('1.234,50 $ Oktober');
  });

  it('warns on the console, which is what a page has', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = await bundle.processLegalMarkdown('---\nlocale: xx\n---\n\nText.\n', PLAYGROUND);
    expect(result.warnings).toEqual([expect.stringContaining('Unknown locale "xx"')]);
    expect(warn.mock.calls.flat().join()).toContain('[WARN] Unknown locale "xx"');
    warn.mockRestore();
  });

  it('says that the metadata cannot be written', async () => {
    for (const exportPath of [undefined, 'out.json']) {
      await expect(
        bundle.processLegalMarkdown('Text.\n', {
          exportMetadata: true,
          exportFormat: 'json',
          exportPath,
        })
      ).rejects.toThrow('The metadata cannot be written to a file in the browser');
    }
  });

  it('writes a DOCX without the images that are files', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const docx = await bundle.generateDocxBuffer('<p>Text <img src="a.png"></p>', '');
    expect(docx.size).toBeGreaterThan(1000);
    expect(warn.mock.calls.flat().join()).toContain('files cannot be read in the browser');
    warn.mockRestore();
  });
});
