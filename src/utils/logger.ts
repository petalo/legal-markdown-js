/**
 * @fileoverview Lightweight Logging Utility for Legal Markdown Processing
 *
 * This module provides a simple, efficient logging utility for the Legal Markdown
 * processing system. It offers structured logging with different levels and
 * optional data context support.
 *
 * Features:
 * - Multiple log levels (debug, info, warn, error)
 * - Debug mode controlled by environment variable
 * - Structured logging with contextual data
 * - All output goes to stderr via process.stderr.write, so stdout stays clean
 *   for `--stdout`; the level is resolved at write time (default: warn)
 * - Optional data parameter for detailed logging
 * - Lightweight with no external dependencies
 *
 * @example
 * ```typescript
 * import { logger } from './logger.js';
 *
 * // Basic logging
 * logger.info('Processing legal document');
 * logger.warn('Missing field detected');
 * logger.error('Failed to parse YAML');
 *
 * // Logging with context data
 * logger.debug('Field processed', { fieldName: 'client.name', value: 'Acme Corp' });
 * logger.info('Document exported', { format: 'pdf', size: '2.3MB' });
 * ```
 */

/**
 * Simple logger utility for Legal Markdown processing
 *
 * Provides structured logging with different levels and optional context data.
 * Debug logging is only enabled when DEBUG environment variable is set.
 *
 * {Object} logger
 * @example
 * ```typescript
 * import { logger } from './logger.js';
 *
 * // Set DEBUG=true in environment to see debug logs
 * logger.debug('Processing started', { file: 'contract.md' });
 * logger.info('Document processed successfully');
 * logger.warn('Optional field missing', { field: 'client.address' });
 * logger.error('Processing failed', { error: 'Invalid syntax' });
 * ```
 */
import { getRuntimeConfig } from '../config/runtime.js';

// Global debug state for browser compatibility
let debugEnabled = false;

type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'none';

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3, none: 4 };

/** Explicit override set through `logger.setLogLevel`; wins over env and config. */
let levelOverride: LogLevel | undefined;

/**
 * Resolves the effective level at write time, never at module load, so a
 * config loaded (or an env var set) after this module was imported still counts.
 * Precedence: explicit override, then LOG_LEVEL, then the runtime config.
 */
function currentLevel(): LogLevel {
  if (levelOverride) return levelOverride;
  const fromEnv = typeof process !== 'undefined' ? process.env?.LOG_LEVEL : undefined;
  if (fromEnv && fromEnv in LEVEL_ORDER) return fromEnv as LogLevel;
  return getConfig().logging.level;
}

function isEnabled(severity: Exclude<LogLevel, 'none'>): boolean {
  return LEVEL_ORDER[severity] >= LEVEL_ORDER[currentLevel()];
}

function safeSerialize(data: unknown): string {
  try {
    return JSON.stringify(data, (_key, value) =>
      value instanceof Error ? { name: value.name, message: value.message } : value
    );
  } catch {
    try {
      return String(data);
    } catch {
      return '[Unserializable data]';
    }
  }
}

function writeToStderr(prefix: string, message: string, data?: unknown): void {
  const dataPart = data !== undefined ? ` ${safeSerialize(data)}` : '';
  const line = `${prefix} ${message}${dataPart}`;
  if (typeof process !== 'undefined' && process.stderr) process.stderr.write(`${line}\n`);
  else console.warn(line); // A browser has no stderr
}

export const logger = {
  /**
   * Enable or disable debug logging
   * @param {boolean} enabled - Whether to enable debug logging
   */
  setDebugEnabled: (enabled: boolean) => {
    debugEnabled = enabled;
  },

  /**
   * Set an explicit logging level that wins over LOG_LEVEL and the config.
   * Pass `undefined` to go back to resolving it from env and config.
   * @param {string | undefined} level - 'debug', 'info', 'warn', 'error', 'none' or undefined
   */
  setLogLevel: (level: LogLevel | undefined) => {
    levelOverride = level;
  },

  /**
   * Runs `task` with another logging level, then puts the one before back.
   * @param {string} level - The level while `task` runs
   * @param task - What to run
   */
  withLogLevel: async <T>(level: LogLevel, task: () => Promise<T>): Promise<T> => {
    const before = levelOverride;
    levelOverride = level;
    try {
      return await task();
    } finally {
      levelOverride = before;
    }
  },

  /**
   * Log debug messages (only shown when DEBUG environment variable is set or debug is enabled)
   *
   * debug
   * @param {string} message - The debug message to log
   * @param {any} [data] - Optional contextual data to include with the log
   * @returns {void}
   * @example
   * ```typescript
   * // Enable debug mode: DEBUG=true node app.js or logger.setDebugEnabled(true)
   * logger.debug('Processing field', { name: 'client.name', type: 'string' });
   * logger.debug('Import resolved', { path: './shared/header.md' });
   * ```
   */
  debug: (message: string, data?: unknown) => {
    const isDebugEnabled = debugEnabled || getConfig().logging.debug || isEnabled('debug');
    if (isDebugEnabled) {
      writeToStderr('[DEBUG]', message, data);
    }
  },

  /**
   * Log informational messages
   *
   * info
   * @param {string} message - The informational message to log
   * @param {any} [data] - Optional contextual data to include with the log
   * @returns {void}
   * @example
   * ```typescript
   * logger.info('Document processing completed');
   * logger.info('Export successful', { format: 'html', path: './output.html' });
   * ```
   */
  info: (message: string, data?: unknown) => {
    if (!isEnabled('info')) return;
    writeToStderr('[INFO]', message, data);
  },

  /**
   * Log warning messages
   *
   * warn
   * @param {string} message - The warning message to log
   * @param {any} [data] - Optional contextual data to include with the log
   * @returns {void}
   * @example
   * ```typescript
   * logger.warn('Missing optional field', { field: 'client.phone' });
   * logger.warn('Import file not found', { path: './missing.md' });
   * ```
   */
  warn: (message: string, data?: unknown) => {
    if (!isEnabled('warn')) return;
    writeToStderr('[WARN]', message, data);
  },

  /**
   * Log error messages
   *
   * error
   * @param {string} message - The error message to log
   * @param {any} [data] - Optional contextual data to include with the log
   * @returns {void}
   * @example
   * ```typescript
   * logger.error('Failed to parse YAML frontmatter', { error: 'Invalid syntax' });
   * logger.error('Document processing failed', { file: 'contract.md', reason: 'Missing imports' });
   * ```
   */
  error: (message: string, data?: unknown) => {
    if (!isEnabled('error')) return;
    writeToStderr('[ERROR]', message, data);
  },
};

function getConfig() {
  return getRuntimeConfig();
}
