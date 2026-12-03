/**
 * @fileoverview T68: `landscape` turns the page with every connector, from
 * `force_commands` and from the library. The size, the rotation and the places of
 * the texts are read from the PDF itself (pdf.js), not from the options.
 */

import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import JSZip from 'jszip';
import { SystemChromeConnector } from '../../src/extensions/generators/pdf-connectors/system-chrome-connector';
import { WeasyprintConnector } from '../../src/extensions/generators/pdf-connectors/weasyprint-connector';
import { pdfGenerator } from '../../src/extensions/generators/pdf-generator';
import { asMarkdown } from '../../src/types/content-formats';
import {
  generateDocx,
  generateDocxVersions,
  generatePdf,
  generatePdfVersions,
} from '../../src/index.js';
import { getBestCliPath } from '../utils/cli-paths.js';
import { extractPdfImages, extractPdfLayout, type PdfPageLayout } from '../utils/pdf-text.js';
import { makePng } from '../utils/png.js';

const execFileAsync = promisify(execFile);
const cli = getBestCliPath();

/** Sizes of the upright pages, in points. */
const SIZES = { A4: [595, 842], Letter: [612, 792], Legal: [612, 1008] } as const;
const TWIPS = { A4: [11906, 16838], Letter: [12240, 15840], Legal: [12240, 20160] } as const;
type Format = keyof typeof SIZES;

const connectors = [
  { name: 'puppeteer', available: async () => true },
  { name: 'system-chrome', available: () => new SystemChromeConnector().isAvailable() },
  { name: 'weasyprint', available: () => new WeasyprintConnector().isAvailable() },
] as const;

const BODY = Array.from({ length: 60 }, (_, i) => `Paragraph ${i + 1}.`).join('\n\n');

