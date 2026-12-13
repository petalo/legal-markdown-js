/**
 * @fileoverview Comprehensive tests for PDF Generator
 *
 * This file provides CRITICAL test coverage for pdf-generator.ts, which is
 * essential for v4.0 as it handles all PDF output generation.
 *
 * Test Coverage:
 * - PdfGenerator class instantiation and configuration
 * - Chrome executable detection (system, puppeteer, cache)
 * - PDF generation from markdown content
 * - PDF generation from pre-generated HTML
 * - Dual PDF generation (normal + highlighted versions)
 * - Page format and layout configuration
 * - Margin configuration
 * - Header/footer templates
 * - Temporary file management
 * - Error handling (browser launch, file system, processing)
 * - Puppeteer options configuration
 * - Logo detection integration (tested separately in pdf-logo-detection.unit.test.ts)
 */

import { describe, it, expect, beforeEach, vi, afterEach, MockedObject } from 'vitest';
import {
  PdfGenerator,
  pdfGenerator,
  PdfGeneratorOptions,
} from '../../../../src/extensions/generators/pdf-generator';
import * as fs from 'fs/promises';
import * as fsSync from 'fs';
import * as path from 'path';
import * as os from 'os';
import { spawn } from 'child_process';
import { asMarkdown } from '../../../../src/types/content-formats';

// The generator no longer installs a browser (F29). The spawner is still faked
// so a regression cannot reach the real one, and the home directory is private.
const { fakeHome } = vi.hoisted(() => ({
  fakeHome: `${process.env.TMPDIR ?? '/tmp'}/legalmd-pdf-test-home-not-created`,
}));
vi.mock('child_process', async importOriginal => {
  const actual = await importOriginal<typeof import('child_process')>();
  const { EventEmitter: Emitter } = await import('events');
  return {
    ...actual,
    spawn: vi.fn(() => {
      const child = new Emitter() as any;
      child.kill = vi.fn();
      setImmediate(() => child.emit('close', 0));
      return child;
    }),
  };
});
vi.mock('os', async importOriginal => {
  const actual = await importOriginal<typeof import('os')>();
  return { ...actual, default: { ...actual, homedir: () => fakeHome }, homedir: () => fakeHome };
});

