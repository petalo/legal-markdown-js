#!/usr/bin/env node

/**
 * Playground subcommand for the legal-md binary.
 *
 * Serves the dist/web directory as a static HTTP server and opens the
 * browser. Invoked via `legal-md playground` or the `legal-md-playground` bin.
 * The server listens on 127.0.0.1 only.
 *
 * Path resolution order:
 *   1. Relative to this module (dist/cli/playground -> dist/web) - works for
 *      npm installs, global or local
 *   2. Relative to the binary (process.execPath) - works for Homebrew installs
 *      where the binary lives in <prefix>/bin/ and assets in <prefix>/dist/web/
 *   3. Relative to process.cwd() - works during development / npm link
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import net from 'net';
import { execFile } from 'child_process';
import { fileURLToPath } from 'url';
import { Command, InvalidArgumentError } from 'commander';
import { ExitCode } from '../exit-codes.js';
import { EMBEDDED_WEB_ASSETS } from '../../generated/embedded-assets.js';
import type { AssetMap } from '../../generated/embedded-assets.js';

const DEFAULT_PORT = 7891;
const MAX_TRIES = 10;
const MIME: Record<string, string> = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const HOST = '127.0.0.1';

function resolveWebDir(): string {
  // 1. Relative to this module (npm install: dist/cli/playground -> dist/web)
  const fromModule = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web');
  if (fs.existsSync(path.join(fromModule, 'index.html'))) return fromModule;

  // 2. Relative to the binary (Homebrew / compiled binary)
  const fromBinary = path.resolve(path.dirname(process.execPath), '..', 'dist', 'web');
  if (fs.existsSync(path.join(fromBinary, 'index.html'))) return fromBinary;

  // 3. Relative to cwd (development / npm link)
  const fromCwd = path.resolve(process.cwd(), 'dist', 'web');
  if (fs.existsSync(path.join(fromCwd, 'index.html'))) return fromCwd;

  console.error('Error: playground assets not found.');
  console.error('  Expected at:', fromModule);
  console.error('  Or at:      ', fromBinary);
  console.error('  Or at:      ', fromCwd);
  console.error('Run `npm run build:web` to generate them.');
  process.exit(1);
}

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const s = net.createServer();
    s.listen(port, HOST, () => s.close(() => resolve(true)));
    s.on('error', () => resolve(false));
  });
}

async function findPort(start: number): Promise<number> {
  for (let i = 0; i < MAX_TRIES; i++) {
    if (await isPortAvailable(start + i)) return start + i;
  }
  console.error(`No available ports in range ${start}-${start + MAX_TRIES - 1}.`);
  process.exit(1);
}

function openBrowser(url: string): void {
  const [cmd, args]: [string, string[]] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '""', url]]
        : ['xdg-open', [url]];
  execFile(cmd, args, () => {
    // Opening the browser is best effort; the URL is printed anyway.
  });
}

type StaticFileResolution =
  | { ok: true; filePath: string }
  | { ok: false; status: number; message: string };

function resolveStaticFilePath(
  webDir: string,
  requestUrl: string | undefined
): StaticFileResolution {
  const rawUrl = requestUrl === '' || requestUrl === undefined ? '/index.html' : requestUrl;
  const urlPath = rawUrl === '/' ? '/index.html' : rawUrl.split('?')[0];

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(urlPath);
  } catch {
    return { ok: false, status: 400, message: 'Bad request' };
  }
  // A NUL byte makes every fs call throw synchronously.
  if (decodedPath.includes('\0')) {
    return { ok: false, status: 400, message: 'Bad request' };
  }

  const normalizedPath = path.posix.normalize(decodedPath.replace(/\\/g, '/'));
  const relativePath = normalizedPath.replace(/^\/+/, '');
  const absoluteWebDir = path.resolve(webDir);
  const absoluteFilePath = path.resolve(absoluteWebDir, relativePath);

  if (
    absoluteFilePath !== absoluteWebDir &&
    !absoluteFilePath.startsWith(`${absoluteWebDir}${path.sep}`)
  ) {
    return { ok: false, status: 403, message: 'Forbidden' };
  }

  return { ok: true, filePath: absoluteFilePath };
}

export function buildRequestHandler(assetMap: AssetMap, webDir: string): http.RequestListener {
  const isEmbedded = Object.keys(assetMap).length > 0;

  return (req, res) => {
    // Embedded mode: serve from in-memory map
    if (isEmbedded) {
      const rawUrl = req.url ?? '/';
      const rawPath = rawUrl === '/' ? '/index.html' : rawUrl.split('?')[0];
      let urlPath: string;
      try {
        urlPath = decodeURIComponent(rawPath);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end('Bad request');
        return;
      }

      const entry = assetMap[urlPath];
      if (!entry) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }

      const buf = Buffer.from(entry.content, 'base64');
      res.writeHead(200, { 'Content-Type': entry.mime });
      res.end(buf);
      return;
    }

    // Filesystem mode (dev / npm link): existing logic unchanged
    const resolved = resolveStaticFilePath(webDir, req.url);

    if (!resolved.ok) {
      res.writeHead(resolved.status, { 'Content-Type': 'text/plain' });
      res.end(resolved.message);
      return;
    }

    fs.stat(resolved.filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(resolved.filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'text/plain' });
      fs.createReadStream(resolved.filePath).pipe(res);
    });
  };
}

export interface PlaygroundOptions {
  /** Preferred port; the next free ports are tried when it is busy. */
  port?: number;
  /** Open the default browser once the server is listening. Defaults to true. */
  open?: boolean;
  /** Directory to serve instead of the resolved dist/web (embedded assets win). */
  webDir?: string;
}

