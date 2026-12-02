/**
 * @fileoverview Shared golden harness for the spec and snapshot runners.
 *
 * Both runners send each fixture through `processLegalMarkdown` (the public
 * library seam) and compare:
 *
 * - `expected.md` byte for byte: line endings, trailing whitespace and the
 *   final newline are part of the expectation. Nothing is normalised.
 * - `expected-metadata.yaml`, when present, structurally. Dates are compared
 *   by value (ISO string), so changing a date in the file turns the test red.
 * - `expected.html` (spec), against the `<body>` of the clean HTML, and
 *   `expected.highlight.html`, when present, against the review variant. They are
 *   compared as trees: the blanks that HTML ignores do not count.
 *
 * See `tests/golden/README.md` for the fixture layout and the rules that
 * separate spec fixtures (hand-written) from snapshots (characterisation).
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';
import yaml from 'js-yaml';
import { CalendarDate, generateHtml, processLegalMarkdown } from '../../src/index';
import type { LegalMarkdownOptions } from '../../src/types';

export type FixtureConfig = {
  /** Passed to `processLegalMarkdown` (only processor option keys). */
  options?: LegalMarkdownOptions;
  /** Merged over the input's frontmatter before processing. */
  metadata?: Record<string, unknown>;
  /** The fixture expects `processLegalMarkdown` to reject with this message. */
  expectedError?: { pattern: string };
  /** Skip the fixture. */
  skip?: boolean | { reason?: string };
  /**
   * Spec fixtures only: the expectation is correct but the code does not meet
   * it yet. The test runs with `it.fails`, so it stays green while the output
   * differs and turns red as soon as it matches; the task named here then
   * removes this block.
   */
  expectedFailure?: { task: string; reason: string };
};

export type FixtureCase = {
  id: string;
  fixtureDir: string;
  inputPath: string;
  expectedPath: string;
  expectedMetadataPath: string;
  expectedHtmlPath: string;
  expectedHighlightPath: string;
  config: FixtureConfig;
};

export type FixtureResult = {
  content: string;
  metadata: Record<string, unknown>;
};

/** Fixed clock for every golden fixture: 2026-03-04 at noon, local time ("today" is the local date). */
export const GOLDEN_FIXED_DATE = new Date(2026, 2, 4, 12);

/** Keys a fixture may set under `options`. */
export const LEGAL_PROCESSOR_OPTION_KEYS = new Set([
  'basePath',
  'enableFieldTracking',
  'astFieldTracking',
  'logicBranchHighlighting',
  'debug',
  'validatePluginOrder',
  'additionalMetadata',
  'disableCrossReferences',
  'disableFieldTracking',
  'exportMetadata',
  'exportFormat',
  'exportPath',
  'yamlOnly',
  'noHeaders',
  'noClauses',
  'noReferences',
  'noImports',
  'noMixins',
  'noReset',
  'noIndent',
  'importTracing',
  'logImportOperations',
  'disableFrontmatterMerge',
]);

const CONFIG_KEYS = new Set(['options', 'metadata', 'expectedError', 'skip', 'expectedFailure']);

/**
 * Converts a value into plain data for comparison and YAML output. Dates
 * become their ISO string: `Object.entries(date)` is empty, so without this
 * step every date compared equal to every other date.
 */
export function normalizeForYaml(input: unknown): unknown {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? 'Invalid Date' : input.toISOString();
  }

  // Compares as the YAML date of `expected-metadata.yaml`, not as text
  if (input instanceof CalendarDate) {
    return input.display?.explicit ? input.toJSON() : `${input.toISO()}T00:00:00.000Z`;
  }

  if (input instanceof Map) {
    return Object.fromEntries(
      Array.from(input.entries()).map(([key, nested]) => [key, normalizeForYaml(nested)])
    );
  }

  if (Array.isArray(input)) {
    return input.map(item => normalizeForYaml(item));
  }

  if (input && typeof input === 'object') {
    return Object.fromEntries(
      Object.entries(input as Record<string, unknown>).map(([key, nested]) => [
        key,
        normalizeForYaml(nested),
      ])
    );
  }

  return input;
}

export function toYaml(value: unknown): string {
  return yaml.dump(normalizeForYaml(value ?? {}), {
    sortKeys: true,
    lineWidth: -1,
    noRefs: true,
  });
}

function loadFixtureConfig(configPath: string): FixtureConfig {
  if (!fs.existsSync(configPath)) {
    return {};
  }

  const parsed = yaml.load(fs.readFileSync(configPath, 'utf8'));
  if (!parsed || typeof parsed !== 'object') {
    return {};
  }

  for (const key of Object.keys(parsed)) {
    if (!CONFIG_KEYS.has(key)) {
      throw new Error(`${configPath}: unknown config key '${key}'`);
    }
  }

  return parsed as FixtureConfig;
}

function parseLeadingFrontmatter(input: string): {
  metadata: Record<string, unknown>;
  body: string;
} {
  const frontmatterMatch = input.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!frontmatterMatch) {
    return { metadata: {}, body: input };
  }

  const loaded = yaml.load(frontmatterMatch[1]);
  const parsed = loaded && typeof loaded === 'object' ? (loaded as Record<string, unknown>) : {};

  return { metadata: parsed, body: input.slice(frontmatterMatch[0].length) };
}

function applyMetadataOverride(input: string, override?: Record<string, unknown>): string {
  if (!override || Object.keys(override).length === 0) {
    return input;
  }

  const { metadata: existingMetadata, body } = parseLeadingFrontmatter(input);
  const serialized = toYaml({ ...existingMetadata, ...override }).replace(/\n+$/g, '');

  return `---\n${serialized}\n---\n${body}`;
}

