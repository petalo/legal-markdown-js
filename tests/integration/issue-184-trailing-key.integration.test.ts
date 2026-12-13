/**
 * Issue #184 writes its keys at the end of the title, `l. Intro |intro|`. In 5.0 that
 * defines nothing (a key is defined at the start of the title), and the reference stays
 * as written. The warning that says so, with the file, the line and the way to write it,
 * is what is tested here, through the library, the CLI and the playground bundle.
 *
 * Not repeated here: that such a key is a reference with no definition and unresolved,
 * wherever it is (cross-references.integration.test.ts, "not at the end").
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { processLegalMarkdown } from '../../src/index';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

vi.stubGlobal('__LEGAL_MARKDOWN_VERSION__', 'test');
const { processLegalMarkdownAsync } = await import('../../src/browser-modern');

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-trailing-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const write = (name: string, text: string): void => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), text);
};

/** Three lines of frontmatter: the body starts at line 4. */
const FRONT = '---\nyes: true\nno: false\nitems: [1, 2]\n---\n';
const doc = (body: string): string => FRONT + body;

/** The warnings about a key at the end of a title. */
const trailing = (warnings: string[]): string[] =>
  warnings.filter(warning => warning.includes('at the end of a title'));

const run = async (content: string, options = {}) =>
  processLegalMarkdown(content, { basePath: dir, ...options });

/** The document of the issue, with the keys at the end. */
const ISSUE = `---
level-one: 'Article %n'
level-two: 'Section %l1.%l2'
level-three: '(%a)'
---
l. Intro |intro|

ll. Scope |scope|

lll. Item |item|

See |intro|, |scope|, and |item|.
`;

describe('a key at the end of a title warns, once for each title', () => {
  it('the issue: file, line and the way to write it', async () => {
    const { warnings, unresolvedFields, content } = await run(ISSUE);
    expect(trailing(warnings)).toEqual([
      'document:6: "|intro|" at the end of a title does not define a reference; write "l. |intro| Intro"',
      'document:8: "|scope|" at the end of a title does not define a reference; write "ll. |scope| Scope"',
      'document:10: "|item|" at the end of a title does not define a reference; write "lll. |item| Item"',
    ]);
    // What is left as it was
    expect(unresolvedFields).toEqual(['|intro|', '|scope|', '|item|']);
    expect(warnings.slice(3)).toEqual([
      'Unresolved reference: |intro|',
      'Unresolved reference: |scope|',
      'Unresolved reference: |item|',
    ]);
    expect(content).toContain('# Article 1 Intro |intro|');
    expect(content).toContain('See |intro|, |scope|, and |item|.');
  });

  it.each([1, 2, 3, 6, 7, 8, 9])('level %i', async level => {
    const leader = `${'l'.repeat(level)}.`;
    const { warnings } = await run(doc(`${leader} Title |k|\n`));
    expect(trailing(warnings)).toEqual([
      `document:6: "|k|" at the end of a title does not define a reference; write "${leader} |k| Title"`,
    ]);
  });

  it('a title with several words, emphasis and a link keeps them in what it proposes', async () => {
    const { warnings } = await run(doc('l. The **Fees** of [Acme](https://e.com) |fees|\n'));
    expect(trailing(warnings)).toEqual([
      'document:6: "|fees|" at the end of a title does not define a reference; write "l. |fees| The **Fees** of [Acme](https://e.com)"',
    ]);
  });

  it('a key in emphasis at the end', async () => {
    const { warnings } = await run(doc('l. **Fees |k|**\n'));
    expect(trailing(warnings)).toHaveLength(1);
  });

  it('with several appearances of the key, one for each title', async () => {
    const { warnings, unresolvedFields } = await run(
      doc('l. Intro |k|\n\nSee |k| and |k|.\n\nl. Other |k|\n\n|k|\n')
    );
    expect(trailing(warnings)).toEqual([
      'document:6: "|k|" at the end of a title does not define a reference; write "l. |k| Intro"',
      'document:10: "|k|" at the end of a title does not define a reference; write "l. |k| Other"',
    ]);
    expect(unresolvedFields).toEqual(['|k|']);
  });

  it('a heading with #: said, with nothing to propose', async () => {
    const { warnings } = await run(doc('# Intro |k|\n\n### More |j|\n'));
    expect(trailing(warnings)).toEqual([
      'document:6: "|k|" at the end of a title does not define a reference',
      'document:8: "|j|" at the end of a title does not define a reference',
    ]);
  });

  it('in an optional clause, a template block and a loop (once for the same place)', async () => {
    const { warnings } = await run(
      doc(
        '[l. In a clause |a|]{yes}\n\n[l. Gone |b|]{no}\n\n{{#if yes}}\nl. In a block |c|\n{{/if}}\n\n' +
          '{{#each items}}\nl. In a loop |d|\n{{/each}}\n'
      )
    );
    expect(trailing(warnings)).toEqual([
      'document:6: "|a|" at the end of a title does not define a reference; write "l. |a| In a clause"',
      'document:11: "|c|" at the end of a title does not define a reference; write "l. |c| In a block"',
      'document:15: "|d|" at the end of a title does not define a reference; write "l. |d| In a loop"',
    ]);
  });

  it('with tracking, the same', async () => {
    const plain = await run(ISSUE);
    const tracked = await run(ISSUE, { enableFieldTracking: true });
    expect(trailing(tracked.warnings)).toEqual(trailing(plain.warnings));
    expect(tracked.unresolvedFields).toEqual(plain.unresolvedFields);
  });
});

