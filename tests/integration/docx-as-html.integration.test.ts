/**
 * @fileoverview T74: the DOCX of every fixture, example and page of the documentation says
 * what its HTML says, clean and in review, from Node and from the bundle of the browser.
 */
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { build } from 'vite';
import { docxGenerator, htmlGenerator, processLegalMarkdown } from '../../src/index.js';
import { LegalMarkdownError } from '../../src/errors/index.js';
import { getDefaultCss, getHighlightCss } from '../../src/utils/package-resources.js';
import { docxModel, htmlModel } from '../utils/docx-model.js';
import { makePng } from '../utils/png.js';

type Bundle = (typeof import('../../src/browser-modern.js'))['default'];

const ROOT = path.resolve(import.meta.dirname, '../..');
const FILES = execFileSync('git', ['ls-files', '*.md'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);

let dir: string;
let bundle: Bundle;

beforeAll(async () => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t74-')));
  await build({
    root: ROOT,
    configFile: path.join(ROOT, 'vite.config.ts'),
    logLevel: 'silent',
    build: { outDir: dir, sourcemap: false, copyPublicDir: false },
  });
  // The only part of a page the bundle needs to load
  vi.stubGlobal('document', new JSDOM('').window.document);
  const file = path.join(dir, 'bundle.mjs');
  fs.renameSync(path.join(dir, 'legal-markdown-browser.js'), file);
  bundle = ((await import(/* @vite-ignore */ pathToFileURL(file).href)) as { default: Bundle })
    .default;
  // No network: every image on it is there
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(new Uint8Array(makePng(1, 1)))));
  for (const method of ['warn', 'error', 'info', 'log'] as const) {
    vi.spyOn(console, method).mockImplementation(() => {});
  }
}, 60_000);

afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

/**
 * What Word cannot say, or what was decided:
 * - a link to a file, or to nothing, is text (T72);
 * - an image that is not there, or that the browser cannot read, is left out (and warned of);
 * - a run has one style, that of the innermost of a field in review and its code;
 * - a page has no more than nine levels of lists.
 * The readers in docx-model.ts have them.
 */
const hasImage = (basePath: string | undefined) => (src: string) =>
  /^(https?:)?\/\/|^data:image\//.test(src) ||
  (basePath !== undefined && fs.existsSync(path.resolve(basePath, src)));

describe.each(FILES)('%s', file => {
  it('is the same in DOCX and in HTML', async () => {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const basePath = path.dirname(path.join(ROOT, file));
    let ast;
    try {
      ({ ast } = await processLegalMarkdown(source, { basePath, enableFieldTracking: true }));
    } catch (error) {
      // Some fixtures are broken on purpose, and have no HTML either
      expect(error).toBeInstanceOf(LegalMarkdownError);
      return;
    }
    const compare = (way: string, html: string[], docx: string[]) =>
      expect(docx, way).toEqual(html);
    for (const includeHighlighting of [false, true]) {
      const way = includeHighlighting ? 'review' : 'clean';
      const docx = await docxGenerator.generateDocx(ast, path.join(dir, 'a.docx'), {
        includeHighlighting,
        basePath,
        importRoots: [ROOT],
      });
      const html = await htmlGenerator.generateHtml(ast, { includeHighlighting });
      compare(
        `node ${way}`,
        htmlModel(html, {
          image: hasImage(basePath),
          review: includeHighlighting,
        }),
        await docxModel(docx)
      );

      const { renderHtmlBody, wrapHtmlDocument, generateDocxBuffer } = bundle;
      const css = getDefaultCss() + (includeHighlighting ? getHighlightCss() : '');
      const result = await bundle.processLegalMarkdown(source, {
        basePath: '.',
        noImports: true,
        enableFieldTracking: true,
      });
      const body = renderHtmlBody(result.ast, { highlight: includeHighlighting });
      const page = wrapHtmlDocument(body, css, 'x');
      const blob = await generateDocxBuffer(page, css, {
        title: 'x',
        includeHighlighting,
      });
      compare(
        `browser ${way}`,
        htmlModel(page, { image: hasImage(undefined), review: includeHighlighting }),
        await docxModel(new Uint8Array(await blob.arrayBuffer()))
      );
    }
  }, 60_000);
});