describe('E2E: landscape pages', () => {
  let dir: string;
  const at = (name: string) => path.join(dir, name);

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t68-')));
    fs.writeFileSync(at('logo.png'), makePng(123, 77));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  function expectSize(pages: PdfPageLayout[], [width, height]: readonly number[]) {
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      expect(Math.abs(page.width - width), `width ${page.width}`).toBeLessThan(2);
      expect(Math.abs(page.height - height), `height ${page.height}`).toBeLessThan(2);
      expect(page.rotate).toBe(0);
    }
  }
  const turned = (format: Format) => [...SIZES[format]].reverse();
  const find = (page: PdfPageLayout, text: RegExp) => page.texts.find(t => text.test(t.text));
  const cliRun = (...args: string[]) =>
    execFileAsync('node', [cli, ...args], { cwd: dir, env: { ...process.env, HOME: dir } });

  for (const { name, available } of connectors) {
    describe(name, () => {
      for (const format of ['A4', 'Letter'] as const) {
        it(`force_commands: ${format}, with margins, footer and logo`, async ctx => {
          if (!(await available())) return ctx.skip();
          fs.writeFileSync(at('logo.css'), ':root { --logo-filename: logo.png; }\n');
          fs.writeFileSync(
            at('.legalmdrc.yaml'),
            'pdf:\n  margin:\n    left: 2in\n    top: 1.5in\n'
          );
          fs.writeFileSync(
            at('doc.md'),
            `---\nversion: "2.1"\nforce_commands: --pdf --highlight --format ${format} --landscape --css logo.css\n---\n\n${BODY}\n`
          );
          await cliRun('doc.md', '--pdf-connector', name);
          for (const file of ['doc.pdf', 'doc.HIGHLIGHT.pdf']) {
            const pages = await extractPdfLayout(at(file));
            expectSize(pages, turned(format));
            expect(pages.length).toBeGreaterThan(1);
            const [width, height] = turned(format);
            for (const [i, page] of pages.entries()) {
              const body = page.texts.filter(t => /^Paragraph|^\d+\.|^\./.test(t.text));
              expect(Math.abs(Math.min(...body.map(t => t.x)) - 144)).toBeLessThan(10);
              expect(Math.min(...body.map(t => t.y))).toBeGreaterThan(108);
              expect(Math.max(...body.map(t => t.y))).toBeLessThan(height - 72);
              const version = find(page, /v2\.1/)!;
              const count = find(page, /^Pg:/)!;
              expect(version.y, `page ${i + 1}`).toBeGreaterThan(height - 72);
              expect(version.x).toBeLessThan(width / 2);
              expect(count.y).toBeGreaterThan(height - 72);
              expect(count.x).toBeGreaterThan(width / 2);
            }
            for (const images of await extractPdfImages(at(file)))
              expect(images).toEqual(['123x77']);
          }
        }, 120000);
      }

      it('force_commands: with the default stylesheet and its margins', async ctx => {
        if (!(await available())) return ctx.skip();
        for (const format of ['A4', 'Letter'] as const) {
          fs.writeFileSync(
            at('doc.md'),
            `---\nforce_commands: --pdf --format ${format} --landscape\n---\n\n${BODY}\n`
          );
          await cliRun('doc.md', '--pdf-connector', name);
          const pages = await extractPdfLayout(at('doc.pdf'));
          expectSize(pages, turned(format));
        }
        // One side asked for: it wins over the one of the default stylesheet
        fs.writeFileSync(at('.legalmdrc.yaml'), 'pdf:\n  margin:\n    left: 1in\n');
        await cliRun('doc.md', '--pdf-connector', name);
        for (const page of await extractPdfLayout(at('doc.pdf'))) {
          expect(Math.abs(Math.min(...page.texts.map(t => t.x)) - 72)).toBeLessThan(3);
        }
      }, 120000);

      it('library: the three formats, upright and turned', async ctx => {
        if (!(await available())) return ctx.skip();
        for (const format of ['A4', 'Letter', 'Legal'] as const) {
          const options = { format, pdfConnector: name };
          await generatePdf(BODY, at('up.pdf'), options);
          expectSize(await extractPdfLayout(at('up.pdf')), SIZES[format]);
          await generatePdf(BODY, at('on.pdf'), { ...options, landscape: true });
          expectSize(await extractPdfLayout(at('on.pdf')), turned(format));
        }
      }, 180000);

      it('library: generatePdfVersions, in a directory that does not exist', async ctx => {
        if (!(await available())) return ctx.skip();
        await generatePdfVersions(BODY, at('a/b/two.pdf'), { landscape: true, pdfConnector: name });
        for (const file of ['a/b/two.pdf', 'a/b/two.HIGHLIGHT.pdf']) {
          expectSize(await extractPdfLayout(at(file)), turned('A4'));
        }
      }, 120000);

      it('a page size of the stylesheet does not keep the page upright', async ctx => {
        if (!(await available())) return ctx.skip();
        fs.writeFileSync(at('size.css'), '@page { size: A4; }\n');
        await generatePdf('x', at('css.pdf'), {
          landscape: true,
          format: 'Letter',
          cssPath: at('size.css'),
          pdfConnector: name,
        });
        expectSize(await extractPdfLayout(at('css.pdf')), turned('Letter'));
      }, 120000);
    });
  }

  it('puppeteer: the page margins of a stylesheet of the user are kept', async () => {
    fs.writeFileSync(at('m.css'), '@page { margin: 50mm; }\n');
    await generatePdf('HELLO', at('m.pdf'), { cssPath: at('m.css'), pdfConnector: 'puppeteer' });
    const [page] = await extractPdfLayout(at('m.pdf'));
    expect(find(page, /HELLO/)!.x).toBeGreaterThan(140);
  }, 120000);

  it('puppeteer: preferCSSPageSize leaves the size to the stylesheet', async () => {
    fs.writeFileSync(at('p.css'), '@page { size: 400pt 300pt; }\n');
    await pdfGenerator.generatePdf(asMarkdown('x'), at('c/p.pdf'), {
      cssPath: at('p.css'),
      preferCSSPageSize: true,
    });
    expectSize(await extractPdfLayout(at('c/p.pdf')), [400, 300]);
  }, 120000);

  describe('DOCX', () => {
    async function expectTurned(file: string, format: Format) {
      const zip = await JSZip.loadAsync(fs.readFileSync(file));
      const xml = await zip.file('word/document.xml')!.async('string');
      const sections = xml.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/g) ?? [];
      expect(sections.length).toBeGreaterThan(0);
      for (const section of sections) {
        const [w, h] = TWIPS[format];
        expect(section).toContain(`<w:pgSz w:w="${h}" w:h="${w}" w:orient="landscape"/>`);
      }
    }

    it('force_commands: A4 and Letter', async () => {
      for (const format of ['A4', 'Letter'] as const) {
        fs.writeFileSync(
          at('doc.md'),
          `---\nforce_commands: --docx --highlight --format ${format} --landscape\n---\n\n${BODY}\n`
        );
        await cliRun('doc.md');
        await expectTurned(at('doc.docx'), format);
        await expectTurned(at('doc.HIGHLIGHT.docx'), format);
      }
    }, 120000);

    it('library: the three formats', async () => {
      for (const format of ['A4', 'Letter', 'Legal'] as const) {
        await generateDocx(BODY, at('one.docx'), { format, landscape: true });
        await expectTurned(at('one.docx'), format);
      }
      await generateDocxVersions(BODY, at('two.docx'), { landscape: true });
      await expectTurned(at('two.docx'), 'A4');
      await expectTurned(at('two.HIGHLIGHT.docx'), 'A4');
    }, 120000);
  });
});
