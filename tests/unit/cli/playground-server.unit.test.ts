import { describe, it, expect, vi } from 'vitest';
import http, { createServer } from 'http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'net';
import { buildRequestHandler, startPlaygroundServer } from '../../../src/cli/playground/index.ts';
import type { AssetMap } from '../../../src/generated/embedded-assets.ts';

const MOCK_MAP: AssetMap = {
  '/index.html': {
    content: Buffer.from('<html>playground</html>').toString('base64'),
    mime: 'text/html',
  },
  '/assets/main.js': {
    content: Buffer.from('console.log("hi")').toString('base64'),
    mime: 'text/javascript',
  },
};

async function get(
  port: number,
  path: string
): Promise<{ status: number; body: string; contentType: string | undefined }> {
  const res = await fetch(`http://127.0.0.1:${port}${path}`);
  return {
    status: res.status,
    body: await res.text(),
    contentType: res.headers.get('content-type') ?? undefined,
  };
}

describe('playground server - embedded mode', () => {
  it('serves index.html from the embedded map', async () => {
    const handler = buildRequestHandler(MOCK_MAP, '');
    const server = createServer(handler);
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as AddressInfo;

    try {
      const res = await get(port, '/');
      expect(res.status).toBe(200);
      expect(res.contentType).toContain('text/html');
      expect(res.body).toBe('<html>playground</html>');
    } finally {
      await new Promise<void>(r => server.close(() => r()));
    }
  });

  it('serves a JS asset with correct content-type', async () => {
    const handler = buildRequestHandler(MOCK_MAP, '');
    const server = createServer(handler);
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as AddressInfo;

    try {
      const res = await get(port, '/assets/main.js');
      expect(res.status).toBe(200);
      expect(res.contentType).toContain('text/javascript');
    } finally {
      await new Promise<void>(r => server.close(() => r()));
    }
  });

  it('returns 404 for unknown paths in embedded mode', async () => {
    const handler = buildRequestHandler(MOCK_MAP, '');
    const server = createServer(handler);
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as AddressInfo;

    try {
      const res = await get(port, '/not-there.txt');
      expect(res.status).toBe(404);
    } finally {
      await new Promise<void>(r => server.close(() => r()));
    }
  });
});

describe('playground server - filesystem mode', () => {
  it('answers 400 or 404 to a NUL byte in the path and keeps serving', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lmd-playground-'));
    writeFileSync(join(dir, 'index.html'), '<html>fs</html>');
    const server = createServer(buildRequestHandler({}, dir));
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as AddressInfo;

    try {
      // `fetch` normalises the URL, so use a raw request that keeps `%00`.
      const status = await new Promise<number>((resolve, reject) => {
        http
          .get({ host: '127.0.0.1', port, path: '/%00' }, res => {
            res.resume();
            resolve(res.statusCode ?? 0);
          })
          .on('error', reject);
      });
      expect([400, 404]).toContain(status);
      expect((await get(port, '/')).body).toBe('<html>fs</html>');
    } finally {
      await new Promise<void>(r => server.close(() => r()));
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('startPlaygroundServer', () => {
  it('listens on 127.0.0.1 only and serves the web directory', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lmd-playground-'));
    writeFileSync(join(dir, 'index.html'), '<html>local</html>');
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const started = await startPlaygroundServer({ port: 17891, open: false, webDir: dir });

    try {
      const address = started.server.address() as AddressInfo;
      expect(address.address).toBe('127.0.0.1');
      expect(started.url).toBe(`http://127.0.0.1:${started.port}`);
      expect((await get(started.port, '/')).body).toBe('<html>local</html>');
    } finally {
      log.mockRestore();
      await new Promise<void>(r => started.server.close(() => r()));
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
