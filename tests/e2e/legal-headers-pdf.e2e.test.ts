/**
 * F61, F42, F13 and F49: the PDF has the numbering of the HTML, whatever the titles say, also where it is cited.
 */

import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import * as cheerio from 'cheerio';
import { SystemChromeConnector } from '../../src/extensions/generators/pdf-connectors/system-chrome-connector';
import { getBestCliPath } from '../utils/cli-paths.js';
import { extractPdfPages } from '../utils/pdf-text.js';

const CONTENT = `---
level-four: (%n%a)
topic: Section 2 Summary
---

l. J. Smith

l. |topic| {{topic}}

ll. Part

lll. One

lll. Two

llll. A **bold** title

lllllll. |deep| Deep

See |topic| and |deep|, wire | cheque | cash.
`;

it('the PDF numbers the headers as the HTML', async ctx => {
  if (!(await new SystemChromeConnector().isAvailable())) return ctx.skip();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t46-'));
  try {
    fs.writeFileSync(path.join(dir, 'doc.md'), CONTENT);
    const args = [getBestCliPath(), 'doc.md', '--html', '--pdf'];
    await promisify(execFile)('node', [...args, '--pdf-connector', 'system-chrome'], { cwd: dir });
    const $ = cheerio.load(fs.readFileSync(path.join(dir, 'doc.html'), 'utf8'));
    const headers = [...$('[class*="legal-header-level-"]')].map(header => $(header).text());
    expect(headers).toEqual([
      '1. J. Smith',
      '2. Section 2 Summary',
      '1. Part',
      '1. One',
      '2. Two',
      '(2a) A bold title',
      '1. Deep',
    ]);
    const [page] = await extractPdfPages(path.join(dir, 'doc.pdf'));
    expect(page.replace(/\s+/g, ' ')).toContain(
      `${headers.join(' ')} See 2. and 1., wire | cheque | cash.`
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}, 120000);
