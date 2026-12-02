/**
 * T43: the template prints each value as an opaque marker, and the value goes into
 * the Markdown tree as literal text. Checks of F16 (C69), F23 (C13), F59, F63, F77
 * and F96, through the library and the CLI.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import yaml from 'js-yaml';
import { processLegalMarkdown } from '../../src/index';
import { renderHtmlBody } from '../../src/core/pipeline/html-body';
import type { LegalMarkdownProcessorOptions } from '../../src/extensions/remark/legal-markdown-processor';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-values-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

type Data = Record<string, unknown>;

const document = (data: Data, body: string): string => `---\n${yaml.dump(data)}---\n\n${body}\n`;

async function render(
  data: Data,
  body: string,
  options: LegalMarkdownProcessorOptions = {}
): Promise<string> {
  const result = await processLegalMarkdown(document(data, body), { basePath: dir, ...options });
  return result.content.trim();
}

/** The HTML of a document, with its review markup. */
async function html(data: Data, body: string, options?: LegalMarkdownProcessorOptions) {
  const { ast } = await processLegalMarkdown(document(data, body), { basePath: dir, ...options });
  return renderHtmlBody(ast, { highlight: true }).trim();
}

/** What a page shows of some HTML. */
const visible = (text: string): string =>
  text
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

const span = (field: string, kind: string, text: string): string =>
  `<span class="legal-field ${kind}" data-field="${field}">${text}</span>`;

const tracking = { enableFieldTracking: true };

/** Texts that mean something to the pipeline or to Markdown. */
const DIRECTIVES = [
  '@import inc.md',
  '{{other}}',
  '{{{other}}}',
  '{{#if other}}x{{/if}}',
  '# Heading',
  'l. Heading',
  '|ref|',
  '[clause]{other}',
  '[{{other}} clause] x',
  '1. item',
  '- item',
  '> quote',
  '**bold** *it* __bold__ _it_ ~~del~~',
  '`code`',
  '[link](https://example.com)',
  '![image](x.png)',
  '<b>html</b> <!-- no -->',
  '&amp; R&D',
  '***',
  '__________',
  'a | b',
  '\\*x\\*',
  '$& $1',
];

