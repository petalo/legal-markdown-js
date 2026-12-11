/**
 * H1: puppeteer-core brings no browser, so the `puppeteer` connector is available only
 * when there is a Chrome. Run with an empty HOME, and with the ones of the machine hidden.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLI_PATHS } from '../utils/cli-paths.js';

const VERSION = '158.0.8127.88';

/** Hides the browsers of the machine from the process. */
const HIDE = String.raw`
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const { existsSync } = fs;
fs.existsSync = file =>
  !/^(\/Applications\/|\/usr\/bin\/|\/snap\/|\/opt\/google|C:)/.test(String(file)) && existsSync(file);
syncBuiltinESMExports();
`;

describe.skipIf(process.platform === 'win32')('PDF with no browser (H1)', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-no-browser-'));
    for (const name of ['home', 'bin']) fs.mkdirSync(path.join(dir, name));
    fs.writeFileSync(path.join(dir, 'hide.mjs'), HIDE);
    fs.writeFileSync(path.join(dir, 'd.md'), 'Hello\n');
    // Nothing else is in the PATH: no Chrome, Edge or WeasyPrint of the machine
    fs.symlinkSync('/usr/bin/which', path.join(dir, 'bin', 'which'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const script = (file: string, text: string): void => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `#!/bin/sh\n${text}\n`, { mode: 0o755 });
  };

  function run(connector: string, env: Record<string, string> = {}) {
    const own = Object.entries(process.env).filter(
      ([name]) => !/^(PUPPETEER|LEGAL_MD)_/.test(name)
    );
    return spawnSync(
      process.execPath,
      ['--import', path.join(dir, 'hide.mjs'), CLI_PATHS.main].concat([
        'd.md',
        'd.pdf',
        '--pdf',
        '--pdf-connector',
        connector,
      ]),
      {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...Object.fromEntries(own),
          HOME: path.join(dir, 'home'),
          PATH: path.join(dir, 'bin'),
          ...env,
        },
      }
    );
  }

  const weasyprint = (): void =>
    script(path.join(dir, 'bin', 'weasyprint'), 'for last; do :; done; printf %%PDF-1.7 > "$last"');

  it.each([
    ['auto', 'No PDF backend is available'],
    ['puppeteer', 'No browser was found to generate the PDF'],
  ])('%s names the three ways out', (connector, message) => {
    const { status, stderr } = run(connector);
    expect(status).toBe(1);
    expect(stderr).toContain(message);
    for (const way of [
      'legal-md install-browser',
      '--pdf-connector=system-chrome',
      '--pdf-connector=weasyprint',
    ]) {
      expect(stderr).toContain(way);
    }
    expect(fs.existsSync(path.join(dir, 'd.pdf'))).toBe(false);
  });

  it('auto goes on to WeasyPrint', () => {
    weasyprint();
    const { status, stderr } = run('auto');
    expect(status, stderr).toBe(0);
    expect(fs.readFileSync(path.join(dir, 'd.pdf'), 'utf8')).toBe('%PDF-1.7');
  });

  it('a cache with no Chrome is none', () => {
    weasyprint();
    fs.mkdirSync(path.join(dir, 'home/.cache/puppeteer-global/firefox'), { recursive: true });
    const { status, stderr } = run('auto');
    expect(status, stderr).toBe(0);
  });

  // The Chrome is a script that fails, so its own error says that it was chosen
  it.each(['cache', 'second cache', 'PUPPETEER_CACHE_DIR', 'PUPPETEER_EXECUTABLE_PATH'])(
    'auto takes the Chrome of %s before WeasyPrint',
    where => {
      weasyprint();
      const isMac = process.platform === 'darwin';
      const inCache = isMac
        ? `chrome/mac_arm-${VERSION}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`
        : `chrome/linux-${VERSION}/chrome-linux64/chrome`;
      const caches: Record<string, string> = {
        cache: path.join(dir, 'home/.cache/puppeteer-global'),
        'second cache': path.join(dir, 'home/.cache/puppeteer'),
        PUPPETEER_CACHE_DIR: path.join(dir, 'custom'),
      };
      if (where === 'second cache') {
        fs.mkdirSync(path.join(dir, 'home/.cache/puppeteer-global/firefox'), { recursive: true });
      }
      const chrome = path.join(caches[where] ?? path.join(dir, 'own'), inCache);
      script(chrome, 'echo chosen-chrome >&2; exit 3');
      const value = where === 'PUPPETEER_EXECUTABLE_PATH' ? chrome : caches[where];
      const { status, stderr } = run(
        'auto',
        where.startsWith('PUPPETEER') ? { [where]: value } : {}
      );
      expect(status).not.toBe(0);
      expect(stderr).toContain('chosen-chrome');
      // The sandbox is never turned off by itself: the error says how
      expect(stderr).toContain('rerun with --no-sandbox or set LEGAL_MD_NO_SANDBOX=1');
      expect(fs.existsSync(path.join(dir, 'd.pdf'))).toBe(false);
    }
  );
});
