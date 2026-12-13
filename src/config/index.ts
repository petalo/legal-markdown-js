import { cosmiconfig } from 'cosmiconfig';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CONFIG, LegalMdConfig, validateConfig } from './schema.js';
import { getRuntimeConfig, setRuntimeConfig } from './runtime.js';
import { logger } from '../utils/logger.js';
import { ConfigurationError } from '../errors/index.js';
import { hasFileSystem } from '../utils/runtime-environment.js';

type ConfigPrimitive = string | number | boolean | null | undefined;
type PartialDeep<T> = {
  [K in keyof T]?: T[K] extends ConfigPrimitive ? T[K] : PartialDeep<T[K]>;
};

const MODULE_NAME = 'legalmd';
// cosmiconfig search order: first match wins. package.json is checked first
// (zero-config projects), followed by dedicated rc files, then full config
// modules. The .ts variant is last to avoid requiring a ts-node environment
// in most cases.
export const SEARCH_PLACES = [
  'package.json',
  '.legalmdrc',
  '.legalmdrc.yaml',
  '.legalmdrc.json',
  'legalmd.config.js',
  'legalmd.config.ts',
];

/** Places that run code when they are read. */
const EXECUTABLE_PLACES = ['legalmd.config.js', 'legalmd.config.ts'];
const DATA_PLACES = SEARCH_PLACES.filter(place => !EXECUTABLE_PLACES.includes(place));

/** A project configuration as found on disk. */
export interface ProjectConfigFile {
  filepath: string;
  config: Record<string, unknown>;
}

/** The error of a configuration file that cannot be read, with the file and what to do. */
function unreadable(error: unknown, file?: string): ConfigurationError {
  const { message, filepath } = error as { message?: string; filepath?: string };
  const source = filepath ?? file;
  if (
    source?.endsWith('.ts') &&
    /Cannot find (?:package|module) 'typescript'/.test(message ?? '')
  ) {
    return new ConfigurationError(
      `${source} needs the typescript package, which is not installed. Install it next to legal-md (npm install typescript, with -g for a global legal-md), or write the configuration as legalmd.config.js or .legalmdrc.yaml`,
      { cause: error }
    );
  }
  return new ConfigurationError(
    `Cannot read the legal-md configuration${source ? ` ${source}` : ''}: ${message ?? String(error)}`,
    { cause: error }
  );
}

/** What a file holds has to be a set of settings. */
function assertSettings(config: unknown, file: string): void {
  if (isObject(config)) return;
  throw new ConfigurationError(
    `Invalid legal-md configuration: ${file} must hold settings, such as "pdf: { format: Letter }"`
  );
}

async function searchIn(dir: string, searchPlaces: string[]): Promise<ProjectConfigFile | null> {
  let found: Awaited<ReturnType<ReturnType<typeof cosmiconfig>['search']>>;
  try {
    found = await cosmiconfig(MODULE_NAME, { searchPlaces }).search(dir);
  } catch (error) {
    throw unreadable(error);
  }
  if (found) assertSettings(found.config, found.filepath);
  return found as ProjectConfigFile | null;
}

let cachedConfig: LegalMdConfig | null = null;

/** Where a value of the configuration comes from, highest first. */
export type ConfigOrigin = 'environment' | 'project' | 'global' | 'default';

/** What each layer of the last configuration loaded sets, for {@link configOrigin}. */
let configLayers: Partial<Record<Exclude<ConfigOrigin, 'default'>, unknown>> = {};

function valueAt(layer: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>((value, part) => (isObject(value) ? value[part] : undefined), layer);
}

/**
 * The layer that sets a key of the configuration in effect, such as
 * `processing.highlight`: the environment, the project file, the global file, or
 * none (`default`).
 */
