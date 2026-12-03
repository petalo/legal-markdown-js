/**
 * PDF Generation Module for Legal Markdown Documents
 *
 * This module provides functionality to convert processed Legal Markdown content
 * into professional PDF documents using Puppeteer for HTML-to-PDF conversion.
 * It builds upon the HTML generator to create print-ready documents with
 * customizable formatting, page layouts, and styling options.
 *
 * Features:
 * - HTML-to-PDF conversion using Puppeteer
 * - Multiple page formats (A4, Letter, Legal)
 * - Customizable margins and page orientation
 * - Header and footer template support
 * - Field highlighting for document review
 * - Temporary file management and cleanup
 * - Error handling and logging
 * - Dual PDF generation (normal and highlighted versions)
 *
 * @example
 * ```typescript
 * import { pdfGenerator } from './pdf-generator.js';
 *
 * const pdf = await pdfGenerator.generatePdf(markdownContent, './output.pdf', {
 *   format: 'A4',
 *   landscape: false,
 *   includeHighlighting: true,
 *   margin: { top: '2cm', bottom: '2cm' }
 * });
 * ```
 */

import * as fs from 'fs/promises';
import * as fsSync from 'fs';
import * as path from 'path';
import * as os from 'os';
import { logger } from '../../utils/logger.js';
import type { Root } from 'mdast';
import { addSuffixToFilename } from '../../utils/file-naming.js';
import type { MarkdownString } from '../../types/content-formats.js';

import { htmlGenerator, HtmlGeneratorOptions } from './html-generator.js';
import { PdfTemplates } from './pdf-templates.js';
import { createPrivateTempDir, type PrivateTempDir } from '../../utils/private-temp-dir.js';
import { loadPdfLogo } from './logo.js';
import {
  LegalMarkdownError,
  OutputWriteError,
  PdfDependencyError,
  PipelineError,
} from '../../errors/index.js';
import { withPageDefaults } from './pdf-connectors/page-footer.js';
import { NO_BROWSER } from './pdf-connectors/ways-out.js';
import { resolveNoSandbox, SANDBOX_HINT } from './pdf-connectors/sandbox.js';
import type * as Puppeteer from 'puppeteer-core';

type PuppeteerModule = typeof import('puppeteer-core');

let puppeteerModule: PuppeteerModule | null = null;

