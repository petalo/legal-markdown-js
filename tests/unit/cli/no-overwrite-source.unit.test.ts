/**
 * F1: no command may write over the document it reads.
 *
 * Runs the real CLI (and the interactive service) in-process against files in a
 * throw-away directory. Each case compares the source byte for byte before and
 * after the run.
 */
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCli } from './helpers/run-cli-in-process.js';
import { InteractiveService } from '../../../src/cli/interactive/service.js';
import type { InteractiveConfig } from '../../../src/cli/interactive/types.js';

let dir: string;
const file = (name: string) => path.join(dir, name);
const sha = (name: string) =>
  createHash('sha256').update(fs.readFileSync(file(name))).digest('hex');
const run = (args: string[], stdin?: string) => runCli(args, { dir, stdin });

const TEMPLATE = `---
title: Service Agreement
client: Acme Corp
level-1: "Article %n."
---

l. Services
{{client}} will pay the fee.
`;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t11-'));
  fs.writeFileSync(file('contract.md'), TEMPLATE);
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('F1: the source document is never overwritten', () => {
  it('P2/U1: --html --to-markdown leaves the source alone and writes <name>.processed.md', async () => {
    const before = sha('contract.md');
    const result = await run(['contract.md', '--html', '--to-markdown']);

    expect(result.exitCode).toBe(0);
    expect(sha('contract.md')).toBe(before);
    expect(fs.readFileSync(file('contract.processed.md'), 'utf8')).toContain(
      'Article 1. Services'
    );
    expect(fs.existsSync(file('contract.html'))).toBe(true);
  });

  it('exits 4 and names the collision when the output is the input', async () => {
    const before = sha('contract.md');
    const result = await run(['contract.md', 'contract.md']);

    expect(result.exitCode).toBe(4);
    expect(result.stderr).toContain('contract.md');
    expect(result.stderr.toLowerCase()).toContain('input');
    expect(sha('contract.md')).toBe(before);
  });

  it('detects the collision through a different spelling of the path', async () => {
    fs.mkdirSync(file('sub'));
    const before = sha('contract.md');
    const result = await run(['contract.md', path.join(dir, 'sub', '..', 'contract.md')]);

    expect(result.exitCode).toBe(4);
    expect(sha('contract.md')).toBe(before);
  });

  it('detects the collision through a symlink', async () => {
    fs.symlinkSync(file('contract.md'), file('alias.md'));
    const before = sha('contract.md');
    const result = await run(['contract.md', 'alias.md']);

    expect(result.exitCode).toBe(4);
    expect(sha('contract.md')).toBe(before);
  });

  it('refuses before writing anything when only one of several outputs collides', async () => {
    const before = sha('contract.md');
    // --html writes contract.html, --to-markdown writes contract.md = the input
    const result = await run(['contract.md', 'contract.html', '--html', '--to-markdown']);

    expect(result.exitCode).toBe(4);
    expect(sha('contract.md')).toBe(before);
    expect(fs.existsSync(file('contract.html'))).toBe(false);
  });

  it('a metadata export cannot target the source either', async () => {
    const before = sha('contract.md');
    const result = await run(['contract.md', '--stdout', '--export-yaml', '-o', file('contract.md')]);

    expect(result.exitCode).toBe(4);
    expect(sha('contract.md')).toBe(before);
  });

  it('U18: --stdin with two positionals is rejected and writes nothing', async () => {
    const before = sha('contract.md');
    const result = await run(['--stdin', 'contract.md', 'result.md'], TEMPLATE);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('--stdin');
    expect(sha('contract.md')).toBe(before);
    expect(fs.existsSync(file('result.md'))).toBe(false);
  });

  it('keeps working for ordinary outputs', async () => {
    const result = await run(['contract.md', 'out.md']);

    expect(result.exitCode).toBe(0);
    expect(fs.readFileSync(file('out.md'), 'utf8')).toContain('Article 1. Services');
  });

  it('U1: the interactive defaults with Markdown ticked leave the source alone', async () => {
    const config: InteractiveConfig = {
      inputFile: file('contract.md'),
      outputFilename: 'contract', // the prompt's default: the input's own name
      outputFormats: { pdf: false, html: false, docx: false, markdown: true, metadata: false },
      processingOptions: { highlight: false, fieldTracking: false, debug: false },
      archiveOptions: { enabled: false },
      cssFile: undefined,
    };
    vi.spyOn(process, 'cwd').mockReturnValue(dir);
    try {
      const before = sha('contract.md');
      const result = await new InteractiveService(config).processFile(file('contract.md'));

      expect(sha('contract.md')).toBe(before);
      expect(result.outputFiles.some(f => f.endsWith('contract.processed.md'))).toBe(true);
    } finally {
      vi.restoreAllMocks();
    }
  });
});
