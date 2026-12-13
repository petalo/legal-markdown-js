/**
 * Behaviour of the layered configuration loader: defaults, global file,
 * project file and environment overrides, each in isolation.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ENV_KEYS = [
  'LOG_LEVEL',
  'DEBUG',
  'IMAGES_DIR',
  'STYLES_DIR',
  'DEFAULT_INPUT_DIR',
  'DEFAULT_OUTPUT_DIR',
  'ARCHIVE_DIR',
  'LEGAL_MD_PDF_CONNECTOR',
] as const;

let dir: string;
let home: string;
const savedEnv: Record<string, string | undefined> = {};

async function freshConfigModule() {
  vi.resetModules();
  for (const id of ['os', 'node:os']) {
    vi.doMock(id, async importOriginal => {
      const original = await importOriginal<typeof import('node:os')>();
      return { ...original, default: { ...original, homedir: () => home }, homedir: () => home };
    });
  }
  return import('../../../src/config/index.js');
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-config-'));
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-home-'));
  vi.spyOn(process, 'cwd').mockReturnValue(dir);
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('os');
  vi.doUnmock('node:os');
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
});

describe('loadConfig', () => {
  it('returns the defaults when no file or environment override exists', async () => {
    const { loadConfig, DEFAULT_CONFIG } = await freshConfigModule();

    const config = await loadConfig();

    expect(config.paths).toEqual(DEFAULT_CONFIG.paths);
    expect(config.logging.level).toBe(DEFAULT_CONFIG.logging.level);
  });

  it('reads the project file found in the working directory', async () => {
    fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), 'paths:\n  input: contracts\n');
    const { loadConfig, getConfig } = await freshConfigModule();

    const config = await loadConfig();

    expect(config.paths.input).toBe('contracts');
    expect(getConfig().paths.input).toBe('contracts');
  });

  it('reads the JSON variant of the project file', async () => {
    fs.writeFileSync(
      path.join(dir, '.legalmdrc.json'),
      JSON.stringify({ logging: { level: 'warn' } })
    );
    const { loadConfig } = await freshConfigModule();

    expect((await loadConfig()).logging.level).toBe('warn');
  });

  it('layers project over global over defaults, key by key', async () => {
    fs.mkdirSync(path.join(home, '.config', 'legal-md'), { recursive: true });
    fs.writeFileSync(
      path.join(home, '.config', 'legal-md', 'config.yaml'),
      'paths:\n  input: global-in\n  output: global-out\n'
    );
    fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), 'paths:\n  input: project-in\n');
    const { loadConfig } = await freshConfigModule();

    const config = await loadConfig();

    expect(config.paths.input).toBe('project-in');
    expect(config.paths.output).toBe('global-out');
  });

  it('applies environment overrides on top of files', async () => {
    fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), 'logging:\n  level: error\n');
    process.env.LOG_LEVEL = 'debug';
    process.env.DEBUG = '1';
    process.env.IMAGES_DIR = 'img';
    process.env.STYLES_DIR = 'css';
    process.env.DEFAULT_INPUT_DIR = 'in';
    process.env.DEFAULT_OUTPUT_DIR = 'out';
    process.env.ARCHIVE_DIR = 'arch';
    process.env.LEGAL_MD_PDF_CONNECTOR = 'weasyprint';
    const { loadConfig } = await freshConfigModule();

    const config = await loadConfig();

    expect(config.logging).toMatchObject({ level: 'debug', debug: true });
    expect(config.paths).toMatchObject({
      images: 'img',
      styles: 'css',
      input: 'in',
      output: 'out',
      archive: 'arch',
    });
    expect(config.pdf.connector).toBe('weasyprint');
  });

  it('ignores environment values outside the allowed sets', async () => {
    process.env.LOG_LEVEL = 'loud';
    process.env.DEBUG = 'maybe';
    process.env.LEGAL_MD_PDF_CONNECTOR = 'imaginary';
    const { loadConfig, DEFAULT_CONFIG } = await freshConfigModule();

    const config = await loadConfig();

    expect(config.logging.level).toBe(DEFAULT_CONFIG.logging.level);
    expect(config.logging.debug).toBe(DEFAULT_CONFIG.logging.debug);
    expect(config.pdf.connector).toBe(DEFAULT_CONFIG.pdf.connector);
  });

  it('caches the loaded configuration until the cache is cleared', async () => {
    const rc = path.join(dir, '.legalmdrc.yaml');
    fs.writeFileSync(rc, 'paths:\n  input: first\n');
    const { loadConfig, clearConfigCache, getConfig, DEFAULT_CONFIG } = await freshConfigModule();

    expect((await loadConfig()).paths.input).toBe('first');
    fs.writeFileSync(rc, 'paths:\n  input: second\n');
    expect((await loadConfig()).paths.input).toBe('first');

    clearConfigCache();
    expect(getConfig().paths.input).toBe(DEFAULT_CONFIG.paths.input);
    expect((await loadConfig()).paths.input).toBe('second');
  });

  it('rejects an invalid configuration value', async () => {
    fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), 'logging:\n  level: shouting\n');
    const { loadConfig } = await freshConfigModule();

    await expect(loadConfig()).rejects.toThrow();
  });
});

describe('configOrigin', () => {
  it('names the layer that sets a key: environment, project, global or default', async () => {
    fs.mkdirSync(path.join(home, '.config', 'legal-md'), { recursive: true });
    fs.writeFileSync(
      path.join(home, '.config', 'legal-md', 'config.yaml'),
      'pdf:\n  format: Letter\n  connector: weasyprint\nprocessing:\n  highlight: true\n'
    );
    fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), 'processing:\n  highlight: false\n');
    process.env.LEGAL_MD_PDF_CONNECTOR = 'system-chrome';

    const { loadConfig, configOrigin, clearConfigCache } = await freshConfigModule();
    await loadConfig();

    expect(configOrigin('pdf.connector')).toBe('environment');
    expect(configOrigin('processing.highlight')).toBe('project');
    expect(configOrigin('pdf.format')).toBe('global');
    expect(configOrigin('processing.locale')).toBe('default');
    clearConfigCache();
    expect(configOrigin('pdf.format')).toBe('default');
  });
});
