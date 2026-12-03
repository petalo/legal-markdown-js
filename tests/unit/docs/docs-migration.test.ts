/**
 * Docs test (T55): every change in docs/migration-5.0.md has a before and an
 * after that this test runs.
 *
 * Conventions of the page (a variant of those of docs-outputs.test.ts, with
 * the exit codes and the warnings that the migration is about):
 *
 * - A fenced `markdown` block followed by a fenced `text` block is a library
 *   example and its output. Only blank lines or one short line ending in `:`
 *   may sit between them. In the output block:
 *   - `Error (exit N): fragment` is the error the example must fail with: the
 *     message holds the fragment and the CLI would exit with N.
 *   - a line `warning: fragment` is a warning that `result.warnings` holds. It
 *     is not part of the output that is compared.
 * - A fenced `bash` block with one `legal-md` command followed by a fenced
 *   `text` block is a CLI example. It runs in a fresh directory that holds the
 *   `<!-- file: path -->` blocks of its section. In the output block:
 *   - `exit N` is the exit code (0 when the line is absent),
 *   - `output has: text` is a line of text that stdout or stderr holds,
 *   - `file: path` and `no file: path` say whether a file exists afterwards,
 *   - `file has: path | text` says that the file holds the text.
 * - `<!-- file: path -->` right before a fenced block writes that block to
 *   `path`; `<!-- options: {...} -->` gives an example processing options.
 * - `<!-- removed-exports -->` right before a `text` block with one name per
 *   line says that the package no longer exports those names.
 * - The clock stands at 2025-10-26, so `@today` prints the same date as the
 *   examples do. The suite runs in three time zones in CI: no example may
 *   depend on one.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import * as lib from '../../../src/index';
import { processLegalMarkdown } from '../../../src/index';
import { exitCodeFor } from '../../../src/cli/exit-codes';

const ROOT = resolve(__dirname, '../../..');
const PAGE = 'docs/migration-5.0.md';

interface Fence {
  line: number;
  lang: string;
  body: string;
  /** The HTML comment right before the fence, if any */
  comment?: string;
  /** What sits between the previous fence and this one */
  between: string[];
  /** Number of `##` headings above the fence: the section it belongs to */
  section: number;
}