// Mock all external dependencies
vi.mock('puppeteer-core', () => ({ launch: vi.fn() }), { virtual: true });
vi.mock('fs/promises');
vi.mock('fs');
vi.mock('../../utils/logger', () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

// Mock html-generator
vi.mock('../../../../src/extensions/generators/html-generator', () => ({
  htmlGenerator: {
    generateHtml: vi.fn().mockResolvedValue('<html><body><h1>Test</h1></body></html>'),
  },
}));

let mockedPuppeteer: MockedObject<typeof import('puppeteer-core')>;
const mockedFs = fs as MockedObject<typeof fs>;
const mockedFsSync = fsSync as MockedObject<typeof fsSync>;
const PRIVATE_DIR = '/tmp/legal-md-render-unit';
const SLOW_TIMEOUT = process.env.CI ? 60_000 : 30_000;

describe('PdfGenerator', () => {
  // CI sets LEGAL_MD_NO_SANDBOX for the whole run; these tests decide it themselves
  const originalNoSandbox = process.env.LEGAL_MD_NO_SANDBOX;
  beforeEach(() => {
    delete process.env.LEGAL_MD_NO_SANDBOX;
  });
  afterEach(() => {
    if (originalNoSandbox === undefined) delete process.env.LEGAL_MD_NO_SANDBOX;
    else process.env.LEGAL_MD_NO_SANDBOX = originalNoSandbox;
  });

  let generator: PdfGenerator;
  let mockPage: any;
  let mockBrowser: any;

  beforeEach(async () => {
    mockedPuppeteer = (await import('puppeteer-core')) as MockedObject<
      typeof import('puppeteer-core')
    >;

    // Reset all mocks
    vi.clearAllMocks();

    // Restore html-generator mock after clearAllMocks (vitest v4 clearAllMocks also
    // clears mock implementations, not just call history)
    const { htmlGenerator } = await import('../../../../src/extensions/generators/html-generator');
    vi.mocked(htmlGenerator.generateHtml).mockResolvedValue(
      '<html><body><h1>Test</h1></body></html>'
    );

    // Setup mock page
    mockPage = {
      goto: vi.fn().mockResolvedValue(undefined),
      pdf: vi.fn().mockResolvedValue(Buffer.from('mock-pdf-content')),
    };

    // Setup mock browser
    mockBrowser = {
      newPage: vi.fn().mockResolvedValue(mockPage),
      close: vi.fn().mockResolvedValue(undefined),
    };

    // Mock Puppeteer launch to return mock browser
    mockedPuppeteer.launch = vi.fn().mockResolvedValue(mockBrowser as any);

    // Mock file system operations
    mockedFs.mkdir = vi.fn().mockResolvedValue(undefined);
    mockedFs.writeFile = vi.fn().mockResolvedValue(undefined);
    mockedFs.unlink = vi.fn().mockResolvedValue(undefined);
    // Private per-run temp directory (src/utils/private-temp-dir.ts)
    mockedFs.mkdtemp = vi.fn().mockResolvedValue(PRIVATE_DIR);
    mockedFs.chmod = vi.fn().mockResolvedValue(undefined);
    mockedFs.rm = vi.fn().mockResolvedValue(undefined);
    mockedFs.readFile = vi.fn().mockResolvedValue('<html><body>Test</body></html>');
    mockedFs.stat = vi.fn().mockResolvedValue({ size: 1000 } as any);

    // Mock sync fs operations
    mockedFsSync.existsSync = vi.fn().mockReturnValue(false);
    mockedFsSync.readdirSync = vi.fn().mockReturnValue([]);

    // Create generator instance
    generator = new PdfGenerator();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ==========================================================================
  // CONSTRUCTOR AND INITIALIZATION
  // ==========================================================================

  describe('Constructor', () => {
    it('should create PdfGenerator instance with default options', () => {
      const gen = new PdfGenerator();
      expect(gen).toBeInstanceOf(PdfGenerator);
    });

    it('should configure puppeteer with headless mode', () => {
      const gen = new PdfGenerator();
      const options = (gen as any).puppeteerOptions;
      expect(options.headless).toBe(true);
    });

    it('should keep the Chrome sandbox on by default (F26 S2 point 3)', () => {
      const gen = new PdfGenerator();
      const options = (gen as any).puppeteerOptions;
      expect(options.args).not.toContain('--no-sandbox');
      expect(options.args).not.toContain('--disable-setuid-sandbox');
      expect(options.args).toContain('--disable-dev-shm-usage');
    });

    it('launches a multi-process Chrome, which the sandbox and Chrome 158 need (T76)', () => {
      for (const noSandbox of [false, true]) {
        const options = (new PdfGenerator({ noSandbox }) as any).puppeteerOptions;
        expect(options.args).not.toContain('--no-zygote');
        expect(options.args).not.toContain('--single-process');
      }
    });

    it('should turn the sandbox off only when LEGAL_MD_NO_SANDBOX is set (F26 S2 point 3)', () => {
      const previous = process.env.LEGAL_MD_NO_SANDBOX;
      process.env.LEGAL_MD_NO_SANDBOX = '1';
      try {
        const options = (new PdfGenerator() as any).puppeteerOptions;
        expect(options.args).toContain('--no-sandbox');
        expect(options.args).toContain('--disable-setuid-sandbox');
      } finally {
        if (previous === undefined) delete process.env.LEGAL_MD_NO_SANDBOX;
        else process.env.LEGAL_MD_NO_SANDBOX = previous;
      }
    });

    it('should turn the sandbox off when the caller passes noSandbox (F26 S2 point 3)', () => {
      const options = (new PdfGenerator({ noSandbox: true }) as any).puppeteerOptions;
      expect(options.args).toContain('--no-sandbox');
    });

    it('should configure puppeteer with timeout', () => {
      const gen = new PdfGenerator();
      const options = (gen as any).puppeteerOptions;
      expect(options.timeout).toBe(60000);
    });

    it('should attempt to find Chrome executable', () => {
      const gen = new PdfGenerator();
      const options = (gen as any).puppeteerOptions;
      // executablePath may be set if Chrome is found, or undefined if not
      // Just check that puppeteerOptions exists and is configured
      expect(options).toBeDefined();
      expect(options.args).toBeDefined();
    });
  });

  // ==========================================================================
  // CHROME EXECUTABLE DETECTION
  // ==========================================================================

  describe('Chrome Executable Detection', () => {
    it('should detect system Chrome on macOS', () => {
      const originalPlatform = process.platform;
      Object.defineProperty(process, 'platform', { value: 'darwin' });

      mockedFsSync.existsSync = vi.fn().mockImplementation((path: string) => {
        return path.includes('Google Chrome.app');
      });

      const gen = new PdfGenerator();
      const chromePath = (gen as any).getSystemChromeExecutable();

      expect(chromePath).toContain('Google Chrome');
      Object.defineProperty(process, 'platform', { value: originalPlatform });
    });

    it('should detect system Chrome on Linux', () => {
      const originalPlatform = process.platform;
      Object.defineProperty(process, 'platform', { value: 'linux' });

      mockedFsSync.existsSync = vi.fn().mockImplementation((path: string) => {
        return path === '/usr/bin/google-chrome';
      });

      const gen = new PdfGenerator();
      const chromePath = (gen as any).getSystemChromeExecutable();

      expect(chromePath).toBe('/usr/bin/google-chrome');
      Object.defineProperty(process, 'platform', { value: originalPlatform });
    });

    it('should detect system Chrome on Windows', () => {
      const originalPlatform = process.platform;
      Object.defineProperty(process, 'platform', { value: 'win32' });

      mockedFsSync.existsSync = vi.fn().mockImplementation((path: string) => {
        return path.includes('Google\\Chrome\\Application\\chrome.exe');
      });

      const gen = new PdfGenerator();
      const chromePath = (gen as any).getSystemChromeExecutable();

      expect(chromePath).toContain('chrome.exe');
      Object.defineProperty(process, 'platform', { value: originalPlatform });
    });

    it('should return null when no system Chrome found', () => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(false);

      const gen = new PdfGenerator();
      const chromePath = (gen as any).getSystemChromeExecutable();

      expect(chromePath).toBeNull();
    });

    it('should check puppeteer cache for Chrome', () => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(true);
      mockedFsSync.readdirSync = vi.fn().mockReturnValue(['chrome']);

      const gen = new PdfGenerator();
      const cachePath = (gen as any).getAvailablePuppeteerCache();

      expect(cachePath).toBeTruthy();
    });

    it.each([
      ['darwin', 'mac_arm', 'chrome-mac-arm64/Google Chrome for Testing.app'],
      ['darwin', 'mac', 'chrome-mac-x64/Google Chrome for Testing.app'],
      ['linux', 'linux', 'chrome-linux64/chrome'],
      ['linux', 'linux_arm', 'chrome-linux-arm64/chrome'],
    ])('finds the newest Chrome of install-browser on %s (%s)', (platform, prefix, executable) => {
      const originalPlatform = process.platform;
      const originalCache = process.env.PUPPETEER_CACHE_DIR;
      Object.defineProperty(process, 'platform', { value: platform });
      process.env.PUPPETEER_CACHE_DIR = '/custom/cache';
      const versions = ['99.0.1.1', '158.0.8127.88', '158.0.8127.9'].map(v => `${prefix}-${v}`);
      mockedFsSync.existsSync = vi
        .fn()
        .mockImplementation((p: string) => p.startsWith('/custom/cache'));
      mockedFsSync.readdirSync = vi
        .fn()
        .mockImplementation((p: string) => (p === '/custom/cache' ? ['chrome'] : versions));
      try {
        expect((new PdfGenerator() as any).getChromeExecutable()).toContain(
          `/custom/cache/chrome/${prefix}-158.0.8127.88/${executable}`
        );
      } finally {
        Object.defineProperty(process, 'platform', { value: originalPlatform });
        if (originalCache === undefined) delete process.env.PUPPETEER_CACHE_DIR;
        else process.env.PUPPETEER_CACHE_DIR = originalCache;
      }
    });

    it('takes the browser of PUPPETEER_EXECUTABLE_PATH when there is no system one', () => {
      const original = process.env.PUPPETEER_EXECUTABLE_PATH;
      process.env.PUPPETEER_EXECUTABLE_PATH = '/opt/my-chrome';
      mockedFsSync.existsSync = vi.fn().mockImplementation((p: string) => p === '/opt/my-chrome');
      try {
        expect((new PdfGenerator() as any).getChromeExecutable()).toBe('/opt/my-chrome');
      } finally {
        if (original === undefined) delete process.env.PUPPETEER_EXECUTABLE_PATH;
        else process.env.PUPPETEER_EXECUTABLE_PATH = original;
      }
    });

    it('should use global cache as default', () => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(false);

      const gen = new PdfGenerator();
      const cachePath = (gen as any).getAvailablePuppeteerCache();

      expect(cachePath).toContain('.cache/puppeteer-global');
    });

    it('should detect if chromium cache exists', () => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(true);
      mockedFsSync.readdirSync = vi.fn().mockReturnValue(['chrome-version']);

      const gen = new PdfGenerator();
      const hasCache = (gen as any).hasChromiumCache();

      expect(hasCache).toBe(true);
    });

    it('should return false when no chromium cache exists', () => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(false);

      const gen = new PdfGenerator();
      const hasCache = (gen as any).hasChromiumCache();

      expect(hasCache).toBe(false);
    });
  });

  // ==========================================================================
  // PDF GENERATION FROM MARKDOWN
  // ==========================================================================

  describe('generatePdf', () => {
    const markdown = asMarkdown('# Test Document\n\nTest content');
    const outputPath = '/tmp/test-output.pdf';

    beforeEach(() => {
      // Mock Chrome as available
      mockedFsSync.existsSync = vi.fn().mockReturnValue(true);
      mockedFsSync.readdirSync = vi.fn().mockReturnValue(['chrome-cache']);
    });

    it('should generate PDF from markdown content', async () => {
      const result = await generator.generatePdf(markdown, outputPath);

      expect(result).toBeInstanceOf(Buffer);
      expect(result.toString()).toBe('mock-pdf-content');
    });

    it('should create temporary HTML file in a private directory, not in the cwd', async () => {
      await generator.generatePdf(markdown, outputPath);

      expect(mockedFs.mkdtemp).toHaveBeenCalledWith(path.join(os.tmpdir(), 'legal-md-render-'));
      expect(mockedFs.writeFile).toHaveBeenCalledWith(
        path.join(PRIVATE_DIR, 'document.html'),
        expect.any(String),
        { mode: 0o600 }
      );
      expect(mockedFs.mkdir).not.toHaveBeenCalledWith(
        expect.stringContaining('.temp'),
        expect.anything()
      );
    });

    it('should launch puppeteer browser', async () => {
      await generator.generatePdf(markdown, outputPath);

      expect(mockedPuppeteer.launch).toHaveBeenCalledWith(
        expect.objectContaining({
          headless: true,
          timeout: 60000,
        })
      );
    });

    it('should load HTML in browser page', async () => {
      await generator.generatePdf(markdown, outputPath);

      expect(mockPage.goto).toHaveBeenCalledWith(
        expect.stringContaining('file://'),
        expect.objectContaining({
          waitUntil: ['load', 'networkidle0'],
          timeout: 30000,
        })
      );
    });

    it('should generate PDF with default A4 format', async () => {
      await generator.generatePdf(markdown, outputPath);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          format: 'A4',
          path: outputPath,
        })
      );
    });

    it('should generate PDF with custom format', async () => {
      await generator.generatePdf(markdown, outputPath, { format: 'Letter' });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          format: 'Letter',
        })
      );
    });

    it('should generate PDF with landscape orientation', async () => {
      await generator.generatePdf(markdown, outputPath, { landscape: true });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          landscape: true,
        })
      );
    });

    it('should generate PDF with custom margins', async () => {
      const margins = {
        top: '2cm',
        right: '1.5cm',
        bottom: '2cm',
        left: '1.5cm',
      };

      await generator.generatePdf(markdown, outputPath, { margin: margins });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          margin: margins,
        })
      );
    });

    it('should generate PDF with default margins', async () => {
      await generator.generatePdf(markdown, outputPath);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          margin: expect.any(Object),
        })
      );
    });

    it('should enable print background by default', async () => {
      await generator.generatePdf(markdown, outputPath);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          printBackground: true,
        })
      );
    });

    it('should disable print background when specified', async () => {
      await generator.generatePdf(markdown, outputPath, { printBackground: false });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          printBackground: false,
        })
      );
    });

    it('should create output directory if it does not exist', async () => {
      const deepPath = '/tmp/deep/nested/path/output.pdf';
      await generator.generatePdf(markdown, deepPath);

      expect(mockedFs.mkdir).toHaveBeenCalledWith(path.dirname(deepPath), { recursive: true });
    });

    it('should write PDF file to disk', async () => {
      await generator.generatePdf(markdown, outputPath);

      // Verify that writeFile was called at least once
      // (it's called for temp HTML and for PDF output)
      expect(mockedFs.writeFile).toHaveBeenCalled();

      // Check that at least one call was for a PDF (Buffer)
      const calls = (mockedFs.writeFile as any).mock.calls;
      const pdfCall = calls.find((call: any[]) => Buffer.isBuffer(call[1]));
      expect(pdfCall).toBeDefined();
    });

    it('should cleanup temporary HTML file', async () => {
      await generator.generatePdf(markdown, outputPath);

      expect(mockedFs.rm).toHaveBeenCalledWith(PRIVATE_DIR, { recursive: true, force: true });
    });

    it('should close browser after generation', async () => {
      await generator.generatePdf(markdown, outputPath);

      expect(mockBrowser.close).toHaveBeenCalled();
    });

    it('should cleanup on error', async () => {
      mockPage.pdf = vi.fn().mockRejectedValue(new Error('PDF generation failed'));

      await expect(generator.generatePdf(markdown, outputPath)).rejects.toThrow();

      expect(mockBrowser.close).toHaveBeenCalled();
      expect(mockedFs.rm).toHaveBeenCalledWith(PRIVATE_DIR, { recursive: true, force: true });
    });

    it('should throw error when browser launch fails', async () => {
      mockedPuppeteer.launch = vi.fn().mockRejectedValue(new Error('Browser launch failed'));

      await expect(generator.generatePdf(markdown, outputPath)).rejects.toThrow(
        'Failed to generate PDF'
      );
    });

    it('should never install a browser or touch the home directory in unit tests', async () => {
      mockedPuppeteer.launch = vi.fn().mockRejectedValue(new Error('Chrome not found'));

      await expect(generator.generatePdf(markdown, outputPath)).rejects.toThrow();

      // Nothing is spawned at all: generating a PDF never installs a browser (F29)
      expect(spawn).not.toHaveBeenCalled();
      expect(os.homedir()).toBe(fakeHome);
    });

    it('should name the three ways out and spawn nothing when no browser exists (F29)', async () => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(false);
      mockedFsSync.readdirSync = vi.fn().mockReturnValue([]);
      vi.mocked(spawn).mockClear();

      const failure = await generator.generatePdf(markdown, outputPath).then(
        () => null,
        (error: Error) => error
      );

      expect(failure).not.toBeNull();
      expect(failure!.message).toContain('legal-md install-browser');
      expect(failure!.message).toMatch(/Chrome|Chromium/);
      expect(failure!.message).toContain('weasyprint');
      expect(spawn).not.toHaveBeenCalled();
    });

    it(
      'should provide helpful error message on macOS',
      async () => {
        const originalPlatform = process.platform;
        Object.defineProperty(process, 'platform', { value: 'darwin' });

        // A browser is present but fails to start
        mockedPuppeteer.launch = vi.fn().mockRejectedValue(new Error('Chrome crashed'));
        mockedFsSync.existsSync = vi.fn().mockReturnValue(true);
        mockedFsSync.readdirSync = vi.fn().mockReturnValue([]);

        const failure = await generator.generatePdf(markdown, outputPath).then(
          () => null,
          (error: Error) => error
        );
        expect(failure?.message).toMatch(/macOS/);
        expect(failure?.message).toContain('legal-md install-browser');
        expect(failure?.message).toContain('--no-sandbox');

        Object.defineProperty(process, 'platform', { value: originalPlatform });
      },
      SLOW_TIMEOUT
    );
  });

  // ==========================================================================
  // PDF GENERATION FROM HTML
  // ==========================================================================

  describe('generatePdfFromHtml', () => {
    const htmlContent = '<html><body><h1>Test</h1><p>Content</p></body></html>';
    const outputPath = '/tmp/test-from-html.pdf';

    beforeEach(() => {
      // Mock Chrome as available
      mockedFsSync.existsSync = vi.fn().mockReturnValue(true);
      mockedFsSync.readdirSync = vi.fn().mockReturnValue(['chrome-cache']);
    });

    it('should generate PDF from HTML content', async () => {
      const result = await generator.generatePdfFromHtml(htmlContent, outputPath);

      expect(result).toBeInstanceOf(Buffer);
      expect(result.toString()).toBe('mock-pdf-content');
    });

    it('should create temporary HTML file from provided HTML', async () => {
      await generator.generatePdfFromHtml(htmlContent, outputPath);

      expect(mockedFs.writeFile).toHaveBeenCalledWith(
        path.join(PRIVATE_DIR, 'document.html'),
        expect.stringContaining(htmlContent.trim()),
        { mode: 0o600 }
      );
    });

    it('should launch puppeteer browser', async () => {
      await generator.generatePdfFromHtml(htmlContent, outputPath);

      expect(mockedPuppeteer.launch).toHaveBeenCalled();
    });

    it('should load HTML in browser', async () => {
      await generator.generatePdfFromHtml(htmlContent, outputPath);

      expect(mockPage.goto).toHaveBeenCalledWith(
        expect.stringContaining('file://'),
        expect.any(Object)
      );
    });

    it('should create output directory before PDF generation', async () => {
      await generator.generatePdfFromHtml(htmlContent, outputPath);

      const callOrder = mockedFs.mkdir.mock.invocationCallOrder;
      const pdfCallOrder = mockPage.pdf.mock.invocationCallOrder;

      expect(callOrder[callOrder.length - 1]).toBeLessThan(pdfCallOrder[0]);
    });

    it('should generate PDF with specified format', async () => {
      await generator.generatePdfFromHtml(htmlContent, outputPath, { format: 'Legal' });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          format: 'Legal',
        })
      );
    });

    it('should cleanup temporary HTML file', async () => {
      await generator.generatePdfFromHtml(htmlContent, outputPath);

      expect(mockedFs.rm).toHaveBeenCalledWith(PRIVATE_DIR, { recursive: true, force: true });
    });

    it('should close browser after generation', async () => {
      await generator.generatePdfFromHtml(htmlContent, outputPath);

      expect(mockBrowser.close).toHaveBeenCalled();
    });

    it('should cleanup on error', async () => {
      mockPage.pdf = vi.fn().mockRejectedValue(new Error('PDF failed'));

      await expect(generator.generatePdfFromHtml(htmlContent, outputPath)).rejects.toThrow();

      expect(mockBrowser.close).toHaveBeenCalled();
      expect(mockedFs.rm).toHaveBeenCalledWith(PRIVATE_DIR, { recursive: true, force: true });
    });
  });

  // ==========================================================================
  // DUAL PDF GENERATION (NORMAL + HIGHLIGHTED)
  // ==========================================================================

  describe('generatePdfVersions', () => {
    const markdown = asMarkdown('# Contract\n\n{{client_name}} agrees to pay {{amount}}.');
    const outputPath = '/tmp/contract.pdf';

    beforeEach(() => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(true);
      mockedFsSync.readdirSync = vi.fn().mockReturnValue(['chrome-cache']);
    });

    it('should generate both normal and highlighted PDFs', async () => {
      const result = await generator.generatePdfVersions(markdown, outputPath);

      expect(result).toHaveProperty('normal');
      expect(result).toHaveProperty('highlighted');
      expect(result.normal).toBeInstanceOf(Buffer);
      expect(result.highlighted).toBeInstanceOf(Buffer);
    });

    it('should call generatePdf twice', async () => {
      const spy = vi.spyOn(generator, 'generatePdf');

      await generator.generatePdfVersions(markdown, outputPath);

      expect(spy).toHaveBeenCalledTimes(2);
    });

    it('should generate normal PDF without highlighting', async () => {
      const spy = vi.spyOn(generator, 'generatePdf');

      await generator.generatePdfVersions(markdown, outputPath);

      expect(spy).toHaveBeenCalledWith(
        markdown,
        expect.stringContaining('.normal.pdf'),
        expect.objectContaining({
          includeHighlighting: false,
        })
      );
    });

    it('should generate highlighted PDF with highlighting', async () => {
      const spy = vi.spyOn(generator, 'generatePdf');

      await generator.generatePdfVersions(markdown, outputPath);

      expect(spy).toHaveBeenCalledWith(
        markdown,
        expect.stringContaining('.highlighted.pdf'),
        expect.objectContaining({
          includeHighlighting: true,
        })
      );
    });

    it('should use correct output paths', async () => {
      const spy = vi.spyOn(generator, 'generatePdf');

      await generator.generatePdfVersions(markdown, '/tmp/document.pdf');

      expect(spy).toHaveBeenCalledWith(
        expect.anything(),
        '/tmp/document.normal.pdf',
        expect.anything()
      );
      expect(spy).toHaveBeenCalledWith(
        expect.anything(),
        '/tmp/document.highlighted.pdf',
        expect.anything()
      );
    });

    it('should pass through other options to both PDFs', async () => {
      const spy = vi.spyOn(generator, 'generatePdf');
      const options: PdfGeneratorOptions = {
        format: 'Letter',
        landscape: true,
        margin: { top: '2cm', bottom: '2cm' },
      };

      await generator.generatePdfVersions(markdown, outputPath, options);

      expect(spy).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.objectContaining({
          format: 'Letter',
          landscape: true,
          margin: { top: '2cm', bottom: '2cm' },
        })
      );
    });
  });

  // ==========================================================================
  // HEADER AND FOOTER TEMPLATES
  // ==========================================================================

  describe('Header and Footer Templates', () => {
    const markdown = asMarkdown('# Test');
    const outputPath = '/tmp/test.pdf';

    beforeEach(() => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(true);
      mockedFsSync.readdirSync = vi.fn().mockReturnValue(['chrome-cache']);
    });

    it('should use custom header template when provided', async () => {
      const headerTemplate = '<div>Custom Header</div>';

      await generator.generatePdf(markdown, outputPath, { headerTemplate });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          headerTemplate,
        })
      );
    });

    it('should use custom footer template when provided', async () => {
      const footerTemplate = '<div>Custom Footer</div>';

      await generator.generatePdf(markdown, outputPath, { footerTemplate });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          footerTemplate,
        })
      );
    });

    it('should enable displayHeaderFooter when templates provided', async () => {
      await generator.generatePdf(markdown, outputPath, {
        headerTemplate: '<div>Header</div>',
        footerTemplate: '<div>Footer</div>',
        displayHeaderFooter: true,
      });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          displayHeaderFooter: true,
        })
      );
    });

    it('should auto-generate header/footer without manual templates', async () => {
      await generator.generatePdf(markdown, outputPath);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          displayHeaderFooter: true,
          headerTemplate: expect.any(String),
          footerTemplate: expect.any(String),
        })
      );
    });

    it('should increase margins when auto-generating header/footer', async () => {
      await generator.generatePdf(markdown, outputPath);

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          margin: {
            top: '3cm',
            right: '1cm',
            bottom: '3cm',
            left: '1cm',
          },
        })
      );
    });
  });

  // ==========================================================================
  // ERROR HANDLING
  // ==========================================================================

  describe('Error Handling', () => {
    const markdown = asMarkdown('# Test');
    const outputPath = '/tmp/test.pdf';

    beforeEach(() => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(true);
      mockedFsSync.readdirSync = vi.fn().mockReturnValue(['chrome-cache']);
    });

    it('should throw error when HTML generation fails', async () => {
      const { htmlGenerator } =
        await import('../../../../src/extensions/generators/html-generator');
      vi.mocked(htmlGenerator.generateHtml).mockRejectedValue(new Error('HTML gen failed'));

      await expect(generator.generatePdf(markdown, outputPath)).rejects.toThrow(
        'Failed to generate PDF'
      );
    });

    it('should throw error when browser fails to launch', async () => {
      mockedPuppeteer.launch = vi.fn().mockRejectedValue(new Error('Launch failed'));

      await expect(generator.generatePdf(markdown, outputPath)).rejects.toThrow();
    });

    it('should throw error when page navigation fails', async () => {
      mockPage.goto = vi.fn().mockRejectedValue(new Error('Navigation failed'));

      await expect(generator.generatePdf(markdown, outputPath)).rejects.toThrow(
        'Failed to generate PDF'
      );
    });

    it('should throw error when PDF generation fails', async () => {
      mockPage.pdf = vi.fn().mockRejectedValue(new Error('PDF generation failed'));

      await expect(generator.generatePdf(markdown, outputPath)).rejects.toThrow(
        'Failed to generate PDF'
      );
    });

    it('should handle temporary file creation errors', async () => {
      mockedFs.writeFile = vi.fn().mockRejectedValue(new Error('Write failed'));

      await expect(generator.generatePdf(markdown, outputPath)).rejects.toThrow();
    });

    it('should continue despite cleanup errors', async () => {
      mockedFs.rm = vi.fn().mockRejectedValue(new Error('Remove failed'));

      const result = await generator.generatePdf(markdown, outputPath);

      expect(result).toBeInstanceOf(Buffer);
      // Should not throw despite the failed removal
    });
  });

  // ==========================================================================
  // SINGLETON INSTANCE
  // ==========================================================================

  describe('Singleton Instance', () => {
    it('should export singleton pdfGenerator instance', () => {
      expect(pdfGenerator).toBeInstanceOf(PdfGenerator);
    });

    it('should allow using singleton for PDF generation', async () => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(true);
      mockedFsSync.readdirSync = vi.fn().mockReturnValue(['chrome-cache']);

      const result = await pdfGenerator.generatePdf(
        asMarkdown('# Test'),
        '/tmp/singleton-test.pdf'
      );

      expect(result).toBeInstanceOf(Buffer);
    });
  });

  // ==========================================================================
  // INTEGRATION WITH OPTIONS
  // ==========================================================================

  describe('Options Integration', () => {
    const markdown = asMarkdown('# Test');
    const outputPath = '/tmp/test.pdf';

    beforeEach(() => {
      mockedFsSync.existsSync = vi.fn().mockReturnValue(true);
      mockedFsSync.readdirSync = vi.fn().mockReturnValue(['chrome-cache']);
    });

    it('should pass all HtmlGeneratorOptions to HTML generator', async () => {
      const { htmlGenerator } =
        await import('../../../../src/extensions/generators/html-generator');
      const options: PdfGeneratorOptions = {
        cssPath: './styles/custom.css',
        includeHighlighting: true,
      };

      await generator.generatePdf(markdown, outputPath, options);

      expect(htmlGenerator.generateHtml).toHaveBeenCalledWith(
        markdown,
        expect.objectContaining({
          cssPath: './styles/custom.css',
          includeHighlighting: true,
        })
      );
    });

    it('should handle preferCSSPageSize option', async () => {
      await generator.generatePdf(markdown, outputPath, { preferCSSPageSize: true });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          preferCSSPageSize: true,
        })
      );
    });

    it('should use version in footer when provided', async () => {
      await generator.generatePdf(markdown, outputPath, { version: 'v1.2.3' });

      expect(mockPage.pdf).toHaveBeenCalledWith(
        expect.objectContaining({
          footerTemplate: expect.stringContaining('v1.2.3'),
        })
      );
    });
  });
});