describe('a value is literal text (F16)', () => {
  const other = { other: 'EXPANDED' };
  const template = 'l. |ref| Title |ref|';

  beforeEach(() => {
    fs.writeFileSync(path.join(dir, 'inc.md'), 'IMPORTED');
  });

  it('C69: a helper does not print a directive', async () => {
    expect(await render({ note: '@import inc.md' }, '{{trim note}}')).toBe('@import inc.md');
    expect(await render({ a: '{{b}}', b: 'B' }, '{{trim a}}')).toBe('{{b}}');
  });

  it('C69: through the CLI', async () => {
    fs.writeFileSync(path.join(dir, 'a.md'), document({ note: '@import inc.md' }, '{{trim note}}'));
    const result = await runCli(['a.md', '--stdout'], { dir });
    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe('@import inc.md');
  });

  describe.each([
    ['root', (value: string) => [{ value }, '{{value}}'] as const],
    ['helper', (value: string) => [{ value }, '{{default value "x"}}'] as const],
    ['loop', (value: string) => [{ items: [value] }, '{{#each items}}{{this}}{{/each}}'] as const],
    [
      'loop of objects',
      (value: string) => [{ items: [{ value }] }, '{{#each items}}{{value}}{{/each}}'] as const,
    ],
  ])('in a %s', (_place, make) => {
    it.each(DIRECTIVES)('%s', async value => {
      for (const options of [{}, tracking]) {
        const [data, body] = make(value);
        const output = await html({ ...data, ...other }, `${template}\n\nA ${body} B`, options);
        const paragraph = output.split('\n').at(-1)!;
        expect(visible(paragraph)).toBe(`A ${value} B`);
        // Nothing but the paragraph and the tracking span
        expect(paragraph.replace(/<\/?(p|span)\b[^>]*>/g, '')).not.toContain('<');
      }
    });

    it.each(DIRECTIVES)('%s, alone in its paragraph', async value => {
      for (const options of [{}, tracking]) {
        const [data, body] = make(value);
        const output = await html({ ...data, ...other }, `x\n\n${body}`, options);
        expect(visible(output.split('\n').at(-1)!)).toBe(value);
        expect(output).toMatch(/^<p>x<\/p>\n<p>[^\n]*<\/p>$/);
      }
    });
  });

  it('the same value is the same text in the root, in a helper and in a loop', async () => {
    const value = '# **R&D** <b> _x_';
    const data = { value, items: [value] };
    const body = '{{value}}\n\n{{default value ""}}\n\n{{#each items}}\n{{this}}\n{{/each}}';
    const [root, helper, loop] = (await render(data, body)).split('\n\n');
    expect(helper).toBe(root);
    expect(loop).toBe(root);
  });

  it('what a value and the text form together is not Markdown either', async () => {
    expect(await html({ n: 1 }, '{{n}}. Title')).toBe('<p>1. Title</p>');
    expect(await html({ d: '-' }, '{{d}} item')).toBe('<p>- item</p>');
    expect(await html({ h: '#' }, '{{h}} title')).toBe('<p># title</p>');
    expect(await html({ a: '*' }, '{{a}}text{{a}}')).toBe('<p>*text*</p>');
  });

  it('the number of an item is part of the text', async () => {
    const body = '{{#each items}}\n{{add @index 1}}. {{this}}\n{{/each}}';
    expect(await render({ items: ['a', 'b'] }, body)).toBe('1. a\n2. b');
    expect(await render({ items: ['a'] }, body, tracking)).toBe(
      `1. ${span('.', 'imported-value', 'a')}`
    );
  });

  it('a multi-line value stays in its node', async () => {
    const data = { v: 'one\n# two\n\nthree' };
    expect(await html(data, '- {{v}}\n- x')).not.toMatch(/<h1/);
    expect(await render(data, '# {{v}}')).toBe('# one # two three');
    expect(await render(data, '| {{v}} |\n| --- |\n| x |')).toContain('| one # two three |');
    const tracked = await render(data, 'A {{v}} B', tracking);
    expect(tracked).toBe(
      `A ${span('v', 'imported-value', 'one\n\\# two')}\n\n${span('v', 'imported-value', 'three')} B`
    );
  });

  it('a hard break before a tracked value is kept', async () => {
    expect(await html({ a: 'x' }, '{{a}}  \n{{a}}', tracking)).toContain('<br>');
  });

  it('the title of a reference has the value', async () => {
    const { metadata } = await processLegalMarkdown(
      document({ name: 'A "q" |x| `c`' }, 'l. {{name}} `"` |key|\n\nSee |key|.')
    );
    expect(metadata._cross_references).toMatchObject([{ key: 'key' }]);
    expect(JSON.stringify(metadata._cross_references)).not.toMatch(/[-]/);
  });
});

