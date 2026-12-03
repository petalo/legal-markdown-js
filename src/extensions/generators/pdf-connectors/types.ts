export interface PdfConnector {
  name: string;
  isAvailable(): Promise<boolean>;
  generatePdf(html: string, outputPath: string, options: PdfOptions): Promise<void>;
  getInfo(): Promise<ConnectorInfo>;
}

export interface PdfOptions {
  format: 'A4' | 'Letter' | 'Legal';
  margin: { top: string; bottom: string; left: string; right: string };
  /** The sides of `margin` that were asked for: they win over those of the default stylesheet */
  givenMargin?: Partial<PdfOptions['margin']>;
  landscape?: boolean;
  headerTemplate?: string;
  footerTemplate?: string;
  /**
   * Document version. When set, every page carries a footer with `v<version>` and
   * `Pg: <n> / <total>`; when unset the pages carry no header or footer at all.
   */
  version?: string;
  /** Logo, as a PNG, printed at the top right of every page. A `headerTemplate` replaces it */
  logo?: Buffer;
  /** Kill the renderer process if it runs longer than this (default 60000) */
  timeoutMs?: number;
  /** Launch Chrome without its sandbox. Defaults to the LEGAL_MD_NO_SANDBOX variable, else off. */
  noSandbox?: boolean;
}

export interface ConnectorInfo {
  name: string;
  version: string;
  executablePath?: string;
}

export type PdfConnectorPreference = 'auto' | 'puppeteer' | 'system-chrome' | 'weasyprint';
