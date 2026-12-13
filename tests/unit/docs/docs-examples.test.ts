/**
 * Docs test (T08, F35/F87): every `legal-md` invocation and every template
 * example in docs/, README.md and llms.txt is checked against the real CLI.
 *
 * Mandatory (T55): there is no report mode. One option that `--help` does not
 * know, one documented subcommand that does not exist or one example that
 * fails to process fails the suite, and so CI. The pages checked are every
 * `.md` of docs/ (except docs/archive/ and docs/audits/, which are history,
 * and docs/api/, which the build generates), README.md and llms.txt.
 *
 * Checks:
 * 1. Every option on a `legal-md ...` line in a shell code block exists in
 *    `legal-md --help` (or `init --help` / `config --help`).
 * 2. `legal-md batch` (a subcommand that does not exist) is not documented.
 * 3. Every Legal Markdown template example (fenced `markdown`/`md` block with
 *    frontmatter or template syntax) is processed with `processLegalMarkdown`.
 *    An example followed by a `text` block with its output is skipped here
 *    only on a page that the docs-outputs or docs-migration test runs (see
 *    OUTPUT_PAGES): those compare the output, errors included. On any other
 *    page every example is processed here, whether or not a block follows.
 */
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { processLegalMarkdown } from '../../../src/index';

const ROOT = resolve(__dirname, '../../..');
/** Pages whose examples, with the output shown next to them, are run and compared by another test. */
const OUTPUT_PAGES = [
  /^docs\/(features|helpers)\//,
  /^docs\/advanced\/custom-headers\.md$/,
  /^docs\/handlebars-migration\.md$/,
  /^docs\/migration-5\.0\.md$/,
];
const SHELL_LANGS = new Set(['', 'bash', 'sh', 'shell', 'console', 'zsh', 'text']);
const TEMPLATE_LANGS = new Set(['markdown', 'md', 'legal-markdown']);

function listDocs(): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      const rel = relative(ROOT, full);
      // docs/api is what typedoc generates in the build, and it copies the pages
      if (rel === 'docs/audits' || rel === 'docs/archive' || rel === 'docs/api') continue;
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.md')) out.push(rel);
    }
  };
  walk(join(ROOT, 'docs'));
  out.push('README.md', 'llms.txt');
  return out.sort();
}

interface Block {
  file: string;
  line: number;
  lang: string;
  body: string;
}

