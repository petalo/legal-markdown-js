/**
 * Docs test (T50, F6/F42/F20/F56/F57/F87): every Legal Markdown example in
 * docs/features/, docs/helpers/ and docs/advanced/custom-headers.md and docs/handlebars-migration.md that is
 * followed by an output block prints that output.
 *
 * Conventions of those pages:
 *
 * - A fenced `markdown` block followed by a fenced `text` block is an example
 *   and its output. Only blank lines or one short line ending in `:` may sit
 *   between them.
 * - An output that starts with `Error:` is the message the example must fail
 *   with (the text after `Error:` must be part of it).
 * - `<!-- file: path -->` right before a fenced block writes that block to
 *   `path` in the directory of the page instead of processing it, so a later
 *   example can `@import` it. Files last until the end of the page.
 * - `<!-- options: {...} -->` right before an example gives it processing
 *   options (`noReset`, `noIndent`, `noMixins`...).
 * - The clock stands at 2025-10-26, so `@today` prints the same date as the
 *   examples do.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { processLegalMarkdown } from '../../../src/index';

const ROOT = resolve(__dirname, '../../..');
const PAGES = [
  ...['docs/features', 'docs/helpers'].flatMap(dir =>
    readdirSync(join(ROOT, dir))
      .filter(name => name.endsWith('.md'))
      .map(name => `${dir}/${name}`)
  ),
  'docs/advanced/custom-headers.md',
  'docs/handlebars-migration.md',
].sort();

interface Fence {
  line: number;
  lang: string;
  body: string;
  /** The HTML comment right before the fence, if any */
  comment?: string;
  /** What sits between the previous fence and this one */
  between: string[];
}

function fences(text: string): Fence[] {
  const lines = text.split('\n');
  const found: Fence[] = [];
  let open: { fence: string; lang: string; line: number; body: string[] } | null = null;
  let between: string[] = [];
  lines.forEach((raw, i) => {
    const m = /^(`{3,}|~{3,})\s*([\w-]*)/.exec(raw);
    if (!open && m) {
      const nonBlank = between.filter(l => l.trim() !== '');
      const comment = /^<!--\s*([\s\S]*?)\s*-->$/.exec(nonBlank[nonBlank.length - 1] ?? '')?.[1];
      found.push({ line: i + 1, lang: m[2].toLowerCase(), body: '', comment, between });
      open = { fence: m[1], lang: m[2], line: i + 1, body: [] };
      between = [];
    } else if (open && m && m[1][0] === open.fence[0] && m[1].length >= open.fence.length) {
      found[found.length - 1].body = open.body.join('\n');
      open = null;
    } else if (open) {
      open.body.push(raw);
    } else {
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
  return (
    text.length === 0 || (text.length === 1 && /:\s*$|^#+\s/.test(text[0]) && text[0].length < 60)
  );
}

/** The examples of a page: a `markdown` fence followed by its `text` output. */
function examplesOf(all: Fence[]): { fence: Fence; output: Fence }[] {
  const found: { fence: Fence; output: Fence }[] = [];
  all.forEach((fence, i) => {
    const next = all[i + 1];
    const isInput = fence.lang === 'markdown' || fence.lang === 'md';
    if (
      isInput &&
      next?.lang === 'text' &&
      adjacent(next.between) &&
      !/^file:/.test(fence.comment ?? '')
    ) {
      found.push({ fence, output: next });
    }
  });
  return found;
}

describe('docs: examples print the output shown next to them', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 9, 26, 12, 0, 0));
  });
  afterAll(() => vi.useRealTimers());

  for (const page of PAGES) {
    const all = fences(readFileSync(join(ROOT, page), 'utf8'));
    const examples = examplesOf(all);

    it(`${page}: ${examples.length} examples`, async () => {
      const dir = mkdtempSync(join(tmpdir(), 'docs-outputs-'));
      const failures: string[] = [];
      try {
        // Files that the examples import, written in page order
        for (const fence of all) {
          const file = /^file:\s*(\S.*)$/.exec(fence.comment ?? '')?.[1];
          if (!file) continue;
          mkdirSync(dirname(join(dir, file)), { recursive: true });
          writeFileSync(join(dir, file), fence.body + '\n');
        }
        for (const { fence, output } of examples) {
          const where = `${relative(ROOT, join(ROOT, page))}:${fence.line}`;
          const json = /^options:\s*(\{.*\})$/.exec(fence.comment ?? '')?.[1];
          const options = json ? JSON.parse(json) : {};
          const expected = output.body.trim();
          try {
            const result = await processLegalMarkdown(fence.body, { basePath: dir, ...options });
            if (expected.startsWith('Error:')) {
              failures.push(`${where} should fail with "${expected.slice(6).trim()}"`);
            } else if (trimLines(result.content) !== trimLines(expected)) {
              failures.push(
                `${where}\n--- shown\n${trimLines(expected)}\n--- printed\n${trimLines(result.content)}`
              );
            }
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (!expected.startsWith('Error:') || !message.includes(expected.slice(6).trim())) {
              failures.push(`${where} threw: ${message}\n--- shown\n${expected}`);
            }
          }
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
      expect(failures).toEqual([]);
    });
  }

  it('has examples', () => {
    const total = PAGES.map(
      page => examplesOf(fences(readFileSync(join(ROOT, page), 'utf8'))).length
    );
    expect(total.reduce((a, b) => a + b, 0)).toBeGreaterThan(80);
  });
});
