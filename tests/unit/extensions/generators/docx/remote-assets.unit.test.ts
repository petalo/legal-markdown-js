/**
 * fetchRemoteAsset: bounded download of remote DOCX assets (F33).
 * Every failure mode returns `undefined` instead of throwing or waiting.
 */
import * as http from 'node:http';
import * as net from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  fetchRemoteAsset,
  isRemoteAsset,
} from '../../../../../src/extensions/generators/docx/remote-assets.js';

let server: http.Server;
let base: string;
const openSockets = new Set<net.Socket>();

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/ok') {
      res.end(Buffer.from([1, 2, 3]));
    } else if (req.url === '/missing') {
      res.statusCode = 404;
      res.end();
    }
    // Any other path: keep the request open and never answer.
  });
  server.on('connection', socket => {
    openSockets.add(socket);
    socket.on('close', () => openSockets.delete(socket));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`;
});

afterAll(async () => {
  for (const socket of openSockets) socket.destroy();
  await new Promise<void>(resolve => server.close(() => resolve()));
});

describe('fetchRemoteAsset', () => {
  it('returns the body of a successful response', async () => {
    expect(await fetchRemoteAsset(`${base}/ok`)).toEqual(Buffer.from([1, 2, 3]));
  });

  it('returns undefined for an error status', async () => {
    expect(await fetchRemoteAsset(`${base}/missing`)).toBeUndefined();
  });

  it('gives up on a server that never answers', async () => {
    const started = Date.now();
    expect(await fetchRemoteAsset(`${base}/hang`, 300)).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it('returns undefined when the connection is refused', async () => {
    const closed = net.createServer();
    await new Promise<void>(resolve => closed.listen(0, '127.0.0.1', resolve));
    const { port } = closed.address() as net.AddressInfo;
    await new Promise<void>(resolve => closed.close(() => resolve()));
    expect(await fetchRemoteAsset(`http://127.0.0.1:${port}/x.png`)).toBeUndefined();
  });
});

describe('isRemoteAsset', () => {
  it('accepts http and https URLs only', () => {
    expect(isRemoteAsset('https://example.com/a.png')).toBe(true);
    expect(isRemoteAsset('http://example.com/a.png')).toBe(true);
    expect(isRemoteAsset('data:image/png;base64,AAAA')).toBe(false);
    expect(isRemoteAsset('images/logo.png')).toBe(false);
  });
});
