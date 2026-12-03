/** What to do when there is nothing to print a PDF with. */
export const WAYS_OUT =
  '  1. Run: legal-md install-browser (downloads Chrome for Puppeteer)\n' +
  '  2. Install Chrome, Chromium, Edge, Brave or Arc, and use --pdf-connector=system-chrome\n' +
  '  3. Install WeasyPrint (brew install weasyprint or pip install weasyprint) and use --pdf-connector=weasyprint';

/** The error of the `puppeteer` connector without a Chrome. */
export const NO_BROWSER = `No browser was found to generate the PDF. Do one of:\n${WAYS_OUT}`;
