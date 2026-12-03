import { PdfGenerator } from '../pdf-generator.js';
import { PdfTemplates } from '../pdf-templates.js';
import type { ConnectorInfo, PdfConnector, PdfOptions } from './types.js';

/** The version comes from document metadata: it is text, never markup, in the footer. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class PuppeteerConnector implements PdfConnector {
  public readonly name = 'puppeteer';

  async isAvailable(): Promise<boolean> {
    try {
      await import('puppeteer-core');
      return true;
    } catch {
      return false;
    }
  }

  async generatePdf(html: string, outputPath: string, options: PdfOptions): Promise<void> {
    const generator = new PdfGenerator({ noSandbox: options.noSandbox });
    // A version asks for the footer; without one (or a custom template) the page stays clean
    const footerTemplate =
      options.footerTemplate ??
      (options.version
        ? PdfTemplates.generateFooterTemplate(escapeHtml(options.version))
        : undefined);
    const headerTemplate =
      options.headerTemplate ??
      (options.logo
        ? PdfTemplates.generateHeaderTemplate(options.logo.toString('base64'))
        : undefined);
    await generator.generatePdfFromHtml(html, outputPath, {
      format: options.format,
      margin: options.margin,
      landscape: options.landscape,
      headerTemplate,
      footerTemplate,
      displayHeaderFooter: Boolean(headerTemplate || footerTemplate),
    });
  }

  async getInfo(): Promise<ConnectorInfo> {
    let version = 'unknown';
    try {
      const pkg = (await import('puppeteer-core/package.json', { with: { type: 'json' } })) as {
        default?: { version?: string };
      };
      version = pkg.default?.version ?? 'unknown';
    } catch {
      /* optional import - version unknown is fine */
    }

    const generator = new PdfGenerator();
    // `getChromeExecutable` is an internal method on PdfGenerator that exposes
    // the path of the Chrome Puppeteer runs. It is not part of the public
    // type, so we use a structural cast to read it without modifying PdfGenerator's
    // public surface.
    const executablePath = (
      generator as unknown as { getChromeExecutable?: () => string | null }
    ).getChromeExecutable?.();

    return {
      name: this.name,
      version,
      executablePath: executablePath ?? undefined,
    };
  }
}
