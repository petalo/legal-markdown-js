/**
 * @fileoverview Extracts the text of every page of a PDF, so tests can assert
 * on what a reader sees (headers, footers, page numbers), not on file bytes.
 */

import * as fs from 'fs';

/**
 * Text of each page of a PDF, one string per page, in reading order.
 *
 * @param file - Path of the PDF
 * @returns The text items of each page joined by spaces
 */
export async function extractPdfPages(file: string): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(fs.readFileSync(file));
  const task = pdfjs.getDocument({ data, verbosity: 0 });
  const doc = await task.promise;
  const pages: string[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      pages.push(
        content.items
          .map(item => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim()
      );
    }
  } finally {
    await task.destroy();
  }
  return pages;
}