describe('what does not warn', () => {
  it.each([
    ['a key defined by another header', 'l. |annex| Annex\n\nl. According to |annex|\n'],
    ['the key at the start', 'l. |k| Title\n\nSee |k|.\n'],
    ['the key in the middle', 'l. Title |k| more\n'],
    ['the key with no title', 'l. |k|\n'],
    ['code', 'l. Title `|k|`\n'],
    ['code in a block', '```\nl. Title |k|\n```\n'],
    ['an escaped key', 'l. Title \\|k\\|\n'],
    ['text that is not a title', 'Some text |k|\n\n- an item |k|\n\n> a quote |k|\n'],
    ['a table', '| a |\n| - |\n| text \\|k\\| |\n'],
    ['a header that is no longer one', 'll. |a| Two\n\n{{#if no}}\nl. Gone |k|\n{{/if}}\n'],
    ['a key that is not one', 'l. Title | not a key |\n\nl. Title |two words|\n'],
  ])('%s', async (_name, body) => {
    const { warnings } = await run(doc(body));
    expect(trailing(warnings)).toEqual([]);
  });

  it('a key defined by another header is a reference: no warning, and it prints', async () => {
    const { warnings, content, unresolvedFields } = await run(
      doc('l. |annex| Annex\n\nl. According to |annex|\n')
    );
    expect(warnings).toEqual([]);
    expect(unresolvedFields).toEqual([]);
    expect(content).toContain('# 2. According to 1.');
  });

  it('with --no-references and --no-headers', async () => {
    expect(trailing((await run(doc('l. Title |k|\n'), { noReferences: true })).warnings)).toEqual(
      []
    );
    expect(trailing((await run(doc('l. Title |k|\n'), { noHeaders: true })).warnings)).toEqual([]);
  });
});

describe('the line is the one of the file that has the title', () => {
  it('in an imported file, and after it', async () => {
    write('parts/b.md', '---\nz: 1\n---\n\nText.\n\nll. Imported |b|\n');
    write('a.md', doc('Intro\n\n@import parts/b.md\n\nl. After |a|\n'));
    const { warnings } = await processLegalMarkdown(
      fs.readFileSync(path.join(dir, 'a.md'), 'utf8'),
      {
        basePath: dir,
        source: { name: 'a.md', text: fs.readFileSync(path.join(dir, 'a.md'), 'utf8') },
      }
    );
    expect(trailing(warnings)).toEqual([
      'parts/b.md:7: "|b|" at the end of a title does not define a reference; write "ll. |b| Imported"',
      'a.md:10: "|a|" at the end of a title does not define a reference; write "l. |a| After"',
    ]);
  });

  it('with the lines that a template adds and removes before it', async () => {
    const { warnings } = await run(
      doc('{{#each items}}\n- {{this}}\n{{/each}}\n\n{{#if no}}\nx\ny\n{{/if}}\nl. Title |k|\n')
    );
    expect(trailing(warnings)).toEqual([
      'document:14: "|k|" at the end of a title does not define a reference; write "l. |k| Title"',
    ]);
  });

  it('CRLF', async () => {
    const { warnings } = await run(doc('Text\n\nl. Title |k|\n').replace(/\n/g, '\r\n'));
    expect(trailing(warnings)).toEqual([
      'document:8: "|k|" at the end of a title does not define a reference; write "l. |k| Title"',
    ]);
  });
});

describe('the CLI and the playground', () => {
  it('the CLI warns on stderr with the file and the line, and exits 0', async () => {
    write('a.md', ISSUE);
    const result = await runCli(['a.md', '--stdout'], { dir });
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain(
      'a.md:6: "|intro|" at the end of a title does not define a reference; write "l. |intro| Intro"'
    );
    expect(result.stderr).toContain('a.md:8: "|scope|"');
    expect(result.stderr).toContain('a.md:10: "|item|"');
    expect(result.stdout).toContain('# Article 1 Intro |intro|');
    expect(result.stdout).not.toContain('at the end of a title');
  });

  it('--strict: the same unresolved fields, the same exit code, the warnings as well', async () => {
    write('a.md', ISSUE);
    const plain = await runCli(['a.md', '--stdout'], { dir });
    const strict = await runCli(['a.md', '--stdout', '--strict'], { dir });
    const unresolved = '3 unresolved fields: |intro|, |scope|, |item|';
    expect(plain.exitCode).toBe(0);
    expect(plain.stderr).toContain(unresolved);
    expect(strict.exitCode).toBe(7);
    expect(strict.stderr).toContain(unresolved);
    expect(strict.stderr).toContain('a.md:6: "|intro|" at the end of a title');
    expect(strict.stdout).toBe(plain.stdout);
  });

  it('the CLI with an import names the imported file', async () => {
    write('parts/b.md', '---\nz: 1\n---\n\nText.\n\nll. Imported |b|\n');
    write('a.md', doc('@import parts/b.md\n'));
    const result = await runCli(['a.md', '--stdout'], { dir });
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain('parts/b.md:7: "|b|" at the end of a title');
  });

  it('the playground bundle gives the same warnings as the library', async () => {
    const library = await processLegalMarkdown(ISSUE, {});
    const playground = await processLegalMarkdownAsync(ISSUE, {});
    expect(trailing(playground.warnings)).toEqual(trailing(library.warnings));
    expect(trailing(playground.warnings)).toHaveLength(3);
    expect(playground.warnings[0]).toBe(
      'document:6: "|intro|" at the end of a title does not define a reference; write "l. |intro| Intro"'
    );
    expect(playground.unresolvedFields).toEqual(library.unresolvedFields);
  });
});