describe('a marker is not a value (F16)', () => {
  const characters = (from: number, to: number): string =>
    Array.from({ length: to - from }, (_, index) => String.fromCharCode(from + index)).join('');

  it('a value that looks like a marker, or has one of another field', async () => {
    // The markers of a document whose values use none of these characters
    const marker = characters(0xe000, 0xe040);
    const pieces = [...marker].map(open => `${open}`);
    const data = { secret: 'SECRET', fake: marker, pieces: pieces.join(' ') };
    for (const options of [{}, tracking]) {
      const output = await render(data, '{{fake}} {{pieces}} {{upper fake}} {{secret}}', options);
      expect(visible(output)).toBe(`${marker} ${data.pieces} ${marker} SECRET`);
    }
  });

  it('private characters in the text, in a key, in code and in a value', async () => {
    const body = ' `{{a}}` \\{{a}} {{#each map}}{{@key}}={{this}}{{/each}} {{a}}';
    const data = { a: '', map: { 'k': 'v' } };
    expect(await render(data, body)).toBe(' `{{a}}` {{a}} k=v ');
  });

  it('a document that uses the whole private use area', async () => {
    const all = characters(0xe000, 0xf900);
    const output = await render({ all, b: 'B' }, '{{all}} `{{b}}` {{b}} [x]{b}');
    expect(output).toBe(`${all} \`{{b}}\` B x`);
  });

  it('every marker is resolved, however many', async () => {
    const items = Array.from({ length: 1234 }, (_, index) => `v${index}`);
    const output = await render({ items }, '{{#each items}}{{this}} {{/each}}');
    expect(output).toBe(items.join(' '));
  });
});

describe('{{{field}}} is inline Markdown', () => {
  it('bold, italics, links and code', async () => {
    const data = { v: '**b** *i* [l](https://e.com) `c` ~~d~~', items: ['**x**'] };
    expect(await render(data, 'A {{{v}}} B')).toBe(`A ${data.v} B`);
    expect(await render(data, 'A {{{default v ""}}} B')).toBe(`A ${data.v} B`);
    expect(await render(data, '{{#each items}}{{{this}}}{{/each}}')).toBe('**x**');
    expect(await render(data, 'l. H {{{v}}}')).toBe(`# 1. H ${data.v}`);
    expect(await render(data, 'll. H {{{v}}}')).toContain(`H ${data.v}`);
    expect(await render(data, '{{{v}}}', tracking)).toBe(span('v', 'imported-value', data.v));
  });

  const NOT_INLINE = [
    '# Heading',
    'Heading\n===',
    'l. Heading',
    '|ref|',
    '@import inc.md',
    '{{other}}',
    '{{#if other}}x{{/if}}',
    '[clause]{other}',
    '- item',
    '1. item',
    '> quote',
    '    code',
    '```\ncode\n```',
    'a | b\n--- | ---\n1 | 2',
    '[^1]: note',
    '[label]: https://e.com',
    '<h1>html</h1>',
    '![image](x.png)',
    '***',
  ];

  describe.each([
    ['root', (v: string) => [{ v }, '{{{v}}}'] as const],
    ['helper', (v: string) => [{ v }, '{{{default v ""}}}'] as const],
    ['loop', (v: string) => [{ items: [v] }, '{{#each items}}\n{{{this}}}\n{{/each}}'] as const],
  ])('in a %s, the rest is text', (_place, make) => {
    it.each(NOT_INLINE)('%s', async value => {
      fs.writeFileSync(path.join(dir, 'inc.md'), 'IMPORTED');
      for (const options of [{}, tracking]) {
        const [data, body] = make(value);
        const document = `l. Title |ref|\n\n${body}\n\n[label] [^1]`;
        const output = await html({ ...data, other: 'EXPANDED' }, document, options);
        expect(output.match(/<h\d/g)).toHaveLength(1);
        expect(output).not.toMatch(/<(ul|ol|blockquote|pre|table|hr|img|h1>html)/);
        expect(output).not.toMatch(/IMPORTED|EXPANDED|Article 1/);
        expect(output).toContain('[label] [^1]');
      }
    });
  });
});

