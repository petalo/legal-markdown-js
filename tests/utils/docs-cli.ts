/**
 * Helpers of the docs tests of T69: read a page, find the fenced blocks of a
 * page, and run the CLI (from the sources) in a directory of its own.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { getBestCliPath } from './cli-paths';

export const ROOT = resolve(__dirname, '../..');
const CLI = getBestCliPath();

export const page = (file: string): string => readFileSync(join(ROOT, file), 'utf8');

export interface Fence {
  line: number;
  lang: string;
  body: string;
}

export function fences(text: string): Fence[] {
  const found: Fence[] = [];
  let open: { fence: string; lang: string; line: number; body: string[] } | null = null;
  text.split('\n').forEach((raw, i) => {
    const m = /^(`{3,}|~{3,})\s*([\w-]*)/.exec(raw);
    if (!open && m) open = { fence: m[1], lang: m[2].toLowerCase(), line: i + 1, body: [] };
    else if (open && m && m[1][0] === open.fence[0] && m[1].length >= open.fence.length) {
      found.push({ line: open.line, lang: open.lang, body: open.body.join('\n') });
      open = null;
    } else if (open) open.body.push(raw);
  });
  return found;
}

export function legalMd(dir: string, args: string[]) {
  const run = spawnSync(process.execPath, [CLI, ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, HOME: dir, NO_COLOR: '1', LOG_LEVEL: 'warn' },
    timeout: 120000,
  });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

export function tempDir(): string {
  return realpathSync(mkdtempSync(join(tmpdir(), 'docs-t69-')));
}