export function configOrigin(key: string): ConfigOrigin {
  for (const origin of ['environment', 'project', 'global'] as const) {
    if (valueAt(configLayers[origin], key) !== undefined) return origin;
  }
  return 'default';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge<T>(...objects: Array<Partial<T>>): T {
  const result: Record<string, unknown> = {};

  for (const obj of objects) {
    if (!obj || !isObject(obj)) continue;

    for (const [key, value] of Object.entries(obj)) {
      const existing = result[key];

      if (isObject(existing) && isObject(value)) {
        result[key] = deepMerge(existing, value);
      } else if (value !== undefined) {
        result[key] = value;
      }
    }
  }

  return result as T;
}

/**
 * Apply process.env overrides for developer convenience.
 * Supports: LOG_LEVEL, DEBUG, IMAGES_DIR, STYLES_DIR, DEFAULT_INPUT_DIR,
 * DEFAULT_OUTPUT_DIR, ARCHIVE_DIR, LEGAL_MD_PDF_CONNECTOR
 */
function applyEnvOverrides(config: Partial<LegalMdConfig>): Partial<LegalMdConfig> {
  if (typeof process === 'undefined' || !process.env) return config;
  const env = process.env;
  const overrides: PartialDeep<LegalMdConfig> = {};

  // Logging
  if (env.LOG_LEVEL && ['error', 'warn', 'info', 'debug'].includes(env.LOG_LEVEL)) {
    overrides.logging = {
      ...overrides.logging,
      level: env.LOG_LEVEL as LegalMdConfig['logging']['level'],
    };
  }
  if (env.DEBUG === 'true' || env.DEBUG === '1') {
    overrides.logging = { ...overrides.logging, debug: true };
  }

  // Paths
  if (env.IMAGES_DIR) overrides.paths = { ...overrides.paths, images: env.IMAGES_DIR };
  if (env.STYLES_DIR) overrides.paths = { ...overrides.paths, styles: env.STYLES_DIR };
  if (env.DEFAULT_INPUT_DIR) overrides.paths = { ...overrides.paths, input: env.DEFAULT_INPUT_DIR };
  if (env.DEFAULT_OUTPUT_DIR)
    overrides.paths = { ...overrides.paths, output: env.DEFAULT_OUTPUT_DIR };
  if (env.ARCHIVE_DIR) overrides.paths = { ...overrides.paths, archive: env.ARCHIVE_DIR };

  // PDF
  if (
    env.LEGAL_MD_PDF_CONNECTOR &&
    ['auto', 'puppeteer', 'system-chrome', 'weasyprint'].includes(env.LEGAL_MD_PDF_CONNECTOR)
  ) {
    overrides.pdf = {
      ...overrides.pdf,
      connector: env.LEGAL_MD_PDF_CONNECTOR as LegalMdConfig['pdf']['connector'],
    };
  }

  // `overrides` is PartialDeep<LegalMdConfig> - a stricter subset of
  // Partial<LegalMdConfig>. The cast bridges the two nominal types so deepMerge
  // can accept it; the runtime shape is always valid.
  return Object.keys(overrides).length > 0
    ? deepMerge(config, overrides as unknown as Partial<LegalMdConfig>)
    : config;
}

/** The parent directories of `start`, up to the home directory or the root. */
function parentDirs(start: string): string[] {
  const home = os.homedir();
  const dirs: string[] = [];
  let dir = start;
  while (dir !== home && path.dirname(dir) !== dir) {
    dir = path.dirname(dir);
    dirs.push(dir);
  }
  return dirs;
}

/**
 * Finds the project configuration: in the current directory or, failing that,
 * in the nearest parent that has one, up to the home directory.
 *
 * Configuration files that are code (`legalmd.config.js`/`.ts`) only count in
 * the current directory: being somewhere below a file is not a reason to run it.
 *
 * @throws {ConfigurationError} When a configuration file cannot be read
 */
export async function findProjectConfig(): Promise<ProjectConfigFile | null> {
  const cwd = process.cwd();
  const here = await searchIn(cwd, SEARCH_PLACES);
  if (here) return here;

  for (const dir of parentDirs(cwd)) {
    const found = await searchIn(dir, DATA_PLACES);
    if (found) return found;

    const code = EXECUTABLE_PLACES.map(place => path.join(dir, place)).find(f => fs.existsSync(f));
    if (code) {
      logger.warn(
        `Ignored ${code}: a configuration that runs code is only read from its directory`
      );
      return null;
    }
  }
  return null;
}

/**
 * Relative paths in a configuration found in a parent directory are relative to
 * that file. `.` keeps meaning the current directory, as in the defaults;
 * `paths.imports` has no such default and is always relative to the file.
 */
function rebasePaths(config: PartialDeep<LegalMdConfig>, dir: string): PartialDeep<LegalMdConfig> {
  if (!isObject(config.paths) || dir === process.cwd()) return config;

  const paths = Object.fromEntries(
    Object.entries(config.paths).map(([key, value]: [string, unknown]) => {
      if (typeof value === 'string' && path.resolve(dir, value) !== dir) {
        return [key, path.resolve(dir, value)];
      }
      if (Array.isArray(value)) {
        return [key, value.map(v => (typeof v === 'string' ? path.resolve(dir, v) : v))];
      }
      return [key, value];
    })
  );
  return { ...config, paths };
}

/**
 * Load and cache Legal Markdown configuration.
 *
 * Reads default config, optional global config, and project config using cosmiconfig,
 * then validates and caches the merged result.
 *
 * @returns Promise resolving to validated runtime configuration.
 * @throws {ConfigurationError} When a configuration file cannot be read or holds an invalid value.
 * @example
 * ```ts
 * import { loadConfig } from './config';
 *
 * const config = await loadConfig();
 * console.log(config.processing.locale);
 * ```
 */
export async function loadConfig(): Promise<LegalMdConfig> {
  if (cachedConfig) {
    return cachedConfig;
  }

  if (!hasFileSystem()) {
    return getRuntimeConfig();
  }

  const globalConfigPath = path.join(os.homedir(), '.config', 'legal-md', 'config.yaml');

  let globalConfig: PartialDeep<LegalMdConfig> = {};
  let projectConfig: PartialDeep<LegalMdConfig> = {};

  if (fs.existsSync(globalConfigPath)) {
    let loaded: unknown;
    try {
      loaded = (await cosmiconfig(MODULE_NAME).load(globalConfigPath))?.config ?? {};
    } catch (error) {
      throw unreadable(error, globalConfigPath);
    }
    assertSettings(loaded, globalConfigPath);
    globalConfig = loaded as PartialDeep<LegalMdConfig>;
  }

  const projectFile = await findProjectConfig();
  if (projectFile) {
    projectConfig = rebasePaths(
      projectFile.config as PartialDeep<LegalMdConfig>,
      path.dirname(projectFile.filepath)
    );
  }

  // DEFAULT_CONFIG is ReadonlyDeep; globalConfig/projectConfig are PartialDeep.
  // Both are structurally compatible with Partial<LegalMdConfig> but TypeScript
  // requires the cast to satisfy deepMerge's generic constraint.
  const merged = deepMerge<LegalMdConfig>(
    DEFAULT_CONFIG as unknown as Partial<LegalMdConfig>,
    globalConfig as unknown as Partial<LegalMdConfig>,
    projectConfig as unknown as Partial<LegalMdConfig>
  );

  // Layer 4: process.env overrides (for devs: LOG_LEVEL=debug npm test)
  const withEnv = applyEnvOverrides(merged) as LegalMdConfig;

  cachedConfig = validateConfig(withEnv);
  setRuntimeConfig(cachedConfig);
  configLayers = {
    environment: applyEnvOverrides({}),
    project: projectConfig,
    global: globalConfig,
  };

  return cachedConfig;
}

/**
 * Return the current runtime config (cached if loaded).
 *
 * @returns The active Legal Markdown configuration object.
 * @example
 * ```ts
 * import { getConfig } from './config';
 *
 * const config = getConfig();
 * console.log(config.paths.output);
 * ```
 */
export function getConfig(): LegalMdConfig {
  return cachedConfig ?? getRuntimeConfig();
}

/**
 * Clear loaded configuration cache and reset runtime config to defaults.
 *
 * @example
 * ```ts
 * import { clearConfigCache, loadConfig } from './config';
 *
 * clearConfigCache();
 * await loadConfig();
 * ```
 */
export function clearConfigCache(): void {
  cachedConfig = null;
  configLayers = {};
  setRuntimeConfig(DEFAULT_CONFIG);
}

export type { LegalMdConfig } from './schema.js';
export { DEFAULT_CONFIG, validateConfig } from './schema.js';