describe('a field in any kind of node (F77)', () => {
  const data = { url: 'https://e.com/a', name: 'a|b', text: '<x> "q"' };

  it('a link destination has the value', async () => {
    for (const options of [{}, tracking]) {
      expect(await html(data, '[enlace]({{url}})', options)).toBe(
        '<p><a href="https://e.com/a">enlace</a></p>'
      );
    }
  });

  it('destinations, titles and alternative texts never have a span', async () => {
    const body =
      '![{{name}}]({{url}} "t {{name}}") [e](https://e.com/{{name}}/x)\n\n[r][d]\n\n[d]: {{url}}/d';
    const output = await render(data, body, tracking);
    expect(output).toBe(
      '![a|b](https://e.com/a "t a|b") [e](https://e.com/a|b/x)\n\n[r][d]\n\n[d]: https://e.com/a/d'
    );
  });

  it('a destination with spaces and parentheses is still one', async () => {
    const output = await html({ url: '/a b(c' }, '[e]({{url}})');
    expect(output).toBe('<p><a href="/a%20b(c">e</a></p>');
  });

  it('a field in a table cell does not break the table', async () => {
    const body = '| A | B |\n| --- | --- |\n| {{name}} | {{upper name}} |';
    for (const options of [{}, tracking]) {
      const output = await html(data, body, options);
      expect(output.match(/<td>/g)).toHaveLength(2);
      const cells = [...output.matchAll(/<td>(.*?)<\/td>/g)].map(match => visible(match[1]));
      expect(cells).toEqual(['a|b', 'A|B']);
    }
    expect(await render(data, body, tracking)).toContain(span('name', 'imported-value', 'a\\|b'));
  });

  it('code has no span', async () => {
    expect(await render(data, 'x\n\n    {{name}}', tracking)).toBe('x\n\n```\na|b\n```');
    expect(await render(data, '`{{name}}`', tracking)).toBe('`{{name}}`');
  });

  it('a link in a legal heading', async () => {
    const output = await render(
      data,
      'l. **{{name}}** and [x {{name}}](https://e.com/{{name}})',
      tracking
    );
    expect(output).not.toMatch(/\]\([^)]*<span/);
    expect(output).toContain(`**${span('name', 'imported-value', 'a|b')}**`);
  });

  it('HTML: text is escaped, and an attribute or a comment has no span', async () => {
    const body =
      '<div title="{{text}}" data-a=\'x > y {{text}}\'>{{text}}</div>\n\n<!-- {{text}} -->';
    const escaped = '&lt;x&gt; &quot;q&quot;';
    expect(await render(data, body, tracking)).toBe(
      `<div title="${escaped}" data-a='x > y ${escaped}'>${span('text', 'imported-value', escaped)}</div>` +
        '\n\n<!-- <x> "q" -->'
    );
    expect(await render({ c: '--> <b>' }, '<!-- {{c}} -->')).toBe('<!-- --&gt; <b> -->');
  });

  it('the branch that prints is highlighted without breaking its structure', async () => {
    const body = '{{#if name}}\nl. Title\n\n```\ncode\n```\n\n| a |\n| - |\n| b |\n{{/if}}';
    const output = await html(data, body, tracking);
    expect(output).toContain('<h1 class="legal-header-level-1">1. <span');
    expect(output).toContain('<pre><code>code\n</code></pre>');
    expect(output).toContain('<table>');
  });
});

describe('literal template syntax (F63)', () => {
  it('in code, in a fence and escaped', async () => {
    const body = '`{{campo}}` \\{{campo}} {{campo}}\n\n```\n{{campo}}\n```';
    expect(await render({ campo: 'V' }, body)).toBe(
      '`{{campo}}` {{campo}} V\n\n```\n{{campo}}\n```'
    );
  });
});

