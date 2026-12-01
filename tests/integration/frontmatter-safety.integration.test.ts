/**
 * @fileoverview Frontmatter safety: prototype pollution (F24) and alias bombs (F66).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { processLegalMarkdown } from '../../src/extensions/remark/legal-markdown-processor';
import { mergeFlattened } from '../../src/core/utils/frontmatter-merger';
import { unflattenObject } from '../../src/core/utils/object-flattener';
import { CLI_PATHS } from '../utils/cli-paths';

const dirs: string[] = [];
function tmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-fm-safety-'));
  dirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  delete (Object.prototype as Record<string, unknown>).p2;
  delete (Object.prototype as Record<string, unknown>).lmPolluted;
});

describe('F24: prototype pollution through frontmatter keys', () => {
  it('unflattenObject ignores __proto__ / constructor / prototype segments (C14)', () => {
    unflattenObject({ 'a.__proto__.p2': 1 });
    expect(({} as Record<string, unknown>).p2).toBeUndefined();
    unflattenObject({ 'constructor.prototype.p2': 1 });
    expect(({} as Record<string, unknown>).p2).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'p2')).toBe(false);
  });

  it('merging {"a.__proto__.p2": 1} leaves Object.prototype clean (C14)', () => {
    const merged = mergeFlattened({ 'a.__proto__.p2': 1 }, {});
    void merged;
    expect(({} as Record<string, unknown>).p2).toBeUndefined();
  });

  it('keeps ordinary nested keys working', () => {
    expect(unflattenObject({ 'a.b.c': 1, 'a.d': 2 })).toEqual({ a: { b: { c: 1 }, d: 2 } });
  });

  it('an imported partial cannot pollute the process (S13)', async () => {
    const d = tmp();
    fs.writeFileSync(path.join(d, 'frag.md'), '---\na.__proto__.lmPolluted: yes\n---\nbody\n');
    await processLegalMarkdown('@import frag.md\n', { basePath: d });
    expect(({} as Record<string, unknown>).lmPolluted).toBeUndefined();
  });

  it('also rejects a literal __proto__ key in an imported partial', async () => {
    const d = tmp();
    fs.writeFileSync(
      path.join(d, 'frag.md'),
      '---\n"__proto__":\n  lmPolluted: yes\nconstructor:\n  prototype:\n    lmPolluted: yes\n---\nbody\n'
    );
    await processLegalMarkdown('---\nx: 1\n---\n@import frag.md\n', { basePath: d });
    expect(({} as Record<string, unknown>).lmPolluted).toBeUndefined();
  });
});

describe('F66: nested aliases must not hang', () => {
  function aliasBomb(): string {
    const lines = ['---', 'a0: &a0 [x]'];
    for (let i = 1; i < 10; i++) {
      lines.push(`a${i}: &a${i} [${Array(10).fill(`*a${i - 1}`).join(', ')}]`);
    }
    lines.push('---', 'body', '');
    return lines.join('\n');
  }

  it('the 556-byte document finishes in under 5 seconds with result or exit 5 (C51)', () => {
    const doc = aliasBomb();
    expect(Buffer.byteLength(doc)).toBe(556);
    const d = tmp();
    const file = path.join(d, 'bomb.md');
    fs.writeFileSync(file, doc);
    const started = Date.now();
    const r = spawnSync('node', [CLI_PATHS.main, file, '--stdout'], {
      encoding: 'utf8',
      timeout: 5000,
    });
    expect(r.error).toBeUndefined();
    expect(r.signal).toBeNull();
    expect([0, 5]).toContain(r.status);
    expect(Date.now() - started).toBeLessThan(5000);
  }, 15000);
});
