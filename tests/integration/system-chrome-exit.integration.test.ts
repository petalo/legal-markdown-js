/**
 * @fileoverview F108: the system-chrome connector judges the run by the PDF it got,
 * not by the browser's exit code.
 *
 * The browser is a small shell script that behaves like a Chrome that writes the PDF
 * and then exits with an error (or fails without writing), so the test does not
 * depend on which browser the machine has.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { SystemChromeConnector } from '../../src/extensions/generators/pdf-connectors/system-chrome-connector';
import type { PdfOptions } from '../../src/extensions/generators/pdf-connectors/types';
import { makePng } from '../utils/png.js';
import { vi } from 'vitest';

const OPTIONS: PdfOptions = {
  format: 'A4',
  margin: { top: '1cm', right: '1cm', bottom: '1cm', left: '1cm' },
};

const WHOLE_PDF =
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n';
const CUT_PDF = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n';

describe.skipIf(process.platform === 'win32')('system-chrome connector exit status (F108)', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t17-fake-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  /** A browser that writes `pdf` where --print-to-pdf points, then exits with `exitCode`. */
  function fakeBrowser(pdf: string | null, exitCode: number): string {
    const script = path.join(dir, 'fake-chrome.sh');
    const source = path.join(dir, 'source.pdf');
    if (pdf !== null) fs.writeFileSync(source, pdf, 'latin1');
    const write = pdf === null ? '' : `cp "${source}" "$out"\n`;
    fs.writeFileSync(
      script,
      `#!/bin/sh\nfor arg in "$@"; do case "$arg" in --print-to-pdf=*) out="\${arg#--print-to-pdf=}";; esac; done\n${write}exit ${exitCode}\n`,
      { mode: 0o755 }
    );
    return script;
  }

  it('exits OK when the browser wrote a whole PDF and then exited 1', async () => {
    const connector = new SystemChromeConnector(process.platform, fakeBrowser(WHOLE_PDF, 1));
    const target = path.join(dir, 'out', 'doc.pdf');

    await expect(connector.generatePdf('<p>x</p>', target, OPTIONS)).resolves.toBeUndefined();

    expect(fs.readFileSync(target, 'latin1')).toBe(WHOLE_PDF);
  });

  it('still fails when the browser exited 1 and wrote nothing', async () => {
    const connector = new SystemChromeConnector(process.platform, fakeBrowser(null, 1));
    const target = path.join(dir, 'doc.pdf');

    await expect(connector.generatePdf('<p>x</p>', target, OPTIONS)).rejects.toThrow(
      /exited with code 1/
    );
    expect(fs.existsSync(target)).toBe(false);
  });

  it('still fails when the browser exited 1 after writing a cut-off PDF, and leaves no file', async () => {
    const connector = new SystemChromeConnector(process.platform, fakeBrowser(CUT_PDF, 1));
    const target = path.join(dir, 'doc.pdf');

    await expect(connector.generatePdf('<p>x</p>', target, OPTIONS)).rejects.toThrow(
      /exited with code 1/
    );
    expect(fs.existsSync(target)).toBe(false);
  });

  it('warns when the browser wrote a PDF without the logo, and not otherwise (T57)', async () => {
    const lines: string[] = [];
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(chunk => {
      lines.push(String(chunk));
      return true;
    });
    const image = (size: string) =>
      WHOLE_PDF.replace('%%EOF', `<</Type /XObject\n/Subtype /Image\n${size}\n>>\n%%EOF`);
    const render = async (pdf: string, logo?: Buffer) => {
      lines.length = 0;
      const connector = new SystemChromeConnector(process.platform, fakeBrowser(pdf, 0));
      await connector.generatePdf('<p>x</p>', path.join(dir, 'doc.pdf'), { ...OPTIONS, logo });
      return lines.join('');
    };
    try {
      const logo = makePng(12, 7);
      expect(await render(WHOLE_PDF, logo)).toContain('[WARN] The logo is not in the PDF');
      expect(await render(image('/Width 120\n/Height 7'), logo)).toContain('The logo is not');
      expect(await render(image('/Width 12\n/Height 7'), logo)).toBe('');
      expect(await render(WHOLE_PDF)).toBe('');
    } finally {
      stderr.mockRestore();
    }
  });

  it('fails when the browser exits 0 without writing a PDF', async () => {
    const connector = new SystemChromeConnector(process.platform, fakeBrowser(null, 0));

    await expect(
      connector.generatePdf('<p>x</p>', path.join(dir, 'doc.pdf'), OPTIONS)
    ).rejects.toThrow(/without writing a PDF/);
  });

  it('does not take a PDF left from an earlier run for this one', async () => {
    const target = path.join(dir, 'doc.pdf');
    fs.writeFileSync(target, WHOLE_PDF);
    const connector = new SystemChromeConnector(process.platform, fakeBrowser(null, 1));

    await expect(connector.generatePdf('<p>x</p>', target, OPTIONS)).rejects.toThrow();
  });
});