describe('large documents (F59)', () => {
  it('10,001 fields, through the CLI', async () => {
    const body = Array.from({ length: 10_001 }, (_, i) => `{{f${i % 7}}}`).join('\n\n');
    const data = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`f${i}`, `value${i}`]));
    fs.writeFileSync(path.join(dir, 'big.md'), document(data, body));
    const result = await runCli(['big.md', 'big.out.md'], { dir });
    expect(result.exitCode, result.stderr).toBe(0);
    const output = fs.readFileSync(path.join(dir, 'big.out.md'), 'utf8');
    expect(output.match(/value\d/g)).toHaveLength(10_001);
  }, 60_000);

  it('10,001 clauses', async () => {
    const body = Array.from({ length: 10_001 }, () => '[x]{ok}').join('\n\n');
    expect((await render({ ok: true }, body)).match(/x/g)).toHaveLength(10_001);
  }, 60_000);

  it.each([
    '{{#each a}}{{#each @root.a}}{{/each}}{{/each}}',
    '{{#a}}{{#each @root.a}}{{/each}}{{/a}}',
  ])('the loops have a limit: %s', async body => {
    const a = Array.from({ length: 400 }, (_, index) => index);
    await expect(render({ a }, body)).rejects.toThrow(
      /^document:\d+: \{\{#.*: the loops of the document add up to more than 100000 iterations$/
    );
  });
});

