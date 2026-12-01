/**
 * Legal header numbering through processLegalMarkdown: formats, reset and
 * indent options, inline markup and field tracking inside headings.
 */
import { describe, expect, it } from 'vitest';
import { processLegalMarkdown } from '../../../src/index.js';

const render = async (content: string, options: Record<string, unknown> = {}) =>
  (await processLegalMarkdown(content, options)).content;

describe('header level formats', () => {
  it('applies the configured pattern for every level up to six', async () => {
    const out = await render(`---
level-1: "Article %n."
level-2: "Section %n.%s"
level-3: "(%A)"
level-4: "(%a)"
level-5: "(%R)"
level-6: "(%r)"
---
l. Alpha
ll. Beta
lll. Gamma
llll. Delta
lllll. Epsilon
llllll. Zeta
ll. Beta two
l. Again
`);

    expect(out).toContain('# Article 1. Alpha');
    expect(out).toContain('Section 1.1 Beta');
    expect(out).toContain('(A) Gamma');
    expect(out).toContain('(a) Delta');
    expect(out).toContain('(I) Epsilon');
    expect(out).toContain('(i) Zeta');
    expect(out).toContain('Section 2.1 Beta two');
    expect(out).toContain('# Article 2. Again');
  });

  it('falls back to "%n." for levels without a configured pattern', async () => {
    const out = await render('l. First\nll. Nested\nl. Second\n');

    expect(out).toContain('# 1. First');
    expect(out).toContain('1. Nested');
    expect(out).toContain('# 2. Second');
  });
});

describe('numbering options', () => {
  const doc = 'l. A\nll. B\nl. C\nll. D\n';

  it('restarts sub-levels under each parent by default', async () => {
    const out = await render(doc);

    expect(out).toMatch(/# 1\. A[\s\S]*1\. B[\s\S]*# 2\. C[\s\S]*1\. D/);
  });

  it('keeps counting across parents with noReset', async () => {
    const out = await render(doc, { noReset: true });

    expect(out).toMatch(/# 1\. A[\s\S]*1\. B[\s\S]*# 2\. C[\s\S]*2\. D/);
  });

  it('drops the indentation of nested headings with noIndent', async () => {
    const indented = await render(doc);
    const flat = await render(doc, { noIndent: true });

    expect(indented).toMatch(/^## {2,}1\. B$/m);
    expect(flat).toMatch(/^## 1\. B$/m);
  });

  it('leaves header markers untouched with noHeaders', async () => {
    expect(await render(doc, { noHeaders: true })).toBe(doc);
  });
});

describe('numbering across six levels', () => {
  const doc = [
    'l. L1',
    'll. L2',
    'lll. L3',
    'llll. L4',
    'lllll. L5',
    'llllll. L6',
    'l. Next',
    'll. Child',
    'lllll. Deep one',
    'lllll. Deep two',
  ].join('\n');
  const numbers = (out: string) =>
    [...out.matchAll(/^#+\s+(\d+)\. (.+)$/gm)].map(m => `${m[2]}=${m[1]}`);

  it('restarts every deeper level when a shallower one advances', async () => {
    expect(numbers(await render(doc))).toEqual([
      'L1=1',
      'L2=1',
      'L3=1',
      'L4=1',
      'L5=1',
      'L6=1',
      'Next=2',
      'Child=1',
      'Deep one=1',
      'Deep two=2',
    ]);
  });

  it('keeps each level counting with noReset', async () => {
    expect(numbers(await render(doc, { noReset: true }))).toEqual([
      'L1=1',
      'L2=1',
      'L3=1',
      'L4=1',
      'L5=1',
      'L6=1',
      'Next=2',
      'Child=2',
      'Deep one=2',
      'Deep two=3',
    ]);
  });
});

describe('heading content', () => {
  it('keeps emphasis markup and drops the l. marker', async () => {
    const out = await render('l. **Bold** title with *em*\n\nBody text\n');

    expect(out).toContain('# 1. **Bold** title with _em_');
    expect(out).not.toContain('l. ');
    expect(out).toContain('Body text');
  });

  it('keeps tracked field spans inside numbered headings', async () => {
    const out = await render(
      '---\nclient: Acme\n---\nl. {{client}} Agreement\nll. Sub of {{client}}\n',
      {
        enableFieldTracking: true,
      }
    );

    expect(out).toMatch(
      /^# 1\. <span class="legal-field imported-value" data-field="client">Acme<\/span> Agreement$/m
    );
    expect(out).toMatch(/^##\s+1\. Sub of <span[^>]*data-field="client">Acme<\/span>$/m);
  });
});
