/**
 * Docs test (T69, point 10 of the second coherence review): a relative input
 * path is looked up inside `paths.input`, as docs/advanced/configuration.md and
 * docs/cli_reference.md say. The example is run through the CLI.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { page, fences, legalMd, tempDir } from '../../utils/docs-cli';

describe('docs T69, point 10: paths.input', () => {
  const doc = '---\na: 1\n---\nhello {{a}}\n';
  let dir: string;
  beforeAll(() => {
    dir = tempDir();
    mkdirSync(join(dir, 'in'));
    writeFileSync(join(dir, 'in/c.md'), doc);
    writeFileSync(join(dir, '.legalmdrc.yaml'), 'paths:\n  input: in\n');
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('the CLI looks every relative input inside paths.input', () => {
    const inside = legalMd(dir, ['c.md', '--stdout']);
    expect(inside.status).toBe(0);
    expect(inside.stdout).toContain('hello 1');

    const fromCwd = legalMd(dir, ['in/c.md', '--stdout']);
    expect(fromCwd.status).toBe(3);
    expect(fromCwd.stderr).toContain('FILE_NOT_FOUND');
    expect(fromCwd.stderr).toContain(join(dir, 'in', 'in', 'c.md'));
    expect(fromCwd.stderr).toContain('paths.input');

    const absolute = legalMd(dir, [join(dir, 'in/c.md'), '--stdout']);
    expect(absolute.status).toBe(0);
  });

  it('the configuration page says so, with that example', () => {
    const text = page('docs/advanced/configuration.md');
    expect(text).toMatch(/relative input path[^.]*`paths\.input`/i);
    expect(text).toContain('in/in/c.md');
    const commands = fences(text)
      .filter(f => f.lang === 'bash')
      .map(f => f.body)
      .join('\n');
    expect(commands).toMatch(/^legal-md c\.md\b/m);
    expect(commands).toMatch(/^legal-md in\/c\.md\b/m);
  });

  it('the CLI reference names the rule where it lists the input', () => {
    expect(page('docs/cli_reference.md')).toMatch(/relative[^.]*`paths\.input`/i);
  });
});
