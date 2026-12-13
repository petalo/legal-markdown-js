import * as fs from 'fs/promises';
import * as path from 'path';
import {
  AlignmentType,
  Document,
  Footer,
  Header,
  ImageRun,
  PageNumber,
  PageOrientation,
  Packer,
  Paragraph,
  TextRun,
  type IPageMarginAttributes,
  type IPageSizeAttributes,
} from 'docx';
import { logger } from '../../utils/logger.js';
import { InputReadError, OutputWriteError } from '../../errors/index.js';
import { getDefaultCss, getHighlightCss } from '../../utils/package-resources.js';
import { documentTitle } from './document-title.js';
import { htmlGenerator, type HtmlGeneratorOptions } from './html-generator.js';
import { loadLogo } from './logo.js';
import { adaptCssToDocxStyles, type DocxStylesPreset } from './docx/css-style-adapter.js';
import {
  convertHtmlToDocxBlocks,
  createDefaultNumbering,
  DocxNumbering,
  warnOnce,
} from './docx/html-to-docx.js';
import type { DocumentScope, DocumentSource } from '../../utils/path-confinement.js';
import type { Root } from 'mdast';
import type { MarkdownString } from '../../types/content-formats.js';

const PAGE_SIZES: Record<'A4' | 'Letter' | 'Legal', { width: number; height: number }> = {
  A4: { width: 11906, height: 16838 },
  Letter: { width: 12240, height: 15840 },
  Legal: { width: 12240, height: 20160 },
};

interface MarginOptions {
  top?: string;
  right?: string;
  bottom?: string;
  left?: string;
}

export interface DocxGeneratorOptions extends HtmlGeneratorOptions {
  format?: 'A4' | 'Letter' | 'Legal';
  landscape?: boolean;
  margin?: MarginOptions;
  cssPath?: string;
  version?: string;
  /** Directory of the document, where relative images are looked up. Default: that of the output */
  basePath?: string;
  /** Directories outside `basePath` that local images may also come from */
  importRoots?: readonly string[];
  /** The document, to name file and line when an image is rejected */
  source?: DocumentSource;
  headerTemplate?: string;
  footerTemplate?: string;
  /** What has already been warned about, when another variant of the document shares it */
  warned?: Set<string>;
}

function toTwips(rawValue: string | undefined, fallbackTwips: number): number {
  if (!rawValue) {
    return fallbackTwips;
  }

  const normalized = rawValue.trim().toLowerCase();
  const number = Number.parseFloat(normalized.replace(/[a-z%]+/g, ''));
  if (!Number.isFinite(number)) {
    return fallbackTwips;
  }

  if (normalized.endsWith('cm')) {
    return Math.round(number * 566.929);
  }

  if (normalized.endsWith('mm')) {
    return Math.round(number * 56.6929);
  }

  if (normalized.endsWith('in')) {
    return Math.round(number * 1440);
  }

  if (normalized.endsWith('pt')) {
    return Math.round(number * 20);
  }

  if (normalized.endsWith('px')) {
    return Math.round(number * 15);
  }

  return Math.round(number);
}

async function readCssFile(cssPath: string | undefined): Promise<string> {
  if (!cssPath) {
    return '';
  }

  try {
    return await fs.readFile(cssPath, 'utf8');
  } catch (error) {
    throw new InputReadError(cssPath, error, 'stylesheet');
  }
}

function buildPageSize(options: DocxGeneratorOptions): IPageSizeAttributes {
  const selectedFormat = options.format ?? 'A4';
  const format = PAGE_SIZES[selectedFormat] ?? PAGE_SIZES.A4;
  // The size of the upright page: docx turns it with the orientation
  return {
    width: format.width,
    height: format.height,
    orientation: options.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
  };
}

function buildMargins(options: DocxGeneratorOptions): IPageMarginAttributes {
  const margin = options.margin;
  return {
    top: toTwips(margin?.top, 1440),
    right: toTwips(margin?.right, 1440),
    bottom: toTwips(margin?.bottom, 1440),
    left: toTwips(margin?.left, 1440),
    header: 720,
    footer: 720,
    gutter: 0,
  };
}

function buildConversionOptions(
  stylePreset: DocxStylesPreset,
  includeHighlighting: boolean,
  scope: DocumentScope,
  warned: Set<string>,
  numbering: DocxNumbering,
  css: string
) {
  return {
    css,
    styles: stylePreset,
    includeHighlighting,
    basePath: scope.dir,
    importRoots: scope.roots,
    source: scope.source,
    warned,
    numbering,
  };
}

