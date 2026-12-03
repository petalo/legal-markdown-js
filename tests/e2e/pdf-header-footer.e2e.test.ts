/**
 * @fileoverview F22 / F108: the PDFs the CLI writes carry no browser default
 * header or footer, and the system-chrome connector exits 0 when it wrote the PDF.
 *
 * Text is read back from the PDF itself (pdf.js), page by page.
 */

import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import { SystemChromeConnector } from '../../src/extensions/generators/pdf-connectors/system-chrome-connector';
import { WeasyprintConnector } from '../../src/extensions/generators/pdf-connectors/weasyprint-connector';
import { generatePdf } from '../../src/index.js';
import { getBestCliPath } from '../utils/cli-paths.js';
import { extractPdfPages } from '../utils/pdf-text.js';

const execFileAsync = promisify(execFile);
const cli = getBestCliPath();

// A date or time Chrome prints in its default header, e.g. "12/1/26, 10:15 AM"
const PRINT_TIMESTAMP = /\d{1,2}\/\d{1,2}\/\d{2,4}[, ]+\d{1,2}:\d{2}/;

const LONG_BODY = Array.from(
  { length: 120 },
  (_, i) => `Paragraph ${i + 1} of the agreement, with enough words to fill a line or two.`
).join('\n\n');

const connectors = [
  { name: 'puppeteer', available: async () => true },
  { name: 'system-chrome', available: () => new SystemChromeConnector().isAvailable() },
  { name: 'weasyprint', available: () => new WeasyprintConnector().isAvailable() },
] as const;

describe('E2E: PDF header and footer (F22)', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t17-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  async function render(connector: string, frontmatter: string): Promise<string[]> {
    fs.writeFileSync(
      path.join(dir, 'doc.md'),
      `---\n${frontmatter}\n---\n# Agreement\n\n${LONG_BODY}\n`
    );
    await execFileAsync('node', [cli, 'doc.md', '--pdf', '--pdf-connector', connector], {
      cwd: dir,
    });
    return extractPdfPages(path.join(dir, 'doc.pdf'));
  }

  for (const { name, available } of connectors) {
    describe(name, () => {
      it('with a version: no file:// and no print timestamp, v2.1 and Pg: on every page', async ctx => {
        if (!(await available())) return ctx.skip();
        const pages = await render(name, 'title: Agreement\nversion: "2.1"');
        expect(pages.length).toBeGreaterThan(1);
        for (const [i, text] of pages.entries()) {
          expect(text, `page ${i + 1}`).not.toContain('file://');
          expect(text, `page ${i + 1}`).not.toMatch(PRINT_TIMESTAMP);
          expect(text, `page ${i + 1}`).toContain('v2.1');
          expect(text, `page ${i + 1}`).toContain(`Pg: ${i + 1} / ${pages.length}`);
        }
      }, 120000);

      it('without a version: no browser header or footer and no version or pagination', async ctx => {
        if (!(await available())) return ctx.skip();
        const pages = await render(name, 'title: Agreement');
        for (const [i, text] of pages.entries()) {
          expect(text, `page ${i + 1}`).not.toContain('file://');
          expect(text, `page ${i + 1}`).not.toMatch(PRINT_TIMESTAMP);
          expect(text, `page ${i + 1}`).not.toContain('Pg:');
          expect(text, `page ${i + 1}`).not.toMatch(/\bv\d/);
        }
      }, 120000);
    });
  }

  // T69: the guide and docs/output/pdf-generation.md say that the library is not the command
  it('the library with puppeteer prints Pg: 1 / 1 and no version, with or without a version', async () => {
    for (const [name, front] of [
      ['plain', ''],
      ['versioned', '---\nversion: "2.1"\n---\n'],
    ]) {
      const out = path.join(dir, `${name}.pdf`);
      await generatePdf(`${front}Agreement\n`, out, { basePath: dir, pdfConnector: 'puppeteer' });
      const [text] = await extractPdfPages(out);
      expect(text, name).toContain('Pg: 1 / 1');
      expect(text, name).not.toMatch(/\bv\d/);
    }
  }, 120000);
});
