/**
 * Docs test (T69, point 16): `pluralize` takes the count first; the order of the
 * Legal Markdown spec, word first, is read too, and docs/helpers/string-helpers.md
 * says so.
 */
import { describe, expect, it } from 'vitest';
import { page } from '../../utils/docs-cli';
import { processLegalMarkdown } from '../../../src/index';

describe('docs T69, point 16: pluralize takes the count first, and the spec form is read', () => {
  const OUT = (src: string) => processLegalMarkdown(src, {}).then(r => r.content.trim());

  it('both orders give the same text', async () => {
    expect(await OUT('{{pluralize 2 "day"}} {{pluralize "day" 2}} {{pluralize "day" 1}}')).toBe(
      'days days day'
    );
  });

  it('the page of the string helpers shows the spec order, with its output', () => {
    const text = page('docs/helpers/string-helpers.md');
    expect(text).toMatch(/\{\{pluralize "day" 2\}\}/);
    expect(text).toMatch(/spec/i);
  });
});
