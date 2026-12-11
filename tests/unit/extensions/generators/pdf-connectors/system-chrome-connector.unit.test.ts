const mockFs = vi.hoisted(() => ({
  existsSync: vi.fn(),
}));

const mockFsp = vi.hoisted(() => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  writeFile: vi.fn().mockResolvedValue(undefined),
  unlink: vi.fn().mockResolvedValue(undefined),
  mkdtemp: vi.fn().mockResolvedValue('/tmp/legal-md-render-unit'),
  chmod: vi.fn().mockResolvedValue(undefined),
  rm: vi.fn().mockResolvedValue(undefined),
  copyFile: vi.fn().mockResolvedValue(undefined),
  open: vi.fn(),
}));

/** A file handle onto a whole PDF, as the connector reads it to judge the run. */
function wholePdfHandle() {
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'latin1');
  return {
    stat: async () => ({ size: pdf.length }),
    read: async (target: Buffer, offset: number, length: number, position: number) => {
      pdf.copy(target, offset, position, position + length);
      return { bytesRead: length };
    },
    close: async () => undefined,
  };
}

const mockExecFile = vi.hoisted(() => vi.fn());
const mockSpawn = vi.hoisted(() => vi.fn());

vi.mock('fs', () => ({ ...mockFs, default: mockFs }));
vi.mock('fs/promises', () => ({ ...mockFsp, default: mockFsp }));
vi.mock('child_process', () => ({
  execFile: mockExecFile,
  spawn: mockSpawn,
}));

import { SystemChromeConnector } from '../../../../../src/extensions/generators/pdf-connectors/system-chrome-connector';
import type { PdfOptions } from '../../../../../src/extensions/generators/pdf-connectors/types';

const DEFAULT_PDF_OPTIONS: PdfOptions = {
  format: 'Letter',
  landscape: false,
  margin: { top: '1in', right: '1in', bottom: '1in', left: '1in' },
};