function fencedBlocks(file: string): Block[] {
  const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
  const blocks: Block[] = [];
  let open: { lang: string; line: number; fence: string; body: string[] } | null = null;
  lines.forEach((text, i) => {
    const m = /^\s*(`{3,}|~{3,})\s*([\w-]*)/.exec(text);
    if (!open && m) {
      open = { lang: m[2].toLowerCase(), line: i + 1, fence: m[1], body: [] };
    } else if (open && m && m[1][0] === open.fence[0] && m[1].length >= open.fence.length) {
      blocks.push({ file, line: open.line, lang: open.lang, body: open.body.join('\n') });
      open = null;
    } else if (open) {
      open.body.push(text);
    }
  });
  return blocks;
}

/** Commands shown in shell blocks, with `\` continuations joined. */
function invocations(block: Block): { line: number; args: string }[] {
  if (!SHELL_LANGS.has(block.lang)) return [];
  const joined = block.body.replace(/\\\n\s*/g, ' ').split('\n');
  const found: { line: number; args: string }[] = [];
  joined.forEach((raw, i) => {
    const text = raw.replace(/\s#.*$/, '').replace(/^\s*\$\s*/, '');
    const m = /(?<![\w./@-])legal-md(?=\s|$)(.*)$/.exec(text);
    if (!m) return;
    const args = m[1].split(/\s(?:\|\||\||&&|;|>>?|<)\s/)[0];
    found.push({ line: block.line + 1 + i, args });
  });
  return found;
}

function helpOptions(): Set<string> {
  const known = new Set(['-h', '--help', '-V', '--version']);
  for (const sub of [[], ['init'], ['config']]) {
    const res = spawnSync(
      process.execPath,
      ['--import', 'tsx', 'src/cli/index.ts', ...sub, '--help'],
      { cwd: ROOT, encoding: 'utf8' }
    );
    for (const m of (res.stdout ?? '').matchAll(/^\s{2}((?:-\w, )?--[\w-]+|-\w)/gm)) {
      for (const flag of m[1].split(', ')) known.add(flag.trim());
    }
    for (const m of (res.stdout ?? '').matchAll(/^\s{2}-\w, (--[\w-]+)/gm)) known.add(m[1]);
  }
  return known;
}

function isTemplateExample(body: string): boolean {
  return /^---\s*$/m.test(body) && /\{\{|^l+\.\s|\[[^\]]+\]\{|@import|\|\w+\|/m.test(body);
}

describe('docs: CLI invocations and template examples', () => {
  const files = listDocs();
  const blocks = files.flatMap(fencedBlocks);

  it('checks the pages that carry the commands and the examples', () => {
    expect(files).toEqual(
      expect.arrayContaining([
        'README.md',
        'llms.txt',
        'docs/cli_reference.md',
        'docs/migration-5.0.md',
        'docs/handlebars-migration.md',
      ])
    );
    expect(files.filter(f => /^docs\/(archive|audits|api)\//.test(f))).toEqual([]);
  });

  it('every documented legal-md option exists in --help', () => {
    const known = helpOptions();
    expect(known.size).toBeGreaterThan(30);

    let total = 0;
    const unknown: string[] = [];
    for (const block of blocks) {
      for (const { line, args } of invocations(block)) {
        total++;
        if (/^\s+batch\b/.test(args)) unknown.push(`${block.file}:${line} subcommand batch`);
        for (const m of args.matchAll(/(?:^|\s)(--?[A-Za-z][\w-]*)/g)) {
          if (!known.has(m[1])) unknown.push(`${block.file}:${line} ${m[1]}`);
        }
      }
    }
    expect(total).toBeGreaterThan(20);

    const byFile = new Map<string, number>();
    for (const u of unknown) {
      const f = u.split(':')[0];
      byFile.set(f, (byFile.get(f) ?? 0) + 1);
    }
    console.info(
      `[docs] ${total} legal-md invocations, ${unknown.length} unknown options/subcommands\n` +
        [...byFile].map(([f, n]) => `  ${n}\t${f}`).join('\n') +
        (unknown.length > 0 ? `\n${unknown.map(u => `  ${u}`).join('\n')}` : '')
    );
    expect(unknown).toEqual([]);
  });

  it('documents no npm command that npm 11 (the one of Node 24) no longer has', () => {
    // `npm bin` was removed in npm 9: `npm prefix -g` gives the global prefix
    const found = blocks
      .filter(block => SHELL_LANGS.has(block.lang))
      .flatMap(block =>
        block.body
          .split('\n')
          .map((text, i) => ({ text, line: block.line + 1 + i, file: block.file }))
          .filter(({ text }) => /\bnpm\s+bin\b/.test(text))
          .map(({ file, line }) => `${file}:${line} npm bin`)
      );
    expect(found).toEqual([]);
  });

  it('every template example processes without error', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'docs-examples-'));
    const failures: string[] = [];
    let total = 0;
    let processed = 0;
    try {
      for (const [index, block] of blocks.entries()) {
        if (!TEMPLATE_LANGS.has(block.lang) || !isTemplateExample(block.body)) continue;
        total++;
        const next = blocks[index + 1];
        if (
          next?.file === block.file &&
          next.lang === 'text' &&
          OUTPUT_PAGES.some(page => page.test(block.file))
        ) {
          continue;
        }
        // A force_commands example would write files; none of them may run here.
        if (/force_commands/.test(block.body)) continue;
        processed++;
        try {
          await processLegalMarkdown(block.body, { basePath: dir });
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          failures.push(`${block.file}:${block.line} ${msg.split('\n')[0]}`);
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(total).toBeGreaterThan(10);
    console.info(
      `[docs] ${total} template examples (${processed} processed here, the rest by the docs-outputs and docs-migration tests), ${failures.length} fail to process`
    );
    if (failures.length > 0) console.info(failures.map(f => `  ${f}`).join('\n'));
    expect(failures).toEqual([]);
  });
});
