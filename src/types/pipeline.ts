import type { LegalMdConfig } from '../config/schema.js';
import type { LegalMarkdownOptions, YamlValue } from '../types.js';

export interface ProcessingContext {
  content: string;
  rawContent: string;
  metadata: Record<string, YamlValue>;
  options: ProcessingOptions;
  basePath: string;
}

export interface ProcessingOptions extends LegalMarkdownOptions {
  verbose?: boolean;
  pdf?: boolean;
  html?: boolean;
  docx?: boolean;
  highlight?: boolean;
  /** Stylesheet chosen by the user */
  css?: string;
  /** Stylesheet chosen by the document, not confined yet */
  documentCss?: string;
  title?: string;
  archiveSource?: string | boolean;
  toMarkdown?: boolean;
  /** Output path chosen by the user: wins over `outputName` */
  output?: string;
  /** Name of the output files chosen by the document, not confined yet */
  outputName?: string;
  /** Write text output to stdout instead of a file */
  stdout?: boolean;
  format?: 'A4' | 'Letter' | 'Legal';
  landscape?: boolean;
  pdfConnector?: LegalMdConfig['pdf']['connector'];
  pdfMargin?: LegalMdConfig['pdf']['margin'];
  /** The sides of `pdfMargin` that were asked for; the others are defaults */
  givenPdfMargin?: Partial<LegalMdConfig['pdf']['margin']>;
  additionalMetadata?: Record<string, YamlValue>;
  includeHighlighting?: boolean;
  cssPath?: string;
  highlightCssPath?: string;
  silent?: boolean;
  enableFieldTrackingInMarkdown?: boolean;
  astFieldTracking?: boolean;
  logicBranchHighlighting?: boolean;
  bracketedAsPending?: boolean;
  autoPopulateHeaders?: boolean;
}
