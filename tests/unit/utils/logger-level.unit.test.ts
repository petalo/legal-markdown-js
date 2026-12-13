import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { logger } from '../../../src/utils/logger';
import { setRuntimeConfig } from '../../../src/config/runtime';
import { DEFAULT_CONFIG } from '../../../src/config/schema';

/** The level is resolved when a message is written, not when the module loads (F9). */
describe('logger level resolution', () => {
  let stderrSpy: ReturnType<typeof vi.spyOn>;
  const written = () => stderrSpy.mock.calls.map(c => String(c[0])).join('');

  beforeEach(() => {
    stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    // Drop any explicit override left by other tests in this file's worker
    logger.setLogLevel(undefined);
    vi.stubEnv('LOG_LEVEL', '');
    setRuntimeConfig(DEFAULT_CONFIG);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    setRuntimeConfig(DEFAULT_CONFIG);
    vi.restoreAllMocks();
  });

  it('emits warnings by default', () => {
    logger.warn('careful');
    expect(written()).toContain('[WARN] careful');
  });

  it('does not emit info by default', () => {
    logger.info('chatty');
    expect(written()).toBe('');
  });

  it('follows a config applied after the module was loaded', () => {
    setRuntimeConfig({ ...DEFAULT_CONFIG, logging: { level: 'info', debug: false } });
    logger.info('now visible');
    expect(written()).toContain('[INFO] now visible');
  });

  it('can be silenced through config', () => {
    setRuntimeConfig({ ...DEFAULT_CONFIG, logging: { level: 'error', debug: false } });
    logger.warn('hidden');
    logger.error('shown');
    expect(written()).not.toContain('hidden');
    expect(written()).toContain('[ERROR] shown');
  });

  it('LOG_LEVEL beats the config and is read on every write', () => {
    vi.stubEnv('LOG_LEVEL', 'error');
    logger.warn('hidden');
    expect(written()).toBe('');
    vi.stubEnv('LOG_LEVEL', 'warn');
    logger.warn('visible');
    expect(written()).toContain('[WARN] visible');
  });

  it('writes the message of an Error passed as data', () => {
    logger.warn('failed', { error: new Error('ENOENT: no such file') });
    expect(written()).toContain('ENOENT: no such file');
  });
});