describe('SystemChromeConnector', () => {
  // CI sets LEGAL_MD_NO_SANDBOX for the whole run; these tests decide it themselves
  const originalNoSandbox = process.env.LEGAL_MD_NO_SANDBOX;
  beforeEach(() => {
    delete process.env.LEGAL_MD_NO_SANDBOX;
  });
  afterEach(() => {
    if (originalNoSandbox === undefined) delete process.env.LEGAL_MD_NO_SANDBOX;
    else process.env.LEGAL_MD_NO_SANDBOX = originalNoSandbox;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockFsp.open.mockImplementation(async () => wholePdfHandle());
  });

  // ---------------------------------------------------------------------------
  // detectExecutablePath (via isAvailable)
  // ---------------------------------------------------------------------------
  describe('detectExecutablePath via isAvailable()', () => {
    it('macOS: returns true when Chrome exists at expected path', async () => {
      mockFs.existsSync.mockImplementation(
        (p: string) =>
          p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );

      const connector = new SystemChromeConnector('darwin');
      await expect(connector.isAvailable()).resolves.toBe(true);
    });

    it('macOS: returns false when no browser found', async () => {
      mockFs.existsSync.mockReturnValue(false);

      const connector = new SystemChromeConnector('darwin');
      await expect(connector.isAvailable()).resolves.toBe(false);
    });

    it('macOS: prefers Chrome over later candidates', async () => {
      mockFs.existsSync.mockImplementation(
        (p: string) =>
          p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ||
          p === '/Applications/Arc.app/Contents/MacOS/Arc'
      );

      const connector = new SystemChromeConnector('darwin');
      await expect(connector.isAvailable()).resolves.toBe(true);

      // Verify via getInfo that Chrome was picked, not Arc
      mockExecFile.mockImplementation(
        (_cmd: string, _args: string[], cb: Function) => {
          cb(null, 'Google Chrome 125.0\n', '');
        }
      );
      const info = await connector.getInfo();
      expect(info.executablePath).toBe(
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );
    });

    it('linux: returns true when `which google-chrome` succeeds', async () => {
      mockExecFile.mockImplementation(
        (command: string, args: string[], cb: Function) => {
          if (command === 'which' && args[0] === 'google-chrome') {
            cb(null, '/usr/bin/google-chrome\n', '');
            return;
          }
          cb(new Error('not found'), '', '');
        }
      );

      const connector = new SystemChromeConnector('linux');
      await expect(connector.isAvailable()).resolves.toBe(true);
    });

    it('linux: returns false when all `which` calls fail', async () => {
      mockExecFile.mockImplementation(
        (_command: string, _args: string[], cb: Function) => {
          cb(new Error('not found'), '', '');
        }
      );

      const connector = new SystemChromeConnector('linux');
      await expect(connector.isAvailable()).resolves.toBe(false);
    });

    it('caches result on subsequent calls', async () => {
      mockFs.existsSync.mockImplementation(
        (p: string) =>
          p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );

      const connector = new SystemChromeConnector('darwin');
      await connector.isAvailable();
      await connector.isAvailable();

      // existsSync should only have been called during the first detection pass
      const firstCallCount = mockFs.existsSync.mock.calls.length;
      await connector.isAvailable();
      expect(mockFs.existsSync.mock.calls.length).toBe(firstCallCount);
    });
  });

  // ---------------------------------------------------------------------------
  // generatePdf
  // ---------------------------------------------------------------------------
  describe('generatePdf()', () => {
    it('throws when no Chrome executable found', async () => {
      mockFs.existsSync.mockReturnValue(false);
      mockExecFile.mockImplementation(
        (_cmd: string, _args: string[], cb: Function) => {
          cb(new Error('not found'), '', '');
        }
      );

      const connector = new SystemChromeConnector('darwin');
      await expect(
        connector.generatePdf('<h1>hi</h1>', '/tmp/out.pdf', DEFAULT_PDF_OPTIONS)
      ).rejects.toThrow('No system Chrome/Chromium/Edge/Brave/Arc executable found.');
    });

    it('spawns Chrome with correct headless args', async () => {
      mockFs.existsSync.mockImplementation(
        (p: string) =>
          p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );

      // Simulate a successful spawn child process
      const fakeChild = {
        on: vi.fn((event: string, handler: Function) => {
          if (event === 'exit') {
            // Schedule the exit callback to fire asynchronously
            setTimeout(() => handler(0), 0);
          }
        }),
      };
      mockSpawn.mockReturnValue(fakeChild);

      const connector = new SystemChromeConnector('darwin');
      await connector.generatePdf('<h1>hi</h1>', '/tmp/out.pdf', DEFAULT_PDF_OPTIONS);

      expect(mockSpawn).toHaveBeenCalledTimes(1);
      const [executable, args] = mockSpawn.mock.calls[0];
      expect(executable).toBe(
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );
      expect(args).toContain('--headless');
      expect(args).toContain('--disable-gpu');
      // The sandbox stays on unless the caller opts out (F26 S2 point 3)
      expect(args).not.toContain('--no-sandbox');
      expect(args).toContain('--no-pdf-header-footer');
      expect(args).toContain('--print-to-pdf-no-header');
      expect(args.find((a: string) => a.startsWith('--print-to-pdf='))).toBeTruthy();
    });

    it('adds --no-sandbox only when the option asks for it (F26 S2 point 3)', async () => {
      mockFs.existsSync.mockImplementation(
        (p: string) =>
          p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );
      mockSpawn.mockImplementation(() => ({
        on: vi.fn((event: string, handler: Function) => {
          if (event === 'exit') {
            setTimeout(() => handler(0), 0);
          }
        }),
      }));

      const connector = new SystemChromeConnector('darwin');
      await connector.generatePdf('<h1>hi</h1>', '/tmp/out.pdf', {
        ...DEFAULT_PDF_OPTIONS,
        noSandbox: true,
      });
      expect(mockSpawn.mock.calls[0][1]).toContain('--no-sandbox');

      mockSpawn.mockClear();
      const previous = process.env.LEGAL_MD_NO_SANDBOX;
      process.env.LEGAL_MD_NO_SANDBOX = '1';
      try {
        await connector.generatePdf('<h1>hi</h1>', '/tmp/out.pdf', DEFAULT_PDF_OPTIONS);
      } finally {
        if (previous === undefined) delete process.env.LEGAL_MD_NO_SANDBOX;
        else process.env.LEGAL_MD_NO_SANDBOX = previous;
      }
      expect(mockSpawn.mock.calls[0][1]).toContain('--no-sandbox');
    });

    it('writes HTML to temp file before spawning', async () => {
      mockFs.existsSync.mockImplementation(
        (p: string) =>
          p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );

      const fakeChild = {
        on: vi.fn((event: string, handler: Function) => {
          if (event === 'exit') {
            setTimeout(() => handler(0), 0);
          }
        }),
      };
      mockSpawn.mockReturnValue(fakeChild);

      const html = '<html><head></head><body>Hello</body></html>';
      const connector = new SystemChromeConnector('darwin');
      await connector.generatePdf(html, '/tmp/out.pdf', DEFAULT_PDF_OPTIONS);

      // writeFile should have been called with the HTML (with injected @page CSS)
      expect(mockFsp.writeFile).toHaveBeenCalledTimes(1);
      const [filePath, content, encoding] = mockFsp.writeFile.mock.calls[0];
      expect(filePath).toBe('/tmp/legal-md-render-unit/input.html');
      expect(content).toContain('@page');
      expect(content).toContain('Hello');
      expect(encoding).toEqual({ mode: 0o600 });

      // writeFile must be called before spawn
      const writeOrder = mockFsp.writeFile.mock.invocationCallOrder[0];
      const spawnOrder = mockSpawn.mock.invocationCallOrder[0];
      expect(writeOrder).toBeLessThan(spawnOrder);
    });

    it('cleans up the private temp directory after generation', async () => {
      mockFs.existsSync.mockImplementation(
        (p: string) =>
          p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );

      const fakeChild = {
        on: vi.fn((event: string, handler: Function) => {
          if (event === 'exit') {
            setTimeout(() => handler(0), 0);
          }
        }),
      };
      mockSpawn.mockReturnValue(fakeChild);

      const connector = new SystemChromeConnector('darwin');
      await connector.generatePdf('<h1>hi</h1>', '/tmp/out.pdf', DEFAULT_PDF_OPTIONS);

      // the whole per-run directory (document and browser profile) is removed
      expect(mockFsp.mkdtemp).toHaveBeenCalledTimes(1);
      expect(mockFsp.rm).toHaveBeenCalledTimes(1);
      expect(mockFsp.rm).toHaveBeenCalledWith('/tmp/legal-md-render-unit', {
        recursive: true,
        force: true,
      });
      expect(mockFsp.unlink).not.toHaveBeenCalled();
    });

    it('cleans up the temp directory even when spawn fails', async () => {
      mockFs.existsSync.mockImplementation(
        (p: string) =>
          p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );

      const fakeChild = {
        on: vi.fn((event: string, handler: Function) => {
          if (event === 'exit') {
            setTimeout(() => handler(1), 0);
          }
        }),
      };
      mockSpawn.mockReturnValue(fakeChild);
      mockFsp.open.mockRejectedValue(new Error('ENOENT'));

      const connector = new SystemChromeConnector('darwin');
      await expect(
        connector.generatePdf('<h1>hi</h1>', '/tmp/out.pdf', DEFAULT_PDF_OPTIONS)
      ).rejects.toThrow('exited with code 1');

      // removal still happens in the finally block
      expect(mockFsp.rm).toHaveBeenCalledTimes(1);
    });

    it('gives each run its own browser profile inside the private directory', async () => {
      mockFs.existsSync.mockImplementation(
        (p: string) =>
          p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );
      mockSpawn.mockReturnValue({
        on: vi.fn((event: string, handler: Function) => {
          if (event === 'exit') setTimeout(() => handler(0), 0);
        }),
      });

      const connector = new SystemChromeConnector('darwin');
      await connector.generatePdf('<h1>hi</h1>', '/tmp/out.pdf', DEFAULT_PDF_OPTIONS);

      const args: string[] = mockSpawn.mock.calls[0][1];
      expect(args).toContain('--user-data-dir=/tmp/legal-md-render-unit/profile');
    });

    it('stops a renderer that does not answer and removes the temp directory (F81)', async () => {
      mockFs.existsSync.mockImplementation(
        (p: string) =>
          p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      );
      const kill = vi.fn();
      // never emits 'exit': a stuck browser
      mockSpawn.mockReturnValue({ on: vi.fn(), kill });
      // and it wrote nothing
      mockFsp.open.mockRejectedValue(new Error('ENOENT'));

      const connector = new SystemChromeConnector('darwin');
      await expect(
        connector.generatePdf('<h1>hi</h1>', '/tmp/out.pdf', {
          ...DEFAULT_PDF_OPTIONS,
          timeoutMs: 20,
        })
      ).rejects.toThrow(/did not finish within/);

      expect(kill).toHaveBeenCalledWith('SIGKILL');
      expect(mockFsp.rm).toHaveBeenCalledTimes(1);
    });
  });
});
