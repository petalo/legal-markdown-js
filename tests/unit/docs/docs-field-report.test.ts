/**
 * Docs test (T69, point 17 and the tracking pages of T68): the states of the field
 * report are those that docs/processing/field-tracking.md and
 * docs/architecture/05_field_tracking.md describe, and the branch options of the
 * configuration and of the command line do what the page says.
 */
import { describe, expect, it } from 'vitest';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { page, legalMd, tempDir } from '../../utils/docs-cli';
import { processLegalMarkdown } from '../../../src/index';

describe('docs T69, point 17: the states of the field report', () => {
  const source = `---
p:
  contact:
    name: ana lopez
paid: true
unused: 1
---
l. |k| Payment

{{titleCase p.contact.name}} see |k| {{#if paid}}yes{{/if}}
`;

  it('a printed field is filled, a read one is logic, a cross-reference that found its header is logic, the rest is declared', async () => {
    const r = await processLegalMarkdown(source, { enableFieldTracking: true });
    const status = (name: string) => r.fieldReport?.fields.get(name)?.status;
    expect(status('p.contact.name')).toBe('filled');
    expect(status('paid')).toBe('logic');
    expect(status('crossref.k')).toBe('logic');
    expect(status('unused')).toBe('declared');
  });

  it('the two pages describe `logic` the same way, and neither one says it is for helpers', () => {
    const architecture = page('docs/architecture/05_field_tracking.md');
    const processing = page('docs/processing/field-tracking.md');
    for (const text of [architecture, processing]) {
      const row = text.split('\n').find(l => /^\| `logic`/.test(l)) ?? '';
      expect(row, 'logic row').toMatch(/cross-reference/i);
      expect(row).toMatch(/front ?matter/i);
      expect(row).toMatch(/condition/i);
      expect(row).not.toMatch(/printed by a block or helper/i);
    }
  });
});

describe('docs T69: the branch options of the configuration and of the command line (docs/processing/field-tracking.md)', () => {
  const DOC = '---\na: 1\n---\n{{#if a}}yes{{else}}no{{/if}} {{a}}\n';
  const marked = (dir: string, flags: string[]): boolean => {
    const run = legalMd(dir, [
      'lb.md',
      '--enable-field-tracking',
      '--html',
      '--highlight',
      '--stdout',
      ...flags,
    ]);
    expect(run.status, run.stderr).toBe(0);
    return run.stdout.includes('data-field="logic.branch.1"');
  };

  it('marks by default; false turns it off; --logic-branch-highlighting turns both on; --ast-field-tracking only its own', () => {
    const dir = tempDir();
    try {
      writeFileSync(join(dir, 'lb.md'), DOC);
      expect(marked(dir, [])).toBe(true);

      writeFileSync(
        join(dir, '.legalmdrc.yaml'),
        'processing:\n  astFieldTracking: false\n  logicBranchHighlighting: false\n'
      );
      expect(marked(dir, [])).toBe(false);
      expect(marked(dir, ['--ast-field-tracking'])).toBe(false);
      expect(marked(dir, ['--logic-branch-highlighting'])).toBe(true);

      writeFileSync(
        join(dir, '.legalmdrc.yaml'),
        'processing:\n  logicBranchHighlighting: false\n'
      );
      expect(marked(dir, ['--ast-field-tracking'])).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120000);

  it('the page says the same', () => {
    const text = page('docs/processing/field-tracking.md').replace(/\s+/g, ' ');
    expect(text).toMatch(/--ast-field-tracking` overrides only `processing\.astFieldTracking`/);
    expect(text).toMatch(/branches are marked when both are `true`/);
  });
});
