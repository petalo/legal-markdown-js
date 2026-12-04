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

/**
 * The images painted on each page of a PDF, as `<width>x<height>` in pixels.
 *
 * @param file - Path of the PDF
 */
export async function extractPdfImages(file: string): Promise<string[][]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(fs.readFileSync(file));
  const task = pdfjs.getDocument({ data, verbosity: 0 });
  const doc = await task.promise;
  const painted: number[] = [pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject];

  /** The images of an operator list, those of the patterns it fills with included */
  const imagesOf = (list: { fnArray: number[]; argsArray: unknown[] }): string[] =>
    list.fnArray.flatMap((fn, i) => {
      const args = list.argsArray[i];
      if (painted.includes(fn)) {
        const [image, width, height] = args as [unknown, number, number];
        const inline = image as { width: number; height: number };
        return [typeof image === 'string' ? `${width}x${height}` : `${inline.width}x${inline.height}`];
      }
      return Array.isArray(args)
        ? args.flatMap(arg => (arg && typeof arg === 'object' && 'fnArray' in arg ? imagesOf(arg) : []))
        : [];
    });

  const pages: string[][] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      pages.push(imagesOf(await (await doc.getPage(n)).getOperatorList()));
    }
  } finally {
    await task.destroy();
  }
  return pages;
}

/** A page of a PDF, as it is seen: its size in points once turned, and where each text is. */
export interface PdfPageLayout {
  width: number;
  height: number;
  rotate: number;
  texts: { text: string; x: number; y: number; width: number }[];
}

/**
 * The size of each page of a PDF and the position of its texts, in points from the
 * top left corner.
 *
 * @param file - Path of the PDF
 */
export async function extractPdfLayout(file: string): Promise<PdfPageLayout[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(fs.readFileSync(file));
  const task = pdfjs.getDocument({ data, verbosity: 0 });
  const doc = await task.promise;
  const pages: PdfPageLayout[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      pages.push({
        width: viewport.width,
        height: viewport.height,
        rotate: page.rotate,
        texts: items.flatMap(item => {
          if (!('str' in item) || !item.str.trim()) return [];
          const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
          return [{ text: item.str, x, y, width: item.width }];
        }),
      });
    }
  } finally {
    await task.destroy();
  }
  return pages;
}
