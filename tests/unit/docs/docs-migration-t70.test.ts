/**
 * Docs test (T69, the guide after the 4.3.0 / 5.0.0 comparison): what the migration
 * guide says of the stray bracket, the footer of the PDF and an `@import` in a
 * sentence is what 4.x did and 5.0 does.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { page } from '../../utils/docs-cli';
import { processLegalMarkdown } from '../../../src/index';

describe('docs T69, the guide says what the PDF and the clause did', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 9, 26, 12, 0, 0));
  });
  afterAll(() => vi.useRealTimers());

  it('4.x paired a stray `[` with the clause and dropped its text only when the condition was false', async () => {
    const guide = page('docs/migration-5.0.md');
    const row = guide
      .split('\n')
      .find(l => /^\| A `\[` with no pair in front of an optional/.test(l));
    expect(row).toBeDefined();
    expect(row).toMatch(/false condition/);
    // and 5.0 does what the row says
    await expect(
      processLegalMarkdown(
        '---\nx: 1\n---\n\nA [ stray bracket before [an optional clause]{x} here.\n',
        {}
      )
    ).rejects.toThrow(/no pair/);
  });

  it('the footer line of the guide separates the command from the library', () => {
    const guide = page('docs/migration-5.0.md');
    const line = guide.split('\n').find(l => /^- The footer of a PDF/.test(l)) ?? '';
    const section = guide.slice(guide.indexOf('- The footer of a PDF'));
    const text = section.slice(0, section.indexOf('\n- The Markdown that is written'));
    expect(line).toMatch(/footer of a PDF/);
    expect(text).toMatch(/by the\s+command/);
    expect(text).toMatch(/library/);
    expect(text).toMatch(/Pg: 1 \/ 1/);
  });

  it('the `@import` in a sentence is told in 1.9, with its warning, and not under the errors', () => {
    const guide = page('docs/migration-5.0.md');
    const s19 = guide.slice(guide.indexOf('### 1.9 Imports'), guide.indexOf('### 1.10'));
    expect(s19).toMatch(/not alone on its line/);
    expect(s19).toMatch(/warning/i);
    const errors = guide.slice(
      guide.indexOf('## 2. Changes that stop with an error'),
      guide.indexOf('## 3. What is gone')
    );
    expect(errors).not.toMatch(/In a sentence, a list item or a\s+quote it is text/);
    const s113 = guide.slice(guide.indexOf('### 1.13'), guide.indexOf('## 2. Changes'));
    expect(s113).not.toMatch(/An `@import` that is not alone on its line/);
  });
});
