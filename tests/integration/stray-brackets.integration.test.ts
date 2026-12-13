/**
 * T58: a `]` without pair in an optional clause, through `processLegalMarkdown` and the CLI.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { processLegalMarkdown } from '../../src/index.js';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;
const write = (name: string, content: string) => fs.writeFileSync(path.join(dir, name), content);
const run = (args: string[]) => runCli(args, { dir });
const doc = (metadata: string, body: string) => `---\n${metadata}\n---\n\n${body}\n`;
const process_ = (text: string, options = {}) =>
  processLegalMarkdown(text, { basePath: dir, ...options });
const failure = async (text: string): Promise<{ code: string; message: string }> =>
  process_(text).then(
    () => expect.unreachable('it should have failed'),
    (error: Error & { code: string }) => ({ code: error.code, message: error.message })
  );
const plain = (text: string) =>
  text
    .replace(/\\(?=[[\]])/g, '')
    .replace(/\s+/g, ' ')
    .trim();

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-conditions-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('a ] without pair in an optional clause', () => {
  const OFF = 'x: false\ny: true\nk: true';

  it.each(['false', 'true'])('exits 6 and publishes nothing, with %s', async value => {
    write('in.md', doc(`x: ${value}`, 'Text.\n\nA [uno ] dos]{x} B'));
    const result = await run(['in.md', '--stdout']);

    expect(result.exitCode).toBe(6);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim()).toBe(
      '[error] TEMPLATE_ERROR: in.md:7: the bracket of "]{x} B" has no pair: another "]" closes ' +
        'the bracket of "[uno ] dos]{x} B" (in.md:7) before it, so the condition applies to ' +
        'nothing; write "\\]" for a bracket that is plain text'
    );
  });

  it('names the file and the line of both, in an import', async () => {
    write('part.md', 'Part.\n\nA [uno ]\ndos]{x} B\n');
    write('in.md', doc(OFF, '@import part.md'));
    const result = await run(['in.md', '--stdout']);

    expect(result.exitCode).toBe(6);
    expect(result.stderr).toContain('part.md:4: the bracket of "]{x} B" has no pair');
    expect(result.stderr).toContain('(part.md:3)');
  });

  it.each([
    ['at the start of the line', '[uno ] dos]{x} B'],
    ['the whole paragraph', '[uno (0, 10] dos.]{x}'],
    ['an interval', 'A [from (0, 10] to (20, 30] ok]{x} B'],
    ['next to the last one', 'A [uno ]]{x} B'],
    ['after paired brackets', 'A [uno [1] ] dos]{x} B'],
    ['after a link', 'A [uno [l](http://x.com) ] dos]{x} B'],
    ['after a clause', 'A [uno [z]{y} ] dos]{x} B'],
    ['after a closed clause', 'A [uno]{x} dos]{y} B'],
    ['a clause inside another', 'A [uno [dos ] tres]{x} cuatro]{y} B'],
    ['the form [{{key}}text]', 'A [{{k}}uno ] dos]{x} B'],
    ['a field first', 'A [{{k}} and {{k}} ] dos]{x} B'],
    ['an expression', 'A [uno ] dos]{y && x == false} B'],
    ['a header', 'l. A [b ] c]{x}'],
    ['a list item', '- A [b ] c]{x}'],
    ['a task', '- [ ] A [b ] c]{x}'],
    ['a table cell', '| a |\n| - |\n| b [c ] d]{x} |'],
    ['a quote', '> A [b ]\n> c]{x}'],
    ['HTML', '<div>\nA [b ] c]{x}\n</div>'],
    ['not a link: ]( with no address', 'A [b ](0, 10) c]{x}'],
    ['not a reference: no definition', 'A [b ][1] c]{x}'],
    ['code with brackets between', 'A [b `[` ] c]{x}'],
    ['a bare address before it', 'A [b ] http://x.com]{x} D'],
    ['in a loop', '{{#each items}}\nA [b ] c]{x}\n{{/each}}'],
  ])('is an error %s', async (_name, body) => {
    const error = await failure(doc(OFF, body));
    expect(error.code).toBe('TEMPLATE_ERROR');
    expect(error.message).toContain('has no pair: another "]"');
  });

  it.each([
    ['false', 'A B'],
    ['true', 'A uno ] dos B'],
  ])('\\] is the way out, with %s', async (value, printed) => {
    const text = doc(`x: ${value}`, 'A [uno \\] dos]{x} B');
    expect(plain((await process_(text)).content)).toBe(printed);
    write('in.md', text);
    const html = await run(['in.md', '--html', '--stdout']);
    expect(html.exitCode).toBe(0);
    expect(html.stdout.replace(/\s+/g, ' ')).toContain(printed);
  });

  it.each([
    ['both escaped', 'A \\[uno ] dos\\]{x} B', 'A [uno ] dos]{x} B'],
    ['the last one escaped', 'A [uno ] dos\\]{x} B', 'A [uno ] dos]{x} B'],
    ['paired brackets', 'A [uno [1] dos]{x} B', 'A B'],
    ['nested clauses', 'A [uno [z]{y} dos]{y} B', 'A uno z dos B'],
    ['no condition behind', 'A [uno ] dos] B', 'A [uno ] dos] B'],
    ['empty braces', 'A [uno ] dos]{} B', 'A [uno ] dos]{} B'],
    ['a field behind', 'A [uno ] dos]{{y}} B', 'A [uno ] dos]true B'],
    ['braces away from it', 'A [uno ] dos] {x} B', 'A [uno ] dos] {x} B'],
    ['a lone one and a clause', 'A uno] dos [z]{y} B', 'A uno] dos z B'],
    ['pairs, a lone one and a clause', 'A [u] no] dos [z]{y} B', 'A [u] no] dos z B'],
    ['no [ at all', 'A uno]{x} B', 'A uno]{x} B'],
    ['its [ escaped', 'A \\[uno]{x} B', 'A [uno]{x} B'],
    ['a [ after it', 'A uno]{x} B [z]', 'A uno]{x} B [z]'],
    ['a task only', '- [ ] uno]{x} B', 'uno]{x} B'],
    ['a link only', 'A [l](http://x.com) uno]{x} B', 'uno]{x} B'],
    ['an image only', 'A ![l](http://x.com/i.png) uno]{x} B', 'uno]{x} B'],
    ['a reference only', 'A [l][r] uno]{x} B\n\n[r]: http://x.com', 'uno]{x} B'],
    ['a short reference only', 'A [r] uno]{x} B\n\n[r]: http://x.com', 'uno]{x} B'],
    ['a note only', 'A[^1] uno]{x} B\n\n[^1]: Note.', 'uno]{x} B'],
    ['an image of a reference only', 'A ![l][r] uno]{x}\n\n[r]: http://x.com/i', 'uno]{x}'],
    ['a link with brackets only', 'A [l [1] m](http://x.com) uno]{x} B', 'uno]{x} B'],
    ['a bare address with brackets only', 'A http://x.com?q=[1] uno]{x} B', 'uno]{x} B'],
    ['in code', 'A [uno ] `dos]{x}` B', 'A [uno ] `dos]{x}` B'],
    ['in an HTML comment', 'A [uno ] <!-- dos]{x} --> B', 'A [uno ] <!-- dos]{x} --> B'],
    ['its [ in an HTML comment', 'A <!-- [uno ] --> dos]{x} B', 'dos]{x} B'],
    ['in the address of a link', 'A [uno ] [l](http://x.com?q=]{x}) B', 'A [uno ] [l](http'],
  ])('is fine: %s', async (_name, body, printed) => {
    const result = await process_(doc(OFF, body));
    expect(plain(result.content)).toContain(printed);
    expect(result.warnings).toEqual([]);
  });

  it('is not looked for with --no-clauses', async () => {
    const text = doc(OFF, 'A [uno ] dos]{x} B');
    expect(plain((await process_(text, { noClauses: true })).content)).toBe('A [uno ] dos]{x} B');
  });

  describe('in another block', () => {
    it.each([
      ['paragraphs', '[A clause ] here.\n\nMore text.]{x}'],
      ['a section', '[l. VIP ] here\n\nSupport all day.]{x}'],
      ['a title', 'l. [VIP ] here\n\nSupport all day.]{x}'],
      ['a list', '[- a ] b\n- c\n- d]{x}'],
      ['with the ] in the second one', '[A clause.\n\nMore (0, 10] text.]{x}'],
    ])('a clause of several %s is never published in part', async (_name, body) => {
      const error = await failure(doc(OFF, body));
      expect(error.code).toBe('TEMPLATE_ERROR');
      expect(error.message).toContain('has no pair: another "]"');
    });

    it.each([
      ['in the middle of a line', 'A [note] here.\n\nText optional]{x} end.'],
      ['at the end, with the [ in the middle', 'A [note] here.\n\nText optional.]{x}'],
      ['at the start, with the ] inside a sentence', '[Note] here.\n\nText optional]{x} end.'],
      ['in another item', '- A [b] c\n- C d]{x} e'],
      ['in another header line', 'l. A [b] c\nll. C d]{x} e'],
      ['in another HTML paragraph', '<p>A [b]</p>\n<p>C d]{x} e</p>'],
    ])('a bracket %s is only a warning', async (_name, body) => {
      const result = await process_(doc(OFF, body));
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toMatch(/^document:\d+: the bracket of "\]\{x\}.*has no pair/);
      expect(result.content).toContain(']{x}');
    });

    it('goes to stderr, and --strict does not count it', async () => {
      write('in.md', doc(OFF, 'A [note] here.\n\nText optional]{x} end.'));
      const result = await run(['in.md', '--stdout', '--strict']);
      expect(result.exitCode).toBe(0);
      expect(result.stderr).toContain('in.md:9: the bracket of "]{x} end." has no pair');
      expect(result.stderr).toContain('(in.md:7)');
    });

    it('says nothing after a link, a task or a note', async () => {
      const body = '- [ ] [l](http://x.com)[^1]\n\nText optional]{x} end.\n\n[^1]: Note.';
      expect((await process_(doc(OFF, body))).warnings).toEqual([]);
    });
  });

  it.each([
    ['in another block', 'A [note] here.\n\nText optional]{x} end.\n\n'],
    ['next to links', 'A [l](http://x.com) optional]{x} end.\n\n'],
  ])(
    'checks a document in linear time: %s',
    async (_name, part) => {
      const { translateClauses } = await import('../../src/core/pipeline/optional-clauses.js');
      const time = (count: number): number => {
        const text = part.repeat(count);
        const start = performance.now();
        translateClauses(text, '', String);
        return performance.now() - start;
      };
      time(200);
      expect(time(5000)).toBeLessThan(Math.max(time(500), 5) * 40);
    },
    30_000
  );
});
