import { PDF_TEMPLATE_CONSTANTS } from '../../../constants/index.js';
import type { PdfOptions } from './types.js';

/** Escapes a value for use inside a double-quoted CSS string. */
function cssString(value: string): string {
  return `"${value
    .replace(/[\\"]/g, '\\$&')
    .replace(/[\r\n\f]/g, ' ')
    .replace(/</g, '\\3C ')}"`;
}

/** A length of the caller for a CSS declaration: without a unit it is in pixels, as in Puppeteer. */
function cssLength(value: string | undefined): string {
  const length = String(value ?? '').trim() || '0';
  return /^[\d.]+$/.test(length) && Number(length) !== 0 ? `${length}px` : length;
}

type PageMargin = Partial<PdfOptions['margin']>;

function marginDeclaration({ top, right, bottom, left }: PageMargin): string {
  return `margin: ${[top, right, bottom, left].map(cssLength).join(' ')};`;
}

function sizeDeclaration(options: Pick<PdfOptions, 'format' | 'landscape'>): string {
  return `size: ${options.landscape ? `${options.format} landscape` : options.format};`;
}

function pageBoxes(options: Pick<PdfOptions, 'version' | 'logo'>): string {
  const boxes = options.version
    ? ` @bottom-left { content: ${cssString(`v${options.version}`)}; font-size: 8px; color: #666; font-family: Arial, sans-serif; }` +
      ` @bottom-right { content: "Pg: " counter(page) " / " counter(pages); font-size: 10px; font-family: Arial, sans-serif; }`
    : '';
  // A background, because the size of an image that is `content` cannot be set
  const logo = options.logo
    ? ` @top-right { content: ""; width: 100%; height: ${PDF_TEMPLATE_CONSTANTS.LOGO_HEIGHT};` +
      ` background: url("data:image/png;base64,${options.logo.toString('base64')}") no-repeat right center;` +
      ` background-size: auto ${PDF_TEMPLATE_CONSTANTS.LOGO_HEIGHT}; }`
    : '';
  return logo + boxes;
}

/**
 * CSS for connectors that print through the page rules instead of header and
 * footer templates (system Chrome, WeasyPrint): the page size and margins, the
 * logo at the top right and, when the document has a version, a footer line with `v<version>` on the left and
 * `Pg: <n> / <total>` on the right. Without a version or a logo the page carries nothing.
 *
 * @param options - PDF options; `version` asks for the footer and `logo` for the logo
 * @returns A stylesheet with one `@page` rule
 */
export function buildPageCss(options: PdfOptions): string {
  return `@page { ${sizeDeclaration(options)} ${marginDeclaration(options.margin)}${pageBoxes(options)} }`;
}

/** Puts a stylesheet after those of the document, so that it wins over them. */
export function withPageCss(html: string, css: string): string {
  if (html.includes('</head>')) {
    return html.replace('</head>', () => `<style>${css}</style></head>`);
  }
  return `<html><head><style>${css}</style></head><body>${html}</body></html>`;
}

/** The page rule of the default stylesheet, for an HTML that is printed as it is. */
const DEFAULT_PAGE_RULE = /@page\s*\{\s*size:\s*A4;\s*margin:\s*20mm 15mm 15mm 15mm;\s*\}/;

/** The margins that were asked for, each side on its own. */
function givenDeclarations(margin: PageMargin): string {
  return (['top', 'right', 'bottom', 'left'] as const)
    .filter(side => margin[side] !== undefined)
    .map(side => ` margin-${side}: ${cssLength(margin[side])};`)
    .join('');
}

/**
 * Puts the page size in a document, where it wins over a `@page` size of its
 * stylesheets: that one would keep the paper upright whatever the caller asks for.
 *
 * The margins are a default: those of a `@page` rule win. Over the rule of the default
 * stylesheet, the ones that were asked for (`givenMargin`) win.
 */
export function withPageDefaults(
  html: string,
  options: Pick<PdfOptions, 'format' | 'landscape' | 'version' | 'logo' | 'givenMargin'> & {
    margin: PageMargin;
  }
): string {
  const sized = withPageCss(html, `@page { ${sizeDeclaration(options)}${pageBoxes(options)} }`);
  const given = givenDeclarations(options.givenMargin ?? {});
  const withGiven = given
    ? sized.replace(DEFAULT_PAGE_RULE, rule => `${rule} @page {${given} }`)
    : sized;
  return withGiven.replace(
    /<head(?:\s[^>]*)?>/i,
    head => `${head}<style>@page { ${marginDeclaration(options.margin)} }</style>`
  );
}