function fences(text: string): Fence[] {
  const lines = text.split('\n');
  const found: Fence[] = [];
  let open: { fence: string; body: string[] } | null = null;
  let between: string[] = [];
  let section = 0;
  lines.forEach((raw, i) => {
    const m = /^(`{3,}|~{3,})\s*([\w-]*)/.exec(raw);
    if (!open && m) {
      const nonBlank = between.filter(l => l.trim() !== '');
      const comment = /^<!--\s*([\s\S]*?)\s*-->$/.exec(nonBlank[nonBlank.length - 1] ?? '')?.[1];
      found.push({ line: i + 1, lang: m[2].toLowerCase(), body: '', comment, between, section });
      open = { fence: m[1], body: [] };
      between = [];
    } else if (open && m && m[1][0] === open.fence[0] && m[1].length >= open.fence.length) {
      found[found.length - 1].body = open.body.join('\n');
      open = null;
    } else if (open) {
      open.body.push(raw);
    } else {
      if (/^##\s/.test(raw)) section++;
      between.push(raw);
    }
  });
  return found;
}

const trimLines = (text: string): string =>
  text
    .split('\n')
    .map(line => line.trimEnd())
    .join('\n')
    .trim();

/** Only blank lines or one short line ending in a colon between an example and its output. */
function adjacent(between: string[]): boolean {
  const text = between.filter(line => line.trim() !== '');
  return text.length === 0 || (text.length === 1 && /:\s*$/.test(text[0]) && text[0].length < 80);
}

function pairs(
  all: Fence[],
  isInput: (fence: Fence) => boolean
): { fence: Fence; output: Fence }[] {
  const found: { fence: Fence; output: Fence }[] = [];
  all.forEach((fence, i) => {
    const next = all[i + 1];
    if (isInput(fence) && next?.lang === 'text' && adjacent(next.between)) {
      found.push({ fence, output: next });
    }
  });
  return found;
}

const isLibraryExample = (f: Fence): boolean =>
  (f.lang === 'markdown' || f.lang === 'md') && !/^file:/.test(f.comment ?? '');
const isCliExample = (f: Fence): boolean => f.lang === 'bash' && /(^|\n)legal-md\s/.test(f.body);

/** Words of a command line, with single and double quotes. */
function words(command: string): string[] {
  return [...command.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]);
}

const text = readFileSync(join(ROOT, PAGE), 'utf8');
const all = fences(text);
const libraryExamples = pairs(all, isLibraryExample);
const cliExamples = pairs(all, isCliExample);

function writeFiles(dir: string, blocks: Fence[]): void {
  for (const block of blocks) {
    const file = /^file:\s*(\S.*)$/.exec(block.comment ?? '')?.[1];
    if (!file) continue;
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), block.body + '\n');
  }
}

describe('docs: the migration page shows what 5.0 does with the old documents', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 9, 26, 12, 0, 0));
  });
  afterAll(() => vi.useRealTimers());

  it('has examples of both kinds', () => {
    expect(libraryExamples.length).toBeGreaterThan(30);
    expect(cliExamples.length).toBeGreaterThan(8);
  });

  it(`${PAGE}: every library example prints its output, fails or warns as shown`, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'docs-migration-'));
    const failures: string[] = [];
    try {
      writeFiles(dir, all);
      for (const { fence, output } of libraryExamples) {
        const where = `${PAGE}:${fence.line}`;
        const json = /^options:\s*(\{.*\})$/.exec(fence.comment ?? '')?.[1];
        const options = json ? JSON.parse(json) : {};
        const shown = output.body.trim();
        const error = /^Error \(exit (\d)\):\s*(.*)$/s.exec(shown);
        try {
          const result = await processLegalMarkdown(fence.body, { basePath: dir, ...options });
          if (error) {
            failures.push(`${where} should fail with "${error[2]}"`);
            continue;
          }
          const expectedWarnings = shown
            .split('\n')
            .filter(l => l.startsWith('warning: '))
            .map(l => l.slice('warning: '.length));
          const expected = shown
            .split('\n')
            .filter(l => !l.startsWith('warning: '))
            .join('\n');
          if (trimLines(result.content) !== trimLines(expected)) {
            failures.push(
              `${where}\n--- shown\n${trimLines(expected)}\n--- printed\n${trimLines(result.content)}`
            );
          }
          for (const fragment of expectedWarnings) {
            if (!result.warnings.some(w => w.includes(fragment))) {
              failures.push(
                `${where} should warn "${fragment}"; warnings: ${JSON.stringify(result.warnings)}`
              );
            }
          }
          if (expectedWarnings.length === 0 && result.warnings.length > 0 && !/warn/.test(shown)) {
            // An example that warns must say so: the page is about what shows
            failures.push(`${where} warns and does not say it: ${JSON.stringify(result.warnings)}`);
          }
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          if (!error) {
            failures.push(`${where} threw: ${message}\n--- shown\n${shown}`);
          } else {
            if (exitCodeFor(e) !== Number(error[1])) {
              failures.push(`${where} exits with ${exitCodeFor(e)}, shown ${error[1]}: ${message}`);
            }
            if (!message.includes(error[2].trim())) {
              failures.push(`${where} message "${message}" lacks "${error[2].trim()}"`);
            }
          }
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(failures).toEqual([]);
  });

  it(`${PAGE}: every CLI example exits and writes as shown`, () => {
    const failures: string[] = [];
    const tsx = join(ROOT, 'node_modules/tsx/dist/loader.mjs');
    for (const { fence, output } of cliExamples) {
      const where = `${PAGE}:${fence.line}`;
      const dir = mkdtempSync(join(tmpdir(), 'docs-migration-cli-'));
      try {
        writeFiles(
          dir,
          all.filter(f => f.section === fence.section)
        );
        const command = fence.body
          .split('\n')
          .map(l => l.trim())
          .find(l => /^legal-md\s/.test(l))!;
        const args = words(command).slice(1);
        const run = spawnSync(
          process.execPath,
          ['--import', tsx, join(ROOT, 'src/cli/index.ts'), ...args],
          {
            cwd: dir,
            encoding: 'utf8',
            env: { ...process.env, HOME: dir, LOG_LEVEL: 'warn' },
            timeout: 60000,
          }
        );
        const both = `${run.stdout}\n${run.stderr}`;
        const lines = output.body
          .split('\n')
          .map(l => l.trim())
          .filter(Boolean);
        const wantExit = Number(lines.find(l => /^exit \d$/.test(l))?.slice(5) ?? 0);
        if (run.status !== wantExit) {
          failures.push(`${where} exits with ${run.status}, shown ${wantExit}\n${both}`);
        }
        for (const line of lines) {
          let m: RegExpExecArray | null;
          if ((m = /^output has:\s*(.*)$/.exec(line))) {
            if (!both.includes(m[1])) failures.push(`${where} output lacks "${m[1]}"\n${both}`);
          } else if ((m = /^file:\s*(.*)$/.exec(line))) {
            if (!existsSync(join(dir, m[1]))) failures.push(`${where} did not write ${m[1]}`);
          } else if ((m = /^no file:\s*(.*)$/.exec(line))) {
            if (existsSync(join(dir, m[1]))) failures.push(`${where} wrote ${m[1]}`);
          } else if ((m = /^file has:\s*(\S+)\s*\|\s*(.*)$/.exec(line))) {
            const body = existsSync(join(dir, m[1])) ? readFileSync(join(dir, m[1]), 'utf8') : '';
            if (!body.includes(m[2])) failures.push(`${where} ${m[1]} lacks "${m[2]}"\n${body}`);
          } else if (!/^exit \d$/.test(line)) {
            failures.push(`${where} unknown line in the output block: ${line}`);
          }
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
    expect(failures).toEqual([]);
  }, 300000);

  it(`${PAGE}: the exports it lists as removed are gone from the package`, () => {
    const blocks = all.filter(f => f.comment === 'removed-exports');
    expect(blocks.length).toBeGreaterThan(0);
    const names = blocks.flatMap(b =>
      b.body
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean)
    );
    expect(names.length).toBeGreaterThan(10);
    const exported = new Set(Object.keys(lib));
    expect(names.filter(name => exported.has(name))).toEqual([]);
  });

  it('the package says what the page says about Node, the entry and the install', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    expect(pkg.engines.node).toBe('>=24');
    expect(pkg.type).toBe('module');
    expect(Object.keys(pkg.exports)).toEqual(['.', './package.json']);
    expect(pkg.exports['.']).not.toHaveProperty('require');
    expect(pkg.scripts).not.toHaveProperty('postinstall');
    expect(Object.keys(pkg.bin).sort()).toEqual(
      ['legal-markdown-js', 'legal-md', 'legal-md-playground', 'legal-md-ui'].sort()
    );
  });
});