export function fixtureSkipReason(skipValue: FixtureConfig['skip']): string | null {
  if (!skipValue) return null;
  if (skipValue === true) return 'skipped by fixture config';
  return skipValue.reason || 'skipped by fixture config';
}

/**
 * Lists the fixture directories under `root`, sorted by name.
 *
 * @param requireExpected - When false (snapshot update mode), a missing
 *   `expected.md` is allowed because the run will write it.
 */
export function discoverFixtures(root: string, requireExpected = true): FixtureCase[] {
  if (!fs.existsSync(root)) {
    return [];
  }

  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => {
      const fixtureDir = path.join(root, entry.name);
      const inputPath = path.join(fixtureDir, 'input.md');
      const expectedPath = path.join(fixtureDir, 'expected.md');

      if (!fs.existsSync(inputPath)) {
        throw new Error(`Fixture '${entry.name}' is missing required input.md`);
      }
      if (requireExpected && !fs.existsSync(expectedPath)) {
        throw new Error(`Fixture '${entry.name}' is missing required expected.md`);
      }

      return {
        id: entry.name,
        fixtureDir,
        inputPath,
        expectedPath,
        expectedMetadataPath: path.join(fixtureDir, 'expected-metadata.yaml'),
        expectedHtmlPath: path.join(fixtureDir, 'expected.html'),
        expectedHighlightPath: path.join(fixtureDir, 'expected.highlight.html'),
        config: loadFixtureConfig(path.join(fixtureDir, 'config.yaml')),
      } satisfies FixtureCase;
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Returns `[fixture, key]` pairs for option keys outside the allow-list. */
export function unknownOptionKeys(fixtures: FixtureCase[]): Array<{ fixture: string; key: string }> {
  const mismatches: Array<{ fixture: string; key: string }> = [];
  for (const fixture of fixtures) {
    for (const key of Object.keys(fixture.config.options ?? {})) {
      if (!LEGAL_PROCESSOR_OPTION_KEYS.has(key)) {
        mismatches.push({ fixture: fixture.id, key });
      }
    }
  }
  return mismatches;
}

/** Runs one fixture through the library. Input bytes are passed unchanged. */
export async function runFixture(fixture: FixtureCase): Promise<FixtureResult> {
  const rawInput = await fsp.readFile(fixture.inputPath, 'utf8');
  const input = applyMetadataOverride(rawInput, fixture.config.metadata);
  const result = await processLegalMarkdown(input, {
    ...(fixture.config.options ?? {}),
    basePath: fixture.fixtureDir,
  });

  return {
    content: String(result.content),
    metadata: (result.metadata ?? {}) as Record<string, unknown>,
  };
}

/** Starts processing with the fixture's input, for `expectedError` cases. */
export async function runFixtureExpectingError(fixture: FixtureCase): Promise<unknown> {
  const rawInput = await fsp.readFile(fixture.inputPath, 'utf8');
  const input = applyMetadataOverride(rawInput, fixture.config.metadata);
  return processLegalMarkdown(input, {
    ...(fixture.config.options ?? {}),
    basePath: fixture.fixtureDir,
  });
}

export async function readExpectedMetadata(fixture: FixtureCase): Promise<unknown | undefined> {
  if (!fs.existsSync(fixture.expectedMetadataPath)) {
    return undefined;
  }
  const raw = await fsp.readFile(fixture.expectedMetadataPath, 'utf8');
  return normalizeForYaml(yaml.load(raw) ?? {});
}

/** The content of the `<body>` that a fixture generates, as it is compared. */
export async function runFixtureHtml(
  fixture: FixtureCase,
  includeHighlighting: boolean
): Promise<string> {
  const rawInput = await fsp.readFile(fixture.inputPath, 'utf8');
  const input = applyMetadataOverride(rawInput, fixture.config.metadata);
  const html = await generateHtml(input, {
    ...(fixture.config.options ?? {}),
    basePath: fixture.fixtureDir,
    includeHighlighting,
  });
  return normalizeHtml(cheerio.load(html)('body').html() ?? '');
}

const BLOCKS = new Set(
  'blockquote div h1 h2 h3 h4 h5 h6 hr li ol p pre table tbody td th thead tr ul br'.split(' ')
);

/**
 * Writes HTML one element per line, without the blanks that a page does not show:
 * runs of them are one, and there are none at the edges of a block.
 */
export function normalizeHtml(html: string): string {
  const $ = cheerio.load(html, null, false);
  const write = (node: AnyNode, inPre: boolean): string => {
    if (node.type === 'text') return inPre ? $.html(node) : $.html(node).replace(/[ \t\r\n]+/g, ' ');
    if (node.type !== 'tag' && node.type !== 'script' && node.type !== 'style') return $.html(node);
    const attributes = Object.entries(node.attribs)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, value]) => ` ${name}="${value}"`)
      .join('');
    const pre = inPre || node.name === 'pre';
    const content = node.children.map(child => write(child, pre)).join('');
    const element = `<${node.name}${attributes}>${content}</${node.name}>`;
    return BLOCKS.has(node.name) ? `\n${element}\n` : element;
  };
  return $.root()
    .contents()
    .toArray()
    .map(node => write(node, false))
    .join('')
    .split(/(<pre[^]*?<\/pre>)/)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part
            .replace(/(<(?:blockquote|div|h\d|li|ol|p|t\w+|ul)\b[^>]*>)[ \n]*/g, '$1\n')
            .replace(/[ \n]*(<\/(?:blockquote|div|h\d|li|ol|p|t\w+|ul)>)/g, '\n$1')
            .replace(/ *\n[ \n]*/g, '\n')
    )
    .join('')
    .trim();
}