export interface PlaygroundServer {
  server: http.Server;
  port: number;
  url: string;
}

/** Starts the playground server on 127.0.0.1 and resolves once it is listening. */
export async function startPlaygroundServer(
  options: PlaygroundOptions = {}
): Promise<PlaygroundServer> {
  const preferredPort = options.port ?? DEFAULT_PORT;
  const isEmbedded = Object.keys(EMBEDDED_WEB_ASSETS).length > 0;
  const webDir = isEmbedded ? '' : (options.webDir ?? resolveWebDir());
  const port = await findPort(preferredPort);
  const url = `http://${HOST}:${port}`;

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} busy, using ${port} instead.`);
  }

  const server = http.createServer(buildRequestHandler(EMBEDDED_WEB_ASSETS, webDir));
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, () => {
      server.off('error', reject);
      resolve();
    });
  });

  console.log(`Legal Markdown playground running at ${url}`);
  console.log('Press Ctrl+C to stop.');
  if (options.open !== false) openBrowser(url);
  return { server, port, url };
}

function parsePort(value: string): number {
  const port = /^\d+$/.test(value) ? Number(value) : NaN;
  if (!(port >= 1 && port <= 65535)) {
    throw new InvalidArgumentError('Use a number between 1 and 65535.');
  }
  return port;
}

/** The command line of the playground. A usage error exits with the code of the other commands. */
function parseArguments(args: string[], name: string): { port: number; open: boolean } {
  return new Command()
    .name(name)
    .description('Serve the web playground on this machine and open it in the browser')
    .option(
      '--port <port>',
      'Port to listen on; the next free one when it is busy',
      parsePort,
      DEFAULT_PORT
    )
    .option('--no-open', 'Do not open the browser')
    .helpOption('-h, --help', 'Show help')
    .exitOverride(error => process.exit(error.exitCode === 0 ? ExitCode.OK : ExitCode.USAGE))
    .parse(args, { from: 'user' })
    .opts();
}

/**
 * Runs the playground until it is interrupted.
 *
 * @param name - The command as the user typed it, for the help
 */
export async function main(name = 'legal-md-playground'): Promise<void> {
  const { port, open } = parseArguments(process.argv.slice(2), name);
  const { server } = await startPlaygroundServer({ port, open });

  const stop = () => {
    server.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

// Only run main() when executed directly (not when imported in tests)
// (the npm bin is a symlink, so compare real paths).
const isMain = (() => {
  try {
    return (
      process.argv[1] !== undefined &&
      fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
})();

if (isMain) {
  void main().catch(error => {
    console.error(error);
    process.exit(1);
  });
}