describe('errors of the template (F96)', () => {
  async function failure(body: string, data: Data = { a: 1 }) {
    fs.writeFileSync(path.join(dir, 'doc.md'), document(data, body));
    const { exitCode, stderr } = await runCli(['doc.md', '--stdout'], { dir });
    return { exitCode, stderr };
  }

  it('a brace without its pair inside code does nothing', async () => {
    expect(await render({}, 'a `{{unclosed` b\n\n```\n{{#if\n```')).toBe(
      'a `{{unclosed` b\n\n```\n{{#if\n```'
    );
  });

  // The frontmatter `a: 1` takes three lines, and the body starts at line 5
  it.each([
    ['text\n\n{{unclosed', 7, 'there is no }} for it'],
    ['text\n\n{{unclosed and {{a}}', 7, 'not a valid expression'],
    ['{{#if a}}\ntext', 5, 'there is no {{/if}} for it'],
    ['x\n{{/if}}', 6, 'there is no open block for it'],
    ['{{#if a}}\nx\n{{/each}}', 7, 'it closes {{#if a}} of line'],
    ['x {{}}', 5, 'not a valid expression'],
    ['{{#if a and b}}x{{/if}}', 5, 'a condition is a single expression'],
    ['{{#if and a b}}x{{/if}}', 5, 'a condition is a single expression'],
    ['{{#if not b}}x{{/if}}', 5, 'a condition is a single expression'],
    ['{{#if a and a < 10}}x{{/if}}', 5, 'there is no helper "a"'],
    ['{{#unless a or b}}x{{/unless}}', 5, 'a condition is a single expression'],
    ['{{#if a}}x\n{{else if a and b}}y{{/if}}', 6, 'a condition is a single expression'],
    ['{{#if}}x{{/if}}', 5, 'a condition is a single expression'],
    ['{{#if a = 1}}x{{/if}}', 5, 'a condition is a single expression'],
    ['{{#each a b}}x{{/each}}', 5, 'it takes one operand'],
    ['{{#if false}}\n{{#if a\n and b}}x{{/if}}{{/if}}', 6, 'a condition is a single expression'],
    ['{{nope a}}', 5, 'there is no helper "nope"'],
    ['{{upper (nope a)}}', 5, 'there is no helper "nope"'],
    ['{{#nope a}}x{{/nope}}', 5, 'there is no block "nope"'],
    ['{{#trim a}}x{{/trim}}', 5, '"trim" is not a block'],
    ['{{> part}}', 5, 'partials are not supported'],
    ['x\n\n{{upper(a)}}', 7, 'Legacy template syntax'],
    ['{{@today}}\n{{formatDate a "nope"}}', 6, 'error in the helper "formatDate"'],
    ['{{#if a}}\n\n{{pluralize "x" "y"}}{{/if}}', 7, 'error in the helper "pluralize"'],
    ['{{@today[nope]}}', 5, 'Unknown date format "nope"'],
    ['{{#each a}}{{/each}}\n{{#if (gt (round "1.500") 1)}}x{{/if}}', 6, 'helper "round"'],
    ['[x\ny]{(formatDate a "nope")}', 6, 'of an optional clause: error in the helper'],
    ['[{{formatDate a "nope"}}]{a}', 5, 'error in the helper "formatDate"'],
  ])('%j', async (body, line, message) => {
    const { exitCode, stderr } = await failure(body);
    expect(stderr).toContain(`doc.md:${line}: `);
    expect(stderr).toContain(message);
    expect(stderr).not.toMatch(/is not a function|Cannot read prop|Expecting '|lookupProperty/);
    expect(exitCode).toBe(6);
  });

  it('names the imported file', async () => {
    fs.writeFileSync(path.join(dir, 'inc.md'), '---\nb: 1\n---\n\nx\n\n{{nope b}}\n');
    const { exitCode, stderr } = await failure('@import inc.md');
    expect(exitCode).toBe(6);
    expect(stderr).toContain('inc.md:7: {{nope b}}: there is no helper "nope"');
  });

  it('a helper that cannot use its operands does not show a JavaScript error', async () => {
    const { exitCode, stderr } = await failure('{{join a}}', { a: { b: 1 } });
    if (exitCode !== 0) expect(stderr).not.toMatch(/is not a function|Cannot read/);
  });

  it('shows the code and the escapes of the document as they are', async () => {
    const { stderr } = await failure('`x` {{nope "`y`"}}');
    expect(stderr).not.toMatch(/[-]/);
  });
});

describe('documents processed at once (F23)', () => {
  const fields = (prefix: string, count: number): Data =>
    Object.fromEntries(
      Array.from({ length: count }, (_, i) => [`${prefix}${i}`, `${prefix}-v${i}`])
    );
  const uses = (data: Data): string =>
    Object.keys(data)
      .map(name => `{{${name}}}`)
      .join('\n\n');

  it('C13: the report of a document only has its fields', async () => {
    const a = fields('a', 3);
    const b = fields('b', 40);
    const [first, second] = await Promise.all([
      processLegalMarkdown(document(a, uses(a)), tracking),
      processLegalMarkdown(document(b, uses(b)), tracking),
    ]);
    expect(first.fieldReport?.uniqueFields).toBe(3);
    expect(first.fieldReport?.totalFields).toBe(3);
    expect([...first.fieldReport!.fields.keys()].sort()).toEqual(Object.keys(a));
    expect(second.fieldReport?.uniqueFields).toBe(40);
  });

  it('options, highlighted branches, values, errors and warnings do not cross', async () => {
    const text = (name: string) =>
      document({ name, ok: true }, `{{#if ok}}{{name}}{{/if}} {{upper name}} {{missing_${name}}}`);
    const bad = (name: string) => document({ name }, `x\n\n${name}\n\n{{nope_${name} name}}`);
    const jobs = Array.from({ length: 20 }, (_, i) => {
      const name = `n${i}`;
      if (i % 3 === 2)
        return processLegalMarkdown(bad(name), { source: { name: `${name}.md`, text: bad(name) } });
      return processLegalMarkdown(text(name), { enableFieldTracking: i % 3 === 0 });
    });
    const results = await Promise.allSettled(jobs);
    results.forEach((result, i) => {
      const name = `n${i}`;
      if (i % 3 === 2) {
        expect(result.status).toBe('rejected');
        expect((result as PromiseRejectedResult).reason.message).toBe(
          `${name}.md:9: {{nope_${name} name}}: there is no helper "nope_${name}"`
        );
        return;
      }
      const { value } = result as PromiseFulfilledResult<Awaited<(typeof jobs)[number]>>;
      expect(visible(value.content).trim()).toBe(
        `${name} ${name.toUpperCase()} {{missing_${name}}}`
      );
      expect(value.content.includes('logic.branch.1')).toBe(i % 3 === 0);
      expect(value.content).not.toContain('logic.branch.2');
      expect(value.unresolvedFields).toEqual([`missing_${name}`]);
    });
  });
});