async function loadPuppeteer(): Promise<PuppeteerModule> {
  if (puppeteerModule) {
    return puppeteerModule;
  }

  try {
    puppeteerModule = await import('puppeteer-core');
    return puppeteerModule;
  } catch (error) {
    throw new PdfDependencyError(undefined, {
      cause: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function isPdfAvailable(): Promise<boolean> {
  try {
    await import('puppeteer-core');
    return true;
  } catch {
    return false;
  }
}

/**
 * Configuration options for PDF generation
 *
 * @interface PdfGeneratorOptions
 * @extends HtmlGeneratorOptions
 */
export interface PdfGeneratorOptions extends HtmlGeneratorOptions {
  /** Page format for the PDF */
  format?: 'A4' | 'Letter' | 'Legal';
  /** Whether to use landscape orientation */
  landscape?: boolean;
  /** Page margins configuration */
  margin?: {
    /** Top margin (e.g., '1cm', '0.5in') */
    top?: string;
    /** Right margin (e.g., '1cm', '0.5in') */
    right?: string;
    /** Bottom margin (e.g., '1cm', '0.5in') */
    bottom?: string;
    /** Left margin (e.g., '1cm', '0.5in') */
    left?: string;
  };
  /** The sides of `margin` that win over those of the default stylesheet. Default: all */
  givenMargin?: PdfGeneratorOptions['margin'];
  /** Whether to display header and footer */
  displayHeaderFooter?: boolean;
  /** HTML template for page headers */
  headerTemplate?: string;
  /** HTML template for page footers */
  footerTemplate?: string;
  /** Whether to print background colors and images */
  printBackground?: boolean;
  /** Whether to prefer CSS page size over format option */
  preferCSSPageSize?: boolean;
  /** Path to the stylesheet, whose `--logo-filename` is the logo of the automatic header */
  cssPath?: string;
  /** Logo of the automatic header, as a PNG: instead of the one of `cssPath`, or `null` for none */
  logo?: Buffer | null;
  /** Directory of the document, where its logo may be. Default: that of the output */
  basePath?: string;
  /** Directories outside `basePath` the logo may also come from */
  importRoots?: readonly string[];
  /** Document version to display in footer (optional) */
  version?: string;
}

/**
 * Where the Chrome of `install-browser` is inside its cache directory, or null
 * when it was built for another platform.
 *
 * @param versionDir - Directory of the cache, such as `mac_arm-158.0.8127.88`
 */
function cachedChromePath(versionDir: string): string | null {
  const [platform] = versionDir.split('-');
  const macApp = (folder: string) =>
    path.join(
      folder,
      'Google Chrome for Testing.app',
      'Contents',
      'MacOS',
      'Google Chrome for Testing'
    );
  const paths: Record<string, Record<string, string>> = {
    linux: {
      linux: path.join('chrome-linux64', 'chrome'),
      linux_arm: path.join('chrome-linux-arm64', 'chrome'),
    },
    darwin: { mac: macApp('chrome-mac-x64'), mac_arm: macApp('chrome-mac-arm64') },
    win32: {
      win32: path.join('chrome-win32', 'chrome.exe'),
      win64: path.join('chrome-win64', 'chrome.exe'),
    },
  };
  return paths[process.platform]?.[platform] ?? null;
}

/** Template that prints nothing, so the browser does not fall back to its own header or footer. */
const BLANK_PDF_TEMPLATE = '<div></div>';

/** The document with the page size and the margins that the options ask for. */
function withPage(html: string, options: PdfGeneratorOptions, margin: PageMargin): string {
  // Asked for: the size of the stylesheets is the one of the page
  if (options.preferCSSPageSize) return html;
  return withPageDefaults(html, {
    format: options.format || 'A4',
    landscape: options.landscape,
    margin,
    givenMargin: options.givenMargin ?? options.margin,
  });
}

type PageMargin = NonNullable<PdfGeneratorOptions['margin']>;

/** The margins of the page; with the automatic header and footer there is room for them. */
function pageMargin(options: PdfGeneratorOptions, automatic: boolean): PageMargin {
  if (options.margin) return options.margin;
  const vertical = automatic ? '3cm' : '1cm';
  return { top: vertical, right: '1cm', bottom: vertical, left: '1cm' };
}

/**
 * PDF Generator for Legal Markdown Documents
 *
 * Converts processed Legal Markdown content into PDF documents using Puppeteer
 * for HTML-to-PDF conversion. Provides comprehensive formatting options and
 * supports both normal and highlighted document versions.
 *
 * @class PdfGenerator
 * @example
 * ```typescript
 * const generator = new PdfGenerator();
 * const pdf = await generator.generatePdf(content, './output.pdf', {
 *   format: 'A4',
 *   includeHighlighting: true
 * });
 * ```
 */
export class PdfGenerator {
  private puppeteerOptions: Puppeteer.LaunchOptions;

  /**
   * Creates a new PDF generator instance
   *
   * @param settings.noSandbox - Launch Chrome without its sandbox. Defaults to
   *   the `LEGAL_MD_NO_SANDBOX` environment variable, else the sandbox stays on.
   */
  constructor(settings: { noSandbox?: boolean } = {}) {
    const noSandbox = resolveNoSandbox(settings.noSandbox);
    // Initialize Puppeteer options with platform-specific settings
    this.puppeteerOptions = {
      headless: true,
      args: [
        ...(noSandbox ? ['--no-sandbox', '--disable-setuid-sandbox'] : []),
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--single-process',
        '--disable-gpu',
        // Additional args for macOS compatibility
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
      ],
      // Increase timeout for slower systems
      timeout: 60000,
      // Any single DevTools command (page load, print) is cut off too, so a stuck renderer fails
      protocolTimeout: 60000,
      // Set cache directory for Puppeteer (prefer global cache)
      env: {
        ...process.env,
        PUPPETEER_CACHE_DIR: this.getAvailablePuppeteerCache(),
      },
    };

    // Try to use system Chrome or Puppeteer Chrome if available
    const chromeExecutable = this.getChromeExecutable();
    if (chromeExecutable) {
      this.puppeteerOptions.executablePath = chromeExecutable;
    }
  }

  /**
   * The Chrome that is used, or null when there is none: the one of the system, the one
   * of `PUPPETEER_EXECUTABLE_PATH` or one of the cache of `install-browser`.
   */
  getChromeExecutable(): string | null {
    // First try system Chrome
    const systemChrome = this.getSystemChromeExecutable();
    if (systemChrome) {
      return systemChrome;
    }

    // Then the one the user names: puppeteer-core reads no configuration of its own
    const configuredChrome = process.env.PUPPETEER_EXECUTABLE_PATH;
    if (configuredChrome && fsSync.existsSync(configuredChrome)) {
      return configuredChrome;
    }

    // Then try Puppeteer Chrome
    const puppeteerChrome = this.getPuppeteerChromeExecutable();
    if (puppeteerChrome) {
      return puppeteerChrome;
    }

    logger.debug('No Chrome executable found');
    return null;
  }

  /**
   * Attempts to find system Chrome executable
   * @private
   */
  private getSystemChromeExecutable(): string | null {
    let possiblePaths: string[] = [];

    if (process.platform === 'darwin') {
      // macOS paths
      possiblePaths = [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
        `${os.homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
        `${os.homedir()}/Applications/Chromium.app/Contents/MacOS/Chromium`,
      ];
    } else if (process.platform === 'linux') {
      // Linux paths
      possiblePaths = [
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/snap/bin/chromium',
        '/opt/google/chrome/chrome',
      ];
    } else if (process.platform === 'win32') {
      // Windows paths
      possiblePaths = [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        `${os.homedir()}\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe`,
      ];
    }

    for (const chromePath of possiblePaths) {
      if (fsSync.existsSync(chromePath)) {
        logger.debug(`Using system Chrome at: ${chromePath}`);
        return chromePath;
      }
    }

    logger.debug(`System Chrome not found on ${process.platform}`);
    return null;
  }

  /**
   * Attempts to find Puppeteer Chrome executable from cache
   * @private
   */
  private getPuppeteerChromeExecutable(): string | null {
    for (const cacheDir of this.cachePaths()) {
      const executablePath = this.findChromeIn(cacheDir);
      if (executablePath) return executablePath;
    }
    logger.debug('Puppeteer Chrome not found in cache');
    return null;
  }

  /**
   * Finds the newest Chrome of a cache directory
   * @private
   */
  private findChromeIn(cacheDir: string): string | null {
    try {
      // Check if cache directory exists and has Chrome
      if (fsSync.existsSync(cacheDir)) {
        const chromeDirs = fsSync
          .readdirSync(cacheDir)
          .filter(dir => dir.includes('chrome') || dir.includes('chromium'));

        for (const chromeDir of chromeDirs) {
          const chromePath = path.join(cacheDir, chromeDir);

          if (fsSync.existsSync(chromePath)) {
            // Look for Chrome executable in the directory, newest version first
            const versionDirs = fsSync
              .readdirSync(chromePath)
              .filter(dir => /^(linux|mac|win)/.test(dir))
              .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));

            for (const versionDir of versionDirs) {
              const relativePath = cachedChromePath(versionDir);
              if (!relativePath) {
                continue;
              }
              const executablePath = path.join(chromePath, versionDir, relativePath);

              if (fsSync.existsSync(executablePath)) {
                logger.debug(`Using Puppeteer Chrome at: ${executablePath}`);
                return executablePath;
              }
            }
          }
        }
      }
    } catch (error) {
      logger.debug(
        `Error finding Puppeteer Chrome: ${error instanceof Error ? error.message : String(error)}`
      );
    }

    return null;
  }

  /**
   * Turns a failed Chrome start into an error that says what to try.
   * @private
   */
  private explainLaunchFailure(launchError: unknown): Error {
    const original = launchError instanceof Error ? launchError.message : String(launchError);

    if (process.platform === 'darwin') {
      return new Error(`
Failed to launch Chrome/Chromium for PDF generation.

Common solutions for macOS:
1. Run: legal-md install-browser
2. Install Google Chrome from: https://www.google.com/chrome/
3. If using M1/M2 Mac, ensure Rosetta 2 is installed: softwareupdate --install-rosetta
4. ${SANDBOX_HINT}

Original error: ${original}
`);
    }

    const error = new Error(
      `Failed to launch Chrome/Chromium for PDF generation: ${original}\n${SANDBOX_HINT}`
    );
    (error as Error & { cause?: unknown }).cause = launchError;
    return error;
  }

  /**
   * Checks that a Chrome is available for Puppeteer.
   *
   * Never installs anything: a browser is downloaded only when the user runs
   * `legal-md install-browser`.
   *
   * @throws {PdfDependencyError} When no browser is found, naming the three ways out
   * @private
   */
  private async ensureChrome(): Promise<void> {
    const executable = this.getChromeExecutable();

    logger.debug('Chrome availability check:', {
      executable: executable ?? 'Not found',
      puppeteerCache: this.hasChromiumCache() ? 'Found' : 'Not found',
    });

    if (executable) {
      return;
    }

    throw new PdfDependencyError(NO_BROWSER);
  }

  /** Where the browsers that Puppeteer downloads may be, in order of preference. */
  private cachePaths(): string[] {
    return [
      ...(process.env.PUPPETEER_CACHE_DIR ? [process.env.PUPPETEER_CACHE_DIR] : []),
      path.join(os.homedir(), '.cache', 'puppeteer-global'), // Global cache (highest priority)
      path.join(os.homedir(), '.cache', 'puppeteer'),
      path.join(os.homedir(), '.puppeteer-cache'),
      path.join(process.cwd(), 'node_modules', 'puppeteer', '.local-chromium'),
      path.join(process.cwd(), 'node_modules', '.puppeteer-cache'),
    ];
  }

  /**
   * Gets the first available Puppeteer cache directory
   * @private
   */
  private getAvailablePuppeteerCache(): string {
    const cachePaths = this.cachePaths();

    logger.debug('Checking cache paths');
    for (const cachePath of cachePaths) {
      try {
        if (fsSync.existsSync(cachePath)) {
          const files = fsSync.readdirSync(cachePath);
          logger.debug(`${cachePath}: ${files.length} files`);
          if (files.length > 0) {
            logger.debug(`Using cache: ${cachePath}`);
            return cachePath;
          }
        } else {
          logger.debug(`${cachePath}: does not exist`);
        }
      } catch (error) {
        logger.debug(
          `${cachePath}: error reading (${error instanceof Error ? error.message : String(error)})`
        );
      }
    }

    // Default to global cache if none found
    const defaultCache = path.join(os.homedir(), '.cache', 'puppeteer-global');
    logger.debug(`No cache found, defaulting to: ${defaultCache}`);
    return defaultCache;
  }

  /**
   * Checks if Puppeteer has a Chrome cache available
   * @private
   */
  private hasChromiumCache(): boolean {
    const cachePaths = this.cachePaths();

    return cachePaths.some(cachePath => {
      try {
        if (fsSync.existsSync(cachePath)) {
          const files = fsSync.readdirSync(cachePath);
          return files.length > 0;
        }
      } catch {
        // Ignore errors
      }
      return false;
    });
  }

  /**
   * The logo of the automatic header; with templates of the caller there is none.
   *
   * @throws {InputReadError} When it is outside the allowed directories
   * @private
   */
  private async logoFor(outputPath: string, options: PdfGeneratorOptions): Promise<Buffer | null> {
    if (options.headerTemplate || options.footerTemplate) return null;
    if (options.logo !== undefined) return options.logo;
    return loadPdfLogo(options.cssPath, {
      dir: options.basePath ?? path.dirname(outputPath),
      roots: options.importRoots,
    });
  }

  /**
   * Generates a PDF document from Legal Markdown content
   *
   * @param {Root | MarkdownString} content - The tree of a processed document, or plain Markdown
   * @param {string} outputPath - Path where the PDF file will be saved
   * @param {PdfGeneratorOptions} [options={}] - Configuration options for PDF generation
   * @returns {Promise<Buffer>} A promise that resolves to the PDF buffer
   * @throws {Error} When PDF generation fails
   *
   * @example
   * ```typescript
   * const { ast } = await processLegalMarkdown(content);
   * await pdfGenerator.generatePdf(ast, './output/contract.pdf', { format: 'A4' });
   * ```
   */
  async generatePdf(
    content: Root | MarkdownString,
    outputPath: string,
    options: PdfGeneratorOptions = {}
  ): Promise<Buffer> {
    let browser: Puppeteer.Browser | null = null;
    let tempDir: PrivateTempDir | null = null;
    let tempHtmlPath: string | null = null;

    try {
      logger.debug('Starting PDF generation', {
        outputPath,
        options,
      });

      // Generate HTML content first
      const htmlContent = await htmlGenerator.generateHtml(content, options);

      const logo = await this.logoFor(outputPath, options);

      // Private per-run directory: the document is not left in the working
      // directory, nor readable by other users, nor shared with another render
      tempDir = await createPrivateTempDir();
      const automatic = !options.headerTemplate && !options.footerTemplate;
      const margin = pageMargin(options, automatic);
      tempHtmlPath = await tempDir.writeFile(
        'document.html',
        withPage(htmlContent, options, margin)
      );

      const puppeteer = await loadPuppeteer();

      // Ensure Chrome is available before launching
      await this.ensureChrome();

      // Launch browser with error handling
      logger.debug('Launching Puppeteer browser', {
        executablePath: this.puppeteerOptions.executablePath,
        platform: process.platform,
      });

      try {
        browser = await puppeteer.launch(this.puppeteerOptions);
      } catch (launchError: unknown) {
        throw this.explainLaunchFailure(launchError);
      }

      const page = await browser.newPage();

      // Load the HTML file
      const fileUrl = `file://${path.resolve(tempHtmlPath)}`;
      await page.goto(fileUrl, {
        waitUntil: ['load', 'networkidle0'],
        timeout: 30000,
      });

      // Configure PDF options
      const pdfOptions: Puppeteer.PDFOptions = {
        path: outputPath,
        timeout: 60000,
        format: options.format || 'A4',
        landscape: options.landscape || false,
        printBackground: options.printBackground !== false,
        displayHeaderFooter: false, // Will be set based on logo detection
        preferCSSPageSize: options.preferCSSPageSize || false,
        margin,
      };

      // Generate header and footer templates
      let headerTemplate = options.headerTemplate;
      let footerTemplate = options.footerTemplate;

      if (automatic) {
        // Auto-generate templates based on logo detection and version
        headerTemplate = PdfTemplates.generateHeaderTemplate(logo?.toString('base64'));
        footerTemplate = PdfTemplates.generateFooterTemplate(options.version);
        pdfOptions.displayHeaderFooter = true;

        logger.debug('Auto-generated header/footer templates', {
          hasLogo: !!logo,
          hasVersion: !!options.version,
          headerLength: headerTemplate.length,
          footerLength: footerTemplate.length,
        });
      } else {
        // Use manually provided templates
        pdfOptions.displayHeaderFooter = options.displayHeaderFooter || false;
      }

      // Set header and footer templates
      if (headerTemplate) {
        pdfOptions.headerTemplate = headerTemplate;
      }
      if (footerTemplate) {
        pdfOptions.footerTemplate = footerTemplate;
      }

      // Puppeteer writes the file, and it does not create the directory
      try {
        await fs.mkdir(path.dirname(outputPath), { recursive: true });
      } catch (error) {
        throw new OutputWriteError(outputPath, error);
      }

      // Generate PDF
      logger.debug('Generating PDF with options', { pdfOptions });
      const pdfBuffer = await page.pdf(pdfOptions);

      try {
        await fs.writeFile(outputPath, pdfBuffer);
      } catch (error) {
        throw new OutputWriteError(outputPath, error);
      }

      logger.info('PDF generated successfully', {
        outputPath,
        size: pdfBuffer.length,
      });

      return Buffer.from(pdfBuffer);
    } catch (error) {
      logger.debug('Error generating PDF', { error });
      if (error instanceof LegalMarkdownError) throw error;
      throw new PipelineError(
        `Failed to generate PDF: ${error instanceof Error ? error.message : String(error)}`,
        undefined,
        { cause: error }
      );
    } finally {
      // Cleanup
      try {
        if (browser) {
          await browser.close();
        }
      } finally {
        if (tempDir) {
          try {
            await tempDir.dispose();
          } catch (error) {
            logger.warn('Failed to delete temporary directory', { error });
          }
        }
      }
    }
  }

  /**
   * Generate PDF from pre-generated HTML content
   *
   * This method accepts HTML that has already been generated by HtmlGenerator
   * and converts it directly to PDF, avoiding re-processing the markdown.
   * This is the preferred method for the 3-phase pipeline to avoid double conversion.
   *
   * @param {HtmlString} htmlContent - Pre-generated HTML content
   * @param {string} outputPath - Path where the PDF file will be saved
   * @param {PdfGeneratorOptions} [options={}] - Configuration options (note: CSS options are ignored since HTML is pre-generated)
   * @returns {Promise<Buffer>} A promise that resolves to the PDF buffer
   * @throws {Error} When PDF generation fails
   *
   * @example
   * ```typescript
   * import { htmlGenerator } from './html-generator.js';
   * import { asMarkdown } from '../../types/content-formats.js';
   *
   * // Generate HTML once
   * const html = await htmlGenerator.generateHtml(
   *   asMarkdown('# Contract\n\nContent...'),
   *   { cssPath: './styles.css', includeHighlighting: true }
   * );
   *
   * // Use the same HTML for PDF (no re-processing)
   * await pdfGenerator.generatePdfFromHtml(html, './contract.pdf', { format: 'A4' });
   * ```
   */
  async generatePdfFromHtml(
    htmlContent: string,
    outputPath: string,
    options: PdfGeneratorOptions = {}
  ): Promise<Buffer> {
    let browser: Puppeteer.Browser | null = null;
    let tempDir: PrivateTempDir | null = null;
    let tempHtmlPath: string | null = null;

    try {
      logger.debug('Starting PDF generation from HTML', {
        outputPath,
        htmlLength: htmlContent.length,
      });

      const logo = await this.logoFor(outputPath, options);

      // Private per-run directory: the document is not left in the working
      // directory, nor readable by other users, nor shared with another render
      tempDir = await createPrivateTempDir();
      const automatic =
        !options.headerTemplate && !options.footerTemplate && options.displayHeaderFooter !== false;
      const margin = pageMargin(options, automatic);
      tempHtmlPath = await tempDir.writeFile(
        'document.html',
        withPage(htmlContent, options, margin)
      );

      const puppeteer = await loadPuppeteer();

      // Ensure Chrome is available before launching
      await this.ensureChrome();

      // Launch browser with error handling
      logger.debug('Launching Puppeteer browser', {
        executablePath: this.puppeteerOptions.executablePath,
        platform: process.platform,
      });

      try {
        browser = await puppeteer.launch(this.puppeteerOptions);
      } catch (launchError: unknown) {
        throw this.explainLaunchFailure(launchError);
      }

      const page = await browser.newPage();

      // Load the HTML file
      const fileUrl = `file://${path.resolve(tempHtmlPath)}`;
      await page.goto(fileUrl, {
        waitUntil: ['load', 'networkidle0'],
        timeout: 30000,
      });

      // Ensure output directory exists BEFORE generating PDF
      const outputDir = path.dirname(outputPath);
      await fs.mkdir(outputDir, { recursive: true });

      // Configure PDF options
      const pdfOptions: Puppeteer.PDFOptions = {
        path: outputPath,
        timeout: 60000,
        format: options.format || 'A4',
        landscape: options.landscape || false,
        printBackground: options.printBackground !== false,
        displayHeaderFooter: false,
        preferCSSPageSize: options.preferCSSPageSize || false,
        margin,
      };

      // Generate header and footer templates
      let headerTemplate = options.headerTemplate;
      let footerTemplate = options.footerTemplate;

      if (automatic) {
        // Auto-generate templates based on logo detection and version
        headerTemplate = PdfTemplates.generateHeaderTemplate(logo?.toString('base64'));
        footerTemplate = PdfTemplates.generateFooterTemplate(options.version);
        pdfOptions.displayHeaderFooter = true;

        logger.debug('Auto-generated header/footer templates', {
          hasLogo: !!logo,
          hasVersion: !!options.version,
          headerLength: headerTemplate.length,
          footerLength: footerTemplate.length,
        });
      } else {
        // Use manually provided templates, or none when the caller turned them off
        pdfOptions.displayHeaderFooter = options.displayHeaderFooter || false;
        if (pdfOptions.displayHeaderFooter) {
          // A side left without a template would show the browser default (date, title, URL)
          headerTemplate ??= BLANK_PDF_TEMPLATE;
          footerTemplate ??= BLANK_PDF_TEMPLATE;
        }
      }

      // Set header and footer templates
      if (headerTemplate) {
        pdfOptions.headerTemplate = headerTemplate;
      }
      if (footerTemplate) {
        pdfOptions.footerTemplate = footerTemplate;
      }

      // Generate PDF (Puppeteer will write directly to outputPath)
      logger.debug('Generating PDF with options', { pdfOptions });
      const pdfBuffer = await page.pdf(pdfOptions);

      logger.info('PDF generated successfully from HTML', {
        outputPath,
        size: pdfBuffer.length,
      });

      return Buffer.from(pdfBuffer);
    } catch (error) {
      logger.debug('Error generating PDF from HTML', { error });
      if (error instanceof LegalMarkdownError) throw error;
      throw new PipelineError(
        `Failed to generate PDF from HTML: ${error instanceof Error ? error.message : String(error)}`,
        undefined,
        { cause: error }
      );
    } finally {
      // Cleanup
      try {
        if (browser) {
          await browser.close();
        }
      } finally {
        if (tempDir) {
          try {
            await tempDir.dispose();
          } catch (error) {
            logger.warn('Failed to delete temporary directory', { error });
          }
        }
      }
    }
  }

  /**
   * Generate two PDF versions: one normal and one with highlighting
   *
   * This method creates two PDF versions of the same document:
   * 1. A normal version without field highlighting
   * 2. A highlighted version with field annotations
   *
   * This is useful for document review processes where both clean and
   * annotated versions are needed for different purposes.
   *
   * @param {Root | MarkdownString} content - The tree of a processed document, or plain Markdown
   * @param {string} outputPath - Base path for PDF files (will be modified for each version)
   * @param {PdfGeneratorOptions} [options={}] - Configuration options for PDF generation
   * @returns {Promise<Object>} A promise that resolves to both PDF buffers
   * @returns {Buffer} returns.normal - The normal PDF without highlighting
   * @returns {Buffer} returns.highlighted - The highlighted PDF with field annotations
   * @throws {Error} When PDF generation fails for either version
   * @example
   * ```typescript
   * const { normal, highlighted } = await generator.generatePdfVersions(
   *   markdownContent,
   *   './contract.pdf',
   *   { format: 'A4' }
   * );
   * // Creates: contract.normal.pdf and contract.highlighted.pdf
   * ```
   */
  async generatePdfVersions(
    content: Root | MarkdownString,
    outputPath: string,
    options: PdfGeneratorOptions = {}
  ): Promise<{
    normal: Buffer;
    highlighted: Buffer;
  }> {
    // Generate normal PDF
    const normalPath = addSuffixToFilename(outputPath, 'normal');
    const normalOptions = { ...options, includeHighlighting: false };
    const normalPdf = await this.generatePdf(content, normalPath, normalOptions);

    // Generate highlighted PDF
    const highlightedPath = addSuffixToFilename(outputPath, 'highlighted');
    const highlightedOptions = { ...options, includeHighlighting: true };
    const highlightedPdf = await this.generatePdf(content, highlightedPath, highlightedOptions);

    return {
      normal: normalPdf,
      highlighted: highlightedPdf,
    };
  }
}

/**
 * Singleton instance of PdfGenerator for convenient importing
 *
 * {PdfGenerator} pdfGenerator
 * @example
 * ```typescript
 * import { pdfGenerator } from './pdf-generator.js';
 * const pdf = await pdfGenerator.generatePdf(content, './output.pdf');
 * ```
 */
export const pdfGenerator = new PdfGenerator();

// Exported for testing - not part of public API
export { loadPuppeteer as _loadPuppeteer };
