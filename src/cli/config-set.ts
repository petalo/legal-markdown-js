/**
 * `legal-md config set`: writes one value to the configuration file in effect.
 *
 * @module
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import {
  clearConfigCache,
  DEFAULT_CONFIG,
  findProjectConfig,
  loadConfig,
  validateConfig,
} from '../config/index.js';
import { UsageError } from './exit-codes.js';

type ConfigObject = Record<string, unknown>;

function isRecord(value: unknown): value is ConfigObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The value at a dot path, or `undefined`. */
export function getByPath(source: unknown, keyPath: string): unknown {
  let current: unknown = source;
  for (const segment of keyPath.split('.').filter(Boolean)) {
    if (!isRecord(current) || !Object.hasOwn(current, segment)) return undefined;
    current = current[segment];
  }
  return current;
}

/** A copy of `source` with the value at a dot path replaced. */
function withValue(source: unknown, [key, ...rest]: string[], value: unknown): ConfigObject {
  const base = isRecord(source) ? source : {};
  return { ...base, [key]: rest.length > 0 ? withValue(base[key], rest, value) : value };
}

/** Every setting, as a dot path. */
function knownKeys(source: ConfigObject, prefix = ''): string[] {
  return Object.entries(source).flatMap(([key, value]) =>
    isRecord(value) ? knownKeys(value, `${prefix}${key}.`) : [`${prefix}${key}`]
  );
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        row[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    previous = row;
  }
  return previous[b.length];
}

function assertKnownKey(key: string): void {
  const keys = knownKeys(DEFAULT_CONFIG as unknown as ConfigObject);
  if (keys.includes(key)) return;

  const section = keys.filter(known => known.startsWith(`${key}.`));
  if (section.length > 0) {
    throw new UsageError(`"${key}" is not a setting but a group of them: ${section.join(', ')}`);
  }
  const [nearest] = keys
    .map(known => ({ known, distance: editDistance(key, known) }))
    .sort((a, b) => a.distance - b.distance);
  const hint =
    nearest.distance <= 3 ? `Did you mean "${nearest.known}"?` : 'See: legal-md config show';
  throw new UsageError(`unknown configuration key "${key}". ${hint}`);
}

/** The typed value of a setting, from what was written on the command line. */
function parseValue(key: string, raw: string): unknown {
  const current = getByPath(DEFAULT_CONFIG, key);
  let value: unknown = raw.trim();
  if (typeof current === 'boolean') {
    if (value !== 'true' && value !== 'false') {
      throw new UsageError(`${key} must be true or false, not "${raw}"`);
    }
    return value === 'true';
  }
  if (Array.isArray(current)) {
    try {
      value = JSON.parse(raw);
    } catch {
      throw new UsageError(`${key} must be a list, for example '["./shared"]', not "${raw}"`);
    }
  } else if (value === '') {
    throw new UsageError(`${key} cannot be empty`);
  }

  try {
    validateConfig(withValue(DEFAULT_CONFIG, key.split('.'), value));
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
  return value;
}

/** Reads a configuration file, changes one value and writes it in the same format. */
function updateFile(file: string, key: string, value: unknown): void {
  const name = path.basename(file);
  if (/\.(?:js|ts)$/.test(name)) {
    throw new UsageError(
      `the configuration in effect is ${file}, which is code: edit ${key} there instead`
    );
  }

  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const segments = key.split('.');
  let json: unknown;
  let isJson = name.endsWith('.json');
  if (isJson || name === '.legalmdrc') {
    try {
      json = JSON.parse(text || '{}');
      isJson ||= text.trim() !== '';
    } catch (error) {
      // .legalmdrc is YAML or JSON
      if (isJson) throw error;
    }
  }

  let content: string;
  if (isJson) {
    const indent = /^[ \t]+(?=")/m.exec(text)?.[0] ?? 2;
    const updated = withValue(
      json,
      name === 'package.json' ? ['legalmd', ...segments] : segments,
      value
    );
    content =
      JSON.stringify(updated, null, indent) + (text === '' || text.endsWith('\n') ? '\n' : '');
  } else {
    content = yaml.dump(withValue(yaml.load(text), segments, value), { lineWidth: 120 });
  }

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

/**
 * Sets one value in the configuration file in effect.
 *
 * @param key - Dot path of a setting
 * @param raw - The value as written on the command line
 * @param target - `globalPath` to write the global file; `defaultPath` is the
 * project file to create when there is none
 * @returns The file written, and whether the value is the one in effect
 * @throws {UsageError} When the key or the value is not valid
 */
export async function setConfigValue(
  key: string,
  raw: string,
  target: { globalPath?: string; defaultPath: string }
): Promise<{ file: string; effective: boolean }> {
  assertKnownKey(key);
  const value = parseValue(key, raw);
  const file = target.globalPath ?? (await findProjectConfig())?.filepath ?? target.defaultPath;
  updateFile(file, key, value);

  clearConfigCache();
  const inEffect = getByPath(await loadConfig(), key);
  const fromFile = typeof value === 'string' ? path.resolve(path.dirname(file), value) : value;
  const effective = [value, fromFile].some(v => JSON.stringify(v) === JSON.stringify(inEffect));
  return { file, effective: effective || Array.isArray(value) };
}
