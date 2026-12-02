/**
 * T41: code and escapes are masked before anything else, and optional clauses are
 * conditionals of the template. Checks of F12 (C4, D15), F94 (C84, S15) and F63,
 * through the library and the CLI.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { processLegalMarkdown } from '../../src/index';
import { translateClauses } from '../../src/core/pipeline/optional-clauses';
import type { LegalMarkdownProcessorOptions } from '../../src/extensions/remark/legal-markdown-processor';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-clauses-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const yaml = (metadata: string, body: string): string => `---\n${metadata}\n---\n\n${body}`;

async function render(text: string, options: LegalMarkdownProcessorOptions = {}): Promise<string> {
  return (await processLegalMarkdown(text, { basePath: dir, ...options })).content.trim();
}

async function failure(text: string): Promise<{ code: string; message: string }> {
  return processLegalMarkdown(text, { basePath: dir }).then(
    () => expect.unreachable('it should have failed'),
    (error: Error & { code: string }) => ({ code: error.code, message: error.message })
  );
}

describe('conditions (F12)', () => {
  it('C4: comparisons and dotted paths, through the CLI', async () => {
    const result = await runCli(['--stdin', '--stdout'], {
      dir,
      stdin:
        '---\namount: 1500\nclient:\n  premium: true\n---\nA [X]{amount >= 1000} [Y]{client.premium} B\n',
    });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('A X Y B');
  });

  it('D15: the documented example is kept', async () => {
    expect(await render(yaml('amount: 1500', 'X [shown]{amount >= 1000} Y'))).toBe('X shown Y');
  });

  it.each([
    ['a && !b', true],
    ['(a || b) && n > 4', true],
    ['a && b', false],
    ['(eq n 5) || b', true],
    ['(and a (gt n 9))', false],
    ['s == "x y"', true],
    ['s != "x y"', false],
    ['a ==\ntrue', true],
    ['true', true],
    ['false', false],
    ['missing', false],
    ['missing.path', false],
    ['none', false],
  ])('{%s} is %s, as in {{#if}}', async (condition, shown) => {
    const metadata = 'a: true\nb: false\nn: 5\ns: x y\nnone: []';
    const expected = shown ? '- text -' : '-  -';
    expect(await render(yaml(metadata, `\\- [text]{${condition}} -`))).toBe(`\\${expected}`);
    expect(await render(yaml(metadata, `\\- {{#if ${condition}}}text{{/if}} -`))).toBe(
      `\\${expected}`
    );
  });

  it.each([
    ['a b', 'not a single expression'],
    ['a AND b', 'not a single expression'],
    ['a = 1', 'not a single expression'],
    ['a >=', 'not a valid expression'],
    ['.class', 'not a valid expression'],
    ['f(a)', 'not a valid expression'],
    ['(shout a)', 'there is no helper "shout"'],
    ['(shout a) || b', 'there is no helper "shout"'],
    ['(formatDate "nope" "YYYY")', 'nope'],
  ])('{%s} is an error, never a removal', async (condition, reason) => {
    const error = await failure(yaml('a: true', `First.\n\n[text]{${condition}}\n`));
    expect(error.code).toBe('TEMPLATE_ERROR');
    expect(error.message).toContain('document:7: cannot evaluate the condition');
    expect(error.message).toContain(condition);
    expect(error.message).toContain(reason);
  });

  it('the error names the imported file and the CLI exits 6', async () => {
    fs.writeFileSync(path.join(dir, 'part.md'), '---\nk: v\n---\n\nOne.\n\n[x\ny]{a b}\n');
    fs.writeFileSync(path.join(dir, 'main.md'), 'Before.\n\n`code`\n\n@import part.md\n');
    const result = await runCli(['main.md', '--stdout'], { dir });
    expect(result.exitCode).toBe(6);
    expect(result.stderr).toContain('part.md:8: cannot evaluate the condition "a b"');
  });

  it('a template error does not show the masks', async () => {
    const { message } = await failure('`[a]{b}` [x {{#if a}}]{b} \\{{y}}');
    expect(message).not.toMatch(/[\uE000-\uF8FF]/);
  });

  it('inside a loop the condition is read on the item', async () => {
    const text = yaml(
      'vip: true\nitems:\n  - n: a\n    vip: true\n  - n: b',
      '{{#each items}}\n- {{n}}[ (vip)]{vip}\n{{/each}}\n'
    );
    expect(await render(text)).toBe('- a (vip)\n- b');
  });
});

describe('recognition (F94)', () => {
  it('ordinary Markdown followed by braces stays', async () => {
    const text =
      'See [the docs][ref]{x}, [ref]{x} and [ref][]{x}, note[^1]{show}.\n\n' +
      '- [ ] {done} task\n- [x] {done} task\n\n[ref]: http://a.b\n\n[^1]: Note\n';
    expect(await render(text)).toBe(text.trim());
  });

  it('brackets that are not valid Markdown still keep their text', async () => {
    expect(await render('[the docs][nowhere]{x}')).toBe('\\[the docs]\\[nowhere]{x}');
    expect(await render('- [ ]{done} task')).toBe('- \\[ ]{done} task');
    expect(await render('\\[text]{x}')).toBe('\\[text]{x}');
    expect(await render('a]{x} [b]{} [c]{{d}}')).toBe('a]{x} \\[b]{} \\[c]{{d}}');
  });

  it('clauses nest, and keep links and brackets inside', async () => {
    expect(await render(yaml('a: true', '[A [in]{no} [[1] [l](u)]{a}.]{a}'))).toBe(
      'A  \\[1] [l](u).'
    );
    expect(await render('A [x [y]{a} z]{no} B')).toBe('A  B');
  });

  it('a clause around imported text with brackets is recognised', async () => {
    fs.writeFileSync(path.join(dir, 'part.md'), 'See [1], [link](u) and a[0].\n\n- [ ] box\n');
    const text = 'Before.\n\n[\n@import part.md\n]{yes}\n\nAfter.';
    expect(await render(yaml('yes: true', text))).toBe(
      'Before.\n\nSee \\[1], [link](u) and a\\[0].\n\n- [ ] box\n\nAfter.'
    );
    expect(await render(text)).toBe('Before.\n\nAfter.');
  });

  it('the line of a clause is not swallowed', async () => {
    expect(await render('One\n[\nx\n]{no}\nTwo')).toBe('One\n\nTwo');
  });

  it('takes [{{key}}text] with a simple key, unless it is a link', async () => {
    const text =
      '- [{{k}}text] [{{no}}gone]\n- [{{k}}a](u) [{{k}}b][c]\n- [{{k}}]\n- [{{o.k}}x]\n' +
      '- [{{n}} signs.]{k}\n- [{{k}}x]{{n}}\n';
    expect(await render(yaml('k: true\nn: ACME\no:\n  k: yes', text))).toBe(
      '- text\n- [truea](u) \\[trueb]\\[c]\n- \\[true]\n- \\[yesx]\n- ACME signs.\n- xACME'
    );
  });

  it('noClauses leaves them as they are', async () => {
    expect(await render('[text]{a b}', { noClauses: true })).toBe('\\[text]{a b}');
  });

  it('a header whose whole title is removed disappears and takes no number', async () => {
    const text =
      'l. One\n\nll. [Hidden]{no}\n\nll. [A]{no} [B]{no}\n\nll. [{{no}}C]\n\n' +
      'll. [Kept]{yes}\n\n# [Gone]{no}\n\nl. Two[ gone]{no}\n';
    expect(await render(yaml('yes: true', text))).toBe('# 1. One\n\n##   1. Kept\n\n# 2. Two');
  });

  it('with tracking, a clause that is a section keeps its header', async () => {
    const text = yaml('a: true\nn: X', '[l. Head\n\nBody {{n}}.]{a}');
    expect(await render(text, { enableFieldTracking: true })).toMatch(
      /^# 1\. Head\n\nBody <span class="legal-field[^>]*>X<\/span>\.$/
    );
  });
});

describe('code and escapes', () => {
  it('F63: code is literal and an escape prints its field', async () => {
    const code =
      '`{{c}} [a]{no} \\{{c}}`\n\n```js {{c}} [a]{no}\n[a]{b c} {{c}} @today l. x\n```\n\n' +
      '> ```\n> {{#if c}} [\n> ```\n\n- ```\n  [x]{y}\n  ```';
    expect(await render(yaml('c: X', code), { enableFieldTracking: true })).toBe(code);
    expect(await render(yaml('c: X', '\\{{c}} \\{{a_b.c_d}} \\{{{c}}} {{c}}'))).toBe(
      '{{c}} {{a_b.c_d}} {{{c}}} X'
    );
  });

  it('keeps code in clauses, loops, headers and tables', async () => {
    const text = yaml(
      'a: true\nl: [1, 2]',
      '[Use `{{x}}`.]{a}\n\n{{#each l}}\n- {{this}} `{{x}}`\n{{/each}}\n\nl. The `[x]{y}` key\n\n' +
        '| a | b |\n| - | - |\n| `{{x}} \\| [y]{z}` | 1 |\n'
    );
    const result = await processLegalMarkdown(text, { basePath: dir });
    expect(result.content).toContain('Use `{{x}}`.');
    expect(result.content).toContain('- 1 `{{x}}`\n- 2 `{{x}}`');
    // The headers plugin flattens the code of a title (T46)
    expect(result.content).toContain('# 1. The \\[x]{y} key');
    expect(result.content).toContain('| `{{x}} \\| [y]{z}` | 1 |');
    expect(result.unresolvedFields).toEqual([]);
    expect(JSON.stringify([result.metadata, result.warnings])).not.toMatch(/[\uE000-\uF8FF]/);
  });

  it('old syntax in code is not an error', async () => {
    expect(await render('`{{upper(name)}}`')).toBe('`{{upper(name)}}`');
  });

  it('private use characters of the document survive', async () => {
    const own = '\uE000\uE001\uE020';
    expect(await render(yaml(`c: "${own}"`, `${own} {{c}} \`{${own}}\``))).toBe(
      `${own} ${own} \`{${own}}\``
    );
  });

  it('the source map still describes the assembled text', async () => {
    const text = 'a\n\n[b\nc]{no}\n\n```\n{{x}}\n```\n';
    const { sourceMap } = await processLegalMarkdown(text, { basePath: dir });
    expect(sourceMap.lines.map(origin => origin.line)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe('limits (S15)', () => {
  it('the 73-byte document takes less than a second', async () => {
    const text = `[${'a\n'.repeat(33)}] tail`;
    expect(text.length).toBe(73);
    const start = performance.now();
    await render(text);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it.each([
    ['unclosed', (n: number) => '['.repeat(n)],
    ['nested', (n: number) => '['.repeat(n) + 'a' + ']'.repeat(n)],
    ['unclosed tags', (n: number) => '[{{'.repeat(n)],
    ['unclosed conditions', (n: number) => '[a]{'.repeat(n)],
    ['a long block', (n: number) => `[${'a\n'.repeat(n)}] tail`],
  ])('the scanner is linear: %s', (_name, shape) => {
    const start = performance.now();
    translateClauses(shape(200_000), '\uE100', String);
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it('keeps each line of the text where it is', () => {
    const { content, clauses } = translateClauses('[a\nb]{c ==\n"d"} e\nf', '\uE100', String);
    expect(content.split('\n')).toHaveLength(4);
    expect(content.split('\n')[3]).toBe('f');
    expect(clauses).toEqual([{ condition: 'c == "d"', position: 4, start: 0 }]);
  });

  it('bounds the zero padding of a header format', async () => {
    const text = yaml('level-one: "%080000000n"\nlevel-two: "%080000000l1.%n"', 'l. A\n\nll. B\n');
    const zeros = '0'.repeat(19);
    expect(await render(text)).toBe(`# ${zeros}1 A\n\n##   ${zeros}1.1 B`);
  });
});
