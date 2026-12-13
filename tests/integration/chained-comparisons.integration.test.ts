/**
 * T58: chained comparisons, through `processLegalMarkdown` and the CLI.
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

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-conditions-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('chained comparisons', () => {
  const DATA = 'a: 3\nb: 2\nc: 5\nt: true\nlist: [1, 2]';

  it.each([
    ['#if', '{{#if a > b > c}}Yes{{/if}}', '{{#if a > b > c}}: '],
    ['#unless', '{{#unless a > b > c}}Yes{{/unless}}', '{{#unless a > b > c}}: '],
    ['else if', '{{#if t}}Yes{{else if a > b > c}}No{{/if}}', '{{else if a > b > c}}: '],
    [
      'a clause',
      '[Yes]{a > b > c}',
      'cannot evaluate the condition "a > b > c" of an optional clause: ',
    ],
  ])('exit 6 with the file, the line and the way out: %s', async (_name, body, tag) => {
    write('in.md', doc(DATA, `Text.\n\n${body}`));
    const result = await run(['in.md', '--stdout']);

    expect(result.exitCode).toBe(6);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim()).toBe(
      `[error] TEMPLATE_ERROR: in.md:11: ${tag}comparisons cannot be chained; write "a > b && b > c"`
    );
  });

  it('names the import and its line', async () => {
    write('part.md', 'Part.\n\n{{#if a > b > c}}Yes{{/if}}\n');
    write('in.md', doc(DATA, '@import part.md'));
    const result = await run(['in.md', '--stdout']);

    expect(result.exitCode).toBe(6);
    expect(result.stderr).toContain('part.md:3: {{#if a > b > c}}: comparisons cannot be chained');
  });

  const operators = ['>', '<', '>=', '<=', '==', '!='];
  const pairs = operators.flatMap(first => operators.map(second => [first, second]));
  it.each(pairs)('is an error with %s and %s, also without spaces', async (first, second) => {
    const out = `write "a ${first} b && b ${second} c"`;
    for (const body of [`{{#if a ${first} b ${second} c}}x{{/if}}`, `[x]{a${first}b${second}c}`]) {
      const error = await failure(doc(DATA, body));
      expect(error.code).toBe('TEMPLATE_ERROR');
      expect(error.message).toContain(out);
    }
  });

  it.each([
    ['four operands', 'a > b > c > 1', 'a > b && b > c && c > 1'],
    ['mixed operators', 'a >= b == c < 1', 'a >= b && b == c && c < 1'],
    ['all in parentheses', '(a > b > c)', 'a > b && b > c'],
    ['before &&', 'a > b > c && t', 'a > b && b > c'],
    ['after &&', 't && a > b > c', 'a > b && b > c'],
    ['before ||', 'a > b > c || t', 'a > b && b > c'],
    ['after ||', 't || t && a > b > c', 'a > b && b > c'],
    ['in parentheses with &&', 't && (a > b > c)', 'a > b && b > c'],
    ['negated', '!(a > b > c)', 'a > b && b > c'],
    ['a comparison of chained ones', '(a > b > c) == t', 'a > b && b > c'],
    ['on the right of a comparison', 't == (a > b > c)', 'a > b && b > c'],
    ['with literals', '10 > a > 1', '10 > a && a > 1'],
    ['with texts', '"x > y" == \'b\' == "c"', '"x > y" == \'b\' && \'b\' == "c"'],
    ['with paths', 'a < o.b < o.c', 'a < o.b && o.b < o.c'],
    ['with helper calls', '1 < (length list) < 5', '1 < (length list) && (length list) < 5'],
    ['with a grouped operand', '(a > b) > b > c', '(a > b) > b && b > c'],
    ['with @today', 'd < @today < e', 'd < @today && @today < e'],
  ])('is an error, %s: %s', async (_name, condition, out) => {
    for (const body of [`{{#if ${condition}}}x{{/if}}`, `[x]{${condition}}`]) {
      const error = await failure(doc(DATA, body));
      expect(error.code).toBe('TEMPLATE_ERROR');
      expect(error.message).toContain(`comparisons cannot be chained; write "${out}"`);
    }
  });

  it('is an error inside a helper call, as any operator there', async () => {
    for (const body of ['{{#if (and (a > b > c) t)}}x{{/if}}', '[x]{(and (a > b > c) t)}']) {
      expect((await failure(doc(DATA, body))).code).toBe('TEMPLATE_ERROR');
    }
  });

  it('is an error in a branch or a loop that does not run, and over two lines', async () => {
    const message = 'comparisons cannot be chained';
    for (const body of [
      '{{#if no}}{{#if a > b > c}}x{{/if}}{{/if}}',
      '{{#each none}}{{#if a > b > c}}x{{/if}}{{/each}}',
      '[y [x]{a > b > c}]{no}',
      '{{#if a > b\n > c}}x{{/if}}',
    ]) {
      expect((await failure(doc(DATA, body))).message).toContain(message);
    }
  });

  it.each([
    ['a > b', 'Yes'],
    ['a > c', 'No'],
    ['a > b && b > c', 'No'],
    ['a > b && b < c', 'Yes'],
    ['a > c || b < c && t', 'Yes'],
    ['(a > b && b > 1) || a == c', 'Yes'],
    ['!(a > b)', 'No'],
    ['(a > b) == t', 'Yes'],
    ['(a > b) == (c > b)', 'Yes'],
    ['t != (a > c)', 'Yes'],
    ['(and (gt a b) (gt b c))', 'No'],
    ['(gt a b) == t', 'Yes'],
    ['(length list) > 1 && a >= 3', 'Yes'],
    ['"a > b > c" == "x"', 'No'],
    ["'a > b > c' != 'x'", 'Yes'],
    ['"a && b > c > d"', 'Yes'],
  ])('does not change %s', async (condition, printed) => {
    const bodies = [
      [`{{#if ${condition}}}Yes{{else}}No{{/if}}`, printed],
      [`{{#if no}}{{else if ${condition}}}Yes{{else}}No{{/if}}`, printed],
      [`{{#unless ${condition}}}No{{else}}Yes{{/unless}}`, printed],
      [`A [Yes]{${condition}}`, printed === 'Yes' ? 'A Yes' : 'A'],
    ];
    for (const [body, expected] of bodies) {
      expect((await process_(doc(DATA, body))).content.trim()).toBe(expected);
    }
  });

  it.each([
    ['in code', '`{{#if a > b > c}}` and `[x]{a > b > c}`'],
    ['in a fence', '```\n{{#if a > b > c}}x{{/if}}\n```'],
    ['escaped', '\\{{#if a > b > c}}'],
    ['in a comment', '{{!-- {{#if a > b > c}} --}}Text'],
    ['in prose', 'Where a > b > c, always.'],
    ['in braces that are no clause', 'Where {a > b > c}, always.'],
  ])('is fine %s', async (_name, body) => {
    expect((await process_(doc(DATA, body))).warnings).toEqual([]);
  });

  it('leaves what is not processed as written', async () => {
    const noMixins = doc(DATA, '{{#if a > b > c}}x{{/if}}');
    expect((await process_(noMixins, { noMixins: true })).content).toContain('{{#if a > b > c}}');
    const noClauses = doc(DATA, 'A [x]{a > b > c}');
    expect((await process_(noClauses, { noClauses: true })).content).toContain('{a > b > c}');
  });
});
