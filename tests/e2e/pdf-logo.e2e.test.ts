/**
 * @fileoverview T57: the logo of `--logo-filename` is in the PDF, with every
 * connector, from the CLI and from the library. The image is looked for in the
 * PDF itself (pdf.js), page by page.
 */

import { execFile } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import type { AddressInfo } from 'net';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import { SystemChromeConnector } from '../../src/extensions/generators/pdf-connectors/system-chrome-connector';
import { WeasyprintConnector } from '../../src/extensions/generators/pdf-connectors/weasyprint-connector';
import { generatePdf, generatePdfVersions } from '../../src/index.js';
import { getBestCliPath } from '../utils/cli-paths.js';
import { extractPdfImages, extractPdfPages } from '../utils/pdf-text.js';
import { makePng } from '../utils/png.js';

const execFileAsync = promisify(execFile);
const cli = getBestCliPath();
const LOGO = '123x77';

const connectors = [
  { name: 'puppeteer', available: async () => true },
  { name: 'system-chrome', available: () => new SystemChromeConnector().isAvailable() },
  { name: 'weasyprint', available: () => new WeasyprintConnector().isAvailable() },
] as const;

describe('E2E: logo of a PDF', () => {
  let dir: string;
  const at = (name: string) => path.join(dir, name);

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t57-pdf-')));
    const body = Array.from({ length: 80 }, (_, i) => `Paragraph ${i + 1}.`).join('\n\n');
    fs.writeFileSync(at('doc.md'), `---\nversion: "2.1"\n---\n\n${body}\n`);
    fs.writeFileSync(at('logo.png'), makePng(123, 77));
    fs.writeFileSync(at('logo.css'), ':root { --logo-filename: logo.png; }\n');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const run = (connector: string, ...flags: string[]) =>
    execFileAsync('node', [cli, 'doc.md', '--pdf', '--pdf-connector', connector, ...flags], {
      cwd: dir,
    });
  const onEveryPage = async (file: string) => {
    const pages = await extractPdfImages(at(file));
    expect(pages.length).toBeGreaterThan(1);
    for (const [i, images] of pages.entries()) expect(images, `page ${i + 1}`).toEqual([LOGO]);
  };

  for (const { name, available } of connectors) {
    describe(name, () => {
      it('CLI: on every page of both variants, with the footer', async ctx => {
        if (!(await available())) return ctx.skip();
        const { stderr } = await run(name, '--css', 'logo.css', '--highlight');
        expect(stderr).not.toContain('[WARN]');
        await onEveryPage('doc.pdf');
        await onEveryPage('doc.HIGHLIGHT.pdf');
        const pages = await extractPdfPages(at('doc.pdf'));
        for (const text of pages) expect(text).toContain('v2.1');
      }, 120000);

      it('CLI: with --html and --docx in the same run', async ctx => {
        if (!(await available())) return ctx.skip();
        await run(name, '--css', 'logo.css', '--html', '--docx');
        await onEveryPage('doc.pdf');
      }, 120000);

      it('CLI: no logo and no request without --logo-filename', async ctx => {
        if (!(await available())) return ctx.skip();
        let requests = 0;
        const server = http.createServer((_req, res) => {
          requests++;
          res.end(makePng(123, 77));
        });
        await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
        const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/l.png`;
        try {
          fs.writeFileSync(at('off.css'), `/* :root { --logo-filename: ${url}; } */\n`);
          await run(name, '--css', 'off.css');
          expect((await extractPdfImages(at('doc.pdf'))).flat()).toEqual([]);
          expect(requests).toBe(0);

          fs.writeFileSync(at('on.css'), `:root { --logo-filename: "${url}"; }\n`);
          await run(name, '--css', 'on.css');
          await onEveryPage('doc.pdf');
          expect(requests).toBe(1);
        } finally {
          server.closeAllConnections();
          server.close();
        }
      }, 120000);

      it('CLI: a logo outside the directories exits with 3 and writes nothing', async ctx => {
        if (!(await available())) return ctx.skip();
        fs.mkdirSync(at('in'));
        fs.copyFileSync(at('doc.md'), at('in/doc.md'));
        fs.writeFileSync(at('in/x.css'), ':root { --logo-filename: ../logo.png; }\n');
        const args = [cli, 'doc.md', '--pdf', '--html', '--pdf-connector', name, '--css', 'x.css'];
        await expect(execFileAsync('node', args, { cwd: at('in') })).rejects.toMatchObject({
          code: 3,
          stderr: expect.stringMatching(/logo .*x\.css:1: .*--import-root/),
        });
        expect(fs.readdirSync(at('in')).sort()).toEqual(['doc.md', 'x.css']);

        await execFileAsync('node', [...args, '--import-root', dir], { cwd: at('in') });
        await onEveryPage('in/doc.pdf');
      }, 120000);

      it('library: generatePdf and generatePdfVersions', async ctx => {
        if (!(await available())) return ctx.skip();
        const text = fs.readFileSync(at('doc.md'), 'utf8');
        fs.writeFileSync(at('abs.css'), `:root { --logo-filename: "${at('logo.png')}"; }\n`);
        const options = { cssPath: at('abs.css'), pdfConnector: name, basePath: dir };
        await generatePdf(text, at('one.pdf'), options);
        await onEveryPage('one.pdf');
        await generatePdfVersions(text, at('two.pdf'), options);
        await onEveryPage('two.pdf');
        await onEveryPage('two.HIGHLIGHT.pdf');
      }, 120000);
    });
  }
});
