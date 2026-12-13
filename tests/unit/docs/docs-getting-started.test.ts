/**
 * Docs test (T69, point 13): in the examples of the getting started guide a
 * legal header is its title and nothing else, and the first example prints the
 * output the guide shows.
 */
import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { page, fences } from '../../utils/docs-cli';
import { processLegalMarkdown } from '../../../src/index';

describe('docs T69, point 13: the getting started examples keep the clause out of the header', () => {
  const text = page('docs/getting_started.md');
  const examples = fences(text).filter(f => f.lang === 'markdown' && /^\s*l+\. /m.test(f.body));

  it('finds the examples with headers', () => {
    expect(examples.length).toBeGreaterThanOrEqual(5);
  });

  it('every legal header of every example is a title and nothing else', () => {
    const long: string[] = [];
    for (const f of examples) {
      f.body.split('\n').forEach((raw, i) => {
        const m = /^\s*(?:\[)?l+\. (.*)$/.exec(raw);
        if (m && (m[1].split(/\s+/).length > 6 || /[.}]\s*$/.test(m[1].replace(/\]\{.*$/, '')))) {
          long.push(`docs/getting_started.md:${f.line + 1 + i}: ${raw.trim()}`);
        }
      });
    }
    expect(long).toEqual([]);
  });

  it('processing each example makes no heading with a sentence in it', async () => {
    const long: string[] = [];
    for (const f of examples) {
      const result = await processLegalMarkdown(f.body, {});
      for (const line of result.content.split('\n')) {
        if (/^#+ /.test(line) && line.split(/\s+/).length > 8) {
          long.push(`docs/getting_started.md:${f.line}: ${line}`);
        }
      }
    }
    expect(long).toEqual([]);
  });

  it('shows what the first example prints', async () => {
    const all = fences(text);
    const i = all.findIndex(f => f.lang === 'markdown' && f.body.includes('Service Agreement'));
    const shown = all[i + 1];
    expect(shown?.lang).toBe('text');
    const result = await processLegalMarkdown(all[i].body, {});
    const trim = (t: string) =>
      t
        .split('\n')
        .map(l => l.trimEnd())
        .join('\n')
        .trim();
    expect(trim(shown.body)).toBe(trim(result.content));
  });
});
