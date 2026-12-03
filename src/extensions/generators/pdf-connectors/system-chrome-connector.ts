import * as fs from 'fs';
import * as path from 'path';
import * as fsp from 'fs/promises';
import { execFile } from 'child_process';
import { pathToFileURL } from 'url';
import { withPrivateTempDir } from '../../../utils/private-temp-dir.js';
import { buildPageCss } from './page-footer.js';
import { runRenderProcess } from './run-process.js';
import { pngSize } from '../logo.js';
import { logger } from '../../../utils/logger.js';
import { resolveNoSandbox, SANDBOX_HINT } from './sandbox.js';
import type { ConnectorInfo, PdfConnector, PdfOptions } from './types.js';

function execFileAsync(
  command: string,
  args: string[]
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(command, args, (error, stdout, stderr) => {
      if (error) {
        reject(error);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

/** True when the file is a whole PDF: it starts with the header and ends with the EOF marker. */
async function isCompletePdf(file: string): Promise<boolean> {
  let handle: fsp.FileHandle | undefined;
  try {
    handle = await fsp.open(file, 'r');
    const { size } = await handle.stat();
    if (size < 16) return false;
    const head = Buffer.alloc(5);
    await handle.read(head, 0, 5, 0);
    const tailLength = Math.min(size, 1024);
    const tail = Buffer.alloc(tailLength);
    await handle.read(tail, 0, tailLength, size - tailLength);
    return head.toString('latin1') === '%PDF-' && tail.toString('latin1').includes('%%EOF');
  } catch {
    return false;
  } finally {
    await handle?.close();
  }
}

/** Whether a PDF that Chrome wrote has an image of the size of the logo. */
async function hasLogo(file: string, logo: Buffer): Promise<boolean> {
  const { width, height } = pngSize(logo);
  const image = new RegExp(
    `/Subtype\\s*/Image\\s[^>]*?/Width ${width}\\s[^>]*?/Height ${height}\\s`
  );
  return image.test(await fsp.readFile(file, 'latin1'));
}

export class SystemChromeConnector implements PdfConnector {
  public readonly name = 'system-chrome';
  private detectedExecutablePath: string | null = null;

  /**
   * @param runtimePlatform - Platform whose browser locations are searched
   * @param executablePathOverride - Browser to use instead of searching for one
   */
  constructor(
    private readonly runtimePlatform: NodeJS.Platform = process.platform,
    private readonly executablePathOverride?: string
  ) {}

  private async detectExecutablePath(): Promise<string | null> {
    if (this.executablePathOverride) {
      return this.executablePathOverride;
    }
    if (this.detectedExecutablePath) {
      return this.detectedExecutablePath;
    }

    let candidate: string | null = null;

    if (this.runtimePlatform === 'darwin') {
      // Chromium-family browsers checked in preference order: Chrome first
      // (most common), then open-source Chromium, then Edge, Brave, and Arc.
      const macCandidates = [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
        '/Applications/Arc.app/Contents/MacOS/Arc',
      ];

      candidate = macCandidates.find(entry => fs.existsSync(entry)) ?? null;
    } else if (this.runtimePlatform === 'linux') {
      for (const executable of [
        'google-chrome',
        'chromium',
        'chromium-browser',
        'microsoft-edge',
        'brave-browser',
      ]) {
        try {
          const { stdout } = await execFileAsync('which', [executable]);
          const resolved = stdout.trim();
          if (resolved) {
            candidate = resolved;
            break;
          }
        } catch {
          continue;
        }
      }
    } else if (this.runtimePlatform === 'win32') {
      const programFiles = process.env.PROGRAMFILES;
      const programFilesX86 = process.env['PROGRAMFILES(X86)'];
      const localAppData = process.env.LOCALAPPDATA;
      const windowsCandidates = [
        programFiles && path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        programFilesX86 &&
          path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        programFiles && path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        programFilesX86 &&
          path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        localAppData && path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      ].filter((entry): entry is string => Boolean(entry));

      candidate = windowsCandidates.find(entry => fs.existsSync(entry)) ?? null;
    }

    this.detectedExecutablePath = candidate;
    return candidate;
  }

  async isAvailable(): Promise<boolean> {
    return Boolean(await this.detectExecutablePath());
  }

  private withPageCss(html: string, options: PdfOptions): string {
    const pageCss = buildPageCss(options);

    if (html.includes('</head>')) {
      return html.replace('</head>', `<style>${pageCss}</style></head>`);
    }

    return `<html><head><style>${pageCss}</style></head><body>${html}</body></html>`;
  }

  async generatePdf(html: string, outputPath: string, options: PdfOptions): Promise<void> {
    const executablePath = await this.detectExecutablePath();
    if (!executablePath) {
      throw new Error('No system Chrome/Chromium/Edge/Brave/Arc executable found.');
    }

    const outputDir = path.dirname(outputPath);
    await fsp.mkdir(outputDir, { recursive: true });

    // The document and the browser profile live in a directory only this run can read.
    await withPrivateTempDir(async tempDir => {
      const tempHtmlPath = await tempDir.writeFile('input.html', this.withPageCss(html, options));

      // Chrome writes inside the private directory; only a whole PDF is copied to the target.
      const renderedPath = tempDir.resolve('output.pdf');
      const fileUrl = pathToFileURL(path.resolve(tempHtmlPath)).toString();
      const noSandbox = resolveNoSandbox(options.noSandbox);
      const args = [
        '--headless',
        '--disable-gpu',
        // Chrome's sandbox stays on unless the caller or the environment opts out
        ...(noSandbox ? ['--no-sandbox'] : []),
        // A profile of its own keeps concurrent runs from handing the job to one another's browser
        `--user-data-dir=${tempDir.resolve('profile')}`,
        // No browser header or footer (date, title, file:// path). The old spelling is for old Chrome.
        '--no-pdf-header-footer',
        '--print-to-pdf-no-header',
        `--print-to-pdf=${renderedPath}`,
        fileUrl,
      ];

      try {
        await runRenderProcess(executablePath, args, {
          label: 'System chrome print-to-pdf',
          timeoutMs: options.timeoutMs,
        });
      } catch (error) {
        // Chrome can exit non-zero (or linger until the timeout) after the PDF is whole on
        // disk. A complete file is the result that counts; anything else is the failure.
        if (!(await isCompletePdf(renderedPath))) {
          // Chrome's own output is not captured, so a failed start is explained here
          if (!noSandbox && error instanceof Error && /exited with code/.test(error.message)) {
            throw new Error(`${error.message}. ${SANDBOX_HINT}`);
          }
          throw error;
        }
        logger.warn('System chrome reported an error but wrote a complete PDF; keeping it', {
          error: error instanceof Error ? error.message : String(error),
        });
      }

      if (!(await isCompletePdf(renderedPath))) {
        throw new Error('System chrome print-to-pdf finished without writing a PDF.');
      }
      // Chrome before 131 does not print the margin boxes of a page
      if (options.logo && !(await hasLogo(renderedPath, options.logo))) {
        logger.warn(
          'The logo is not in the PDF: the system-chrome connector needs Chrome 131 or later. Use --pdf-connector puppeteer'
        );
      }
      await fsp.copyFile(renderedPath, path.resolve(outputPath));
    });
  }

  async getInfo(): Promise<ConnectorInfo> {
    const executablePath = await this.detectExecutablePath();
    if (!executablePath) {
      return {
        name: this.name,
        version: 'not-installed',
      };
    }

    try {
      const { stdout, stderr } = await execFileAsync(executablePath, ['--version']);
      const version = (stdout || stderr).trim() || 'unknown';
      return {
        name: this.name,
        version,
        executablePath,
      };
    } catch {
      return {
        name: this.name,
        version: 'unknown',
        executablePath,
      };
    }
  }
}
