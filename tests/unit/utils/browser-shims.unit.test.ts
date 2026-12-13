import { describe, expect, it } from 'vitest';
import shims, * as named from '../../../src/utils/browser-shims.js';

const syncApis = [
  'existsSync',
  'readFileSync',
  'writeFileSync',
  'mkdirSync',
  'readdirSync',
  'statSync',
  'copyFileSync',
  'unlinkSync',
  'renameSync',
  'realpathSync',
] as const;

const asyncApis = [
  'readFile',
  'writeFile',
  'mkdir',
  'readdir',
  'stat',
  'copyFile',
  'unlink',
  'rename',
  'realpath',
] as const;

describe('browser fs shims', () => {
  it.each(syncApis)('%s throws an actionable browser error', name => {
    const fn = named[name] as (...args: unknown[]) => unknown;
    expect(() => fn('/some/path')).toThrow(/is not available in browser builds/);
    expect(() => fn('/some/path')).toThrow(/resolve those files before running in the browser/);
    expect(() => fn('/some/path')).toThrow(new RegExp(`fs\\.${name}`));
  });

  it('realpathSync.native reports its own name', () => {
    expect(() => named.realpathSync.native('/x')).toThrow(/fs\.realpathSync\.native/);
  });

  it.each(asyncApis)('%s rejects with a browser error', async name => {
    const fn = named[name] as (...args: unknown[]) => Promise<unknown>;
    await expect(fn('/some/path')).rejects.toThrow(/is not available in browser builds/);
  });

  it('exposes the same functions through the default export and promises', () => {
    for (const name of [...syncApis, ...asyncApis]) {
      expect(shims[name]).toBe(named[name]);
    }
    for (const name of asyncApis) {
      expect(shims.promises[name]).toBe(named[name]);
    }
  });
});
