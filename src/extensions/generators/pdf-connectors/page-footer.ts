import { PDF_TEMPLATE_CONSTANTS } from '../../../constants/index.js';
import type { PdfOptions } from './types.js';

/** Escapes a value for use inside a double-quoted CSS string. */
function cssString(value: string): string {
  return `"${value
    .replace(/[\\"]/g, '\\$&')
    .replace(/[\r\n\f]/g, ' ')
    .replace(/</g, '\\3C ')}"`;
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
  const size = options.landscape ? `${options.format} landscape` : options.format;
  const { top, right, bottom, left } = options.margin;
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
  return `@page { size: ${size}; margin: ${top} ${right} ${bottom} ${left};${logo}${boxes} }`;
}