async function createHeader(
  logoData: Buffer | null,
  options: {
    headerTemplate?: string;
    stylePreset: DocxStylesPreset;
    includeHighlighting: boolean;
    scope: DocumentScope;
    warned: Set<string>;
    numbering: DocxNumbering;
    css: string;
  }
): Promise<Header> {
  if (options.headerTemplate?.trim()) {
    const blocks = await convertHtmlToDocxBlocks(
      options.headerTemplate,
      buildConversionOptions(
        options.stylePreset,
        options.includeHighlighting,
        options.scope,
        options.warned,
        options.numbering,
        options.css
      )
    );

    return new Header({
      children: blocks.length ? blocks : [new Paragraph({ children: [new TextRun('')] })],
    });
  }

  if (!logoData) {
    return new Header({
      children: [new Paragraph({ children: [new TextRun('')] })],
    });
  }

  return new Header({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [
          new ImageRun({
            data: logoData,
            type: 'png',
            transformation: {
              width: 120,
              height: 40,
            },
          }),
        ],
      }),
    ],
  });
}

async function createFooter(options: {
  footerTemplate?: string;
  version?: string;
  stylePreset: DocxStylesPreset;
  includeHighlighting: boolean;
  scope: DocumentScope;
  warned: Set<string>;
  numbering: DocxNumbering;
  css: string;
}): Promise<Footer> {
  if (options.footerTemplate?.trim()) {
    const blocks = await convertHtmlToDocxBlocks(
      options.footerTemplate,
      buildConversionOptions(
        options.stylePreset,
        options.includeHighlighting,
        options.scope,
        options.warned,
        options.numbering,
        options.css
      )
    );
    return new Footer({
      children: blocks.length ? blocks : [new Paragraph({ children: [new TextRun('')] })],
    });
  }

  const children: Paragraph[] = [];

  if (options.version) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        children: [
          new TextRun({
            text: `v${options.version}`,
            size: 16,
            color: '666666',
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [
        new TextRun('Pg: '),
        new TextRun({ children: [PageNumber.CURRENT] }),
        new TextRun(' / '),
        new TextRun({ children: [PageNumber.TOTAL_PAGES] }),
      ],
    })
  );

  return new Footer({ children });
}

async function resolveCssBundle(
  options: DocxGeneratorOptions
): Promise<{ combined: string; baseCss: string }> {
  const baseCss = options.cssPath ? await readCssFile(options.cssPath) : getDefaultCss();

  let combined = baseCss;
  if (options.includeHighlighting) {
    const highlightCss = options.highlightCssPath
      ? await readCssFile(options.highlightCssPath)
      : getHighlightCss();
    if (highlightCss) {
      combined += `\n${highlightCss}`;
    }
  }

  return {
    combined,
    baseCss,
  };
}

export class DocxGenerator {
  async generateDocx(
    content: Root | MarkdownString,
    outputPath: string,
    options: DocxGeneratorOptions = {}
  ): Promise<Buffer> {
    const htmlContent = await htmlGenerator.generateHtml(content, options);
    return this.generateDocxFromHtml(htmlContent, outputPath, options);
  }

  async generateDocxFromHtml(
    htmlContent: string,
    outputPath: string,
    options: DocxGeneratorOptions = {}
  ): Promise<Buffer> {
    const cssBundle = await resolveCssBundle(options);
    const stylePreset = adaptCssToDocxStyles(cssBundle.combined);
    const includeHighlighting = options.includeHighlighting ?? false;
    const scope: DocumentScope = {
      dir: options.basePath ?? path.dirname(outputPath),
      roots: options.importRoots,
      source: options.source,
    };

    const numbering = new DocxNumbering();
    const warned = options.warned ?? new Set<string>();
    const { data: logoData, problem } = await loadLogo(cssBundle.baseCss, {
      ...scope,
      source: { name: options.cssPath ?? 'stylesheet', text: cssBundle.baseCss },
    });
    if (problem) warnOnce(problem, warned);

    const blocks = await convertHtmlToDocxBlocks(
      htmlContent,
      buildConversionOptions(
        stylePreset,
        includeHighlighting,
        scope,
        warned,
        numbering,
        cssBundle.combined
      )
    );

    const header = await createHeader(logoData, {
      headerTemplate: options.headerTemplate,
      stylePreset,
      includeHighlighting,
      scope,
      warned,
      numbering,
      css: cssBundle.combined,
    });

    const footer = await createFooter({
      footerTemplate: options.footerTemplate,
      version: options.version,
      stylePreset,
      includeHighlighting,
      scope,
      warned,
      numbering,
      css: cssBundle.combined,
    });

    const title = documentTitle(options.title, options.metadata, '') || undefined;
    const document = new Document({
      title,
      description: title,
      styles: stylePreset.styles,
      numbering: createDefaultNumbering(numbering),
      sections: [
        {
          properties: {
            page: {
              size: buildPageSize(options),
              margin: buildMargins(options),
            },
          },
          headers: {
            default: header,
          },
          footers: {
            default: footer,
          },
          children: blocks,
        },
      ],
    });

    const buffer = await Packer.toBuffer(document);
    try {
      await fs.mkdir(path.dirname(outputPath), { recursive: true });
      await fs.writeFile(outputPath, buffer);
    } catch (error) {
      throw new OutputWriteError(outputPath, error);
    }

    logger.info('DOCX generated successfully', {
      outputPath,
      size: buffer.length,
    });

    return buffer;
  }
}

export const docxGenerator = new DocxGenerator();
