/**
 * Template helpers exercised the way users reach them: a document with front
 * matter goes through processLegalMarkdown and the rendered text is checked.
 */
import { describe, expect, it } from 'vitest';
import { processLegalMarkdown } from '../../../src/index.js';

const FRONT = `---
name: john ronald tolkien
word: hello world
n: 7
f: 3.14159
neg: -5
list: [a, b, c]
empty: ""
price: 1234.5
---
`;

async function render(template: string, options: Record<string, unknown> = {}) {
  const result = await processLegalMarkdown(FRONT + template + '\n', options);
  return result.content.trim();
}

describe('string helpers', () => {
  it.each([
    ['{{upper name}}', 'JOHN RONALD TOLKIEN'],
    ['{{lower "ABC"}}', 'abc'],
    ['{{capitalize word}}', 'Hello world'],
    ['{{capitalizeWords name}}', 'John Ronald Tolkien'],
    ['{{titleCase name}}', 'John Ronald Tolkien'],
    ['{{kebabCase word}}', 'hello-world'],
    ['{{snakeCase word}}', 'hello_world'],
    ['{{camelCase word}}', 'helloWorld'],
    ['{{pascalCase word}}', 'HelloWorld'],
    ['{{clean "  a   b  "}}', 'a b'],
    ['{{trim "  x  "}}', 'x'],
    ['{{initials name}}', 'JRT'],
    ['{{join list " | "}}', 'a | b | c'],
    ['{{join list}}', 'a, b, c'],
    ['{{length list}}', '3'],
    ['{{length word}}', '11'],
    ['{{default empty "fallback"}}', 'fallback'],
    ['{{default word "fallback"}}', 'hello world'],
    ['{{padStart n 4 "0"}}', '0007'],
    ['{{padEnd n 4 "."}}', '7...'],
    ['{{contains word "WORLD"}}', 'true'],
    ['{{contains word "WORLD" true}}', 'false'],
    ['{{replaceAll word "l" "L"}}', 'heLLo worLd'],
    ['{{concat "a" "b" 1}}', 'ab1'],
    ['{{pluralize n "item" "items"}}', 'items'],
  ])('%s -> %s', async (template, expected) => {
    expect(await render(template)).toBe(expected);
  });
});

describe('math and number helpers', () => {
  it.each([
    ['{{multiply n 3}}', '21'],
    ['{{divide n 2}}', '3.5'],
    ['{{add n 3}}', '10'],
    ['{{subtract n 10}}', '-3'],
    ['{{modulo n 4}}', '3'],
    ['{{power n 2}}', '49'],
    ['{{abs neg}}', '5'],
    ['{{max n 10}}', '10'],
    ['{{min n 10}}', '7'],
    ['{{round f 2}}', '3.14'],
    ['{{round f}}', '3'],
    ['{{formatEuro price}}', '1,234.50 €'],
    ['{{formatDollar price}}', '$1,234.50'],
    ['{{formatPound price}}', '£1,234.50'],
    ['{{formatCurrency price "EUR" 2}}', '1,234.50 €'],
    ['{{formatInteger price}}', '1,234'],
    ['{{formatPercent 0.256 1}}', '25.6%'],
    ['{{numberToWords n}}', 'seven'],
    ['{{ordinal n}}', '7th'],
  ])('%s -> %s', async (template, expected) => {
    expect(await render(template)).toBe(expected);
  });
});

describe('comparison and logic helpers in conditionals', () => {
  it.each([
    ['{{#if (eq n 7)}}yes{{else}}no{{/if}}', 'yes'],
    ['{{#if (neq n 7)}}yes{{else}}no{{/if}}', 'no'],
    ['{{#if (gt n 3)}}gt{{/if}}', 'gt'],
    ['{{#if (gte n 7)}}gte{{/if}}', 'gte'],
    ['{{#if (lt n 3)}}lt{{else}}notlt{{/if}}', 'notlt'],
    ['{{#if (lte n 7)}}lte{{/if}}', 'lte'],
    ['{{#if (and n word)}}and{{/if}}', 'and'],
    ['{{#if (and n empty)}}and{{else}}not-and{{/if}}', 'not-and'],
    ['{{#if (or empty word)}}or{{/if}}', 'or'],
    ['{{#if (not empty)}}not{{/if}}', 'not'],
    ['{{#unless empty}}unless{{else}}other{{/unless}}', 'unless'],
    ['{{#unless n}}unless{{else}}other{{/unless}}', 'other'],
    ['{{#if missing}}x{{else}}absent{{/if}}', 'absent'],
  ])('%s -> %s', async (template, expected) => {
    expect(await render(template)).toBe(expected);
  });

  it('iterates arrays and scopes with each and with', async () => {
    expect(await render('{{#each list}}{{this}},{{/each}}')).toContain('a,');
    expect(await render('{{#with name}}{{this}}{{/with}}')).toBe('john ronald tolkien');
  });

  it('leaves unknown fields as visible placeholders', async () => {
    expect(await render('{{missing}}')).toBe('{{missing}}');
  });
});

describe('field and logic tracking markup', () => {
  const tracking = {
    enableFieldTracking: true,
    enableFieldTrackingInMarkdown: true,
    astFieldTracking: true,
    logicBranchHighlighting: true,
  };

  it('marks helper output, plain fields and missing fields differently', async () => {
    const out = await render('{{upper name}} / {{name}} / {{missing}}', tracking);

    expect(out).toMatch(
      /<span class="legal-field highlight" data-field="name">JOHN RONALD TOLKIEN<\/span>/
    );
    expect(out).toMatch(
      /<span class="legal-field imported-value" data-field="name">john ronald tolkien<\/span>/
    );
    expect(out).toMatch(
      /<span class="legal-field missing-value" data-field="missing">\{\{missing\}\}<\/span>/
    );
  });

  it('records which conditional branch was taken', async () => {
    const taken = await render('{{#if (eq n 7)}}yes{{else}}no{{/if}}', tracking);
    expect(taken).toContain('data-logic-helper="if"');
    expect(taken).toContain('data-logic-result="true"');
    expect(taken).toContain('>yes<');
    expect(taken).not.toContain('>no<');

    const unless = await render('{{#unless empty}}U{{else}}V{{/unless}}', tracking);
    expect(unless).toContain('data-logic-helper="unless"');
  });

  it('wraps each Markdown line of a winning branch so structure survives', async () => {
    const out = await render('{{#if n}}\n- item\n- more\n{{else}}\n> quote\n{{/if}}', tracking);

    const lines = out.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^- <span[^>]*data-logic-helper="if"[^>]*>item<\/span>$/);
    expect(lines[1]).toMatch(/^- <span[^>]*data-logic-helper="if"[^>]*>more<\/span>$/);
    expect(out).not.toContain('quote');
  });

  it('tracks loop items and arguments of nested helpers', async () => {
    const loop = await render('{{#each list}}{{this}}{{/each}}', tracking);
    expect(loop).toContain('>a</span>');
    expect(loop).toContain('>b</span>');

    const nested = await render('{{formatCurrency n "EUR" 2}} {{add n 1}}', tracking);
    expect(nested).toContain('>7.00 €</span>');
    expect(nested).toContain('>8</span>');
  });
});

describe('tracking never changes the visible text', () => {
  const tracking = {
    enableFieldTracking: true,
    enableFieldTrackingInMarkdown: true,
    astFieldTracking: true,
    logicBranchHighlighting: true,
  };
  const stripSpans = (html: string) => html.replace(/<\/?span[^>]*>/g, '');

  const templates = [
    '{{upper (lower name)}}',
    '{{#if (eq (add n 1) 8)}}eight{{/if}}',
    '{{round f 1}}',
    '{{join list "-"}}',
    '{{padStart n 3 "0"}}',
    '{{initials name}}',
    '{{capitalize name}}',
    '{{default empty "x"}}',
    '{{numberToWords n}}',
    '{{ordinal n}}',
    '{{formatPercent 0.5}}',
    '{{formatInteger n}}',
    '{{contains word "hello"}}',
    '{{replaceAll word "o" "0"}}',
    '{{length list}}',
    '{{abs neg}}',
    '{{power n 2}}',
    '{{modulo n 2}}',
    '{{subtract n 1}}',
    '{{concat name "!"}}',
    '{{kebabCase name}}',
    '{{formatEuro price}}',
    '{{formatCurrency price}}',
    '{{formatDollar price}}',
    '{{formatPound price}}',
    '{{#each list}}{{upper this}}{{/each}}',
    '{{#with name}}{{upper this}}{{/with}}',
    '{{#if (and (gt n 1) (lt n 10))}}range{{/if}}',
    '{{#if (or (eq n 1) (eq n 7))}}either{{/if}}',
    '{{#unless (eq n 7)}}no{{else}}yes{{/unless}}',
  ];

  it.each(templates)('%s', async template => {
    const plain = await render(template);
    const tracked = await render(template, tracking);

    expect(stripSpans(tracked)).toBe(plain);
    expect(tracked).toContain('<span');
  });

  it('names the source field of a helper call, or the helper when it has none', async () => {
    const fromField = await render('{{round f 1}}', tracking);
    const noField = await render('{{formatPercent 0.5}}', tracking);

    expect(fromField).toContain('data-field="f"');
    expect(noField).toContain('data-field="formatPercent"');
  });

  it('does not wrap helper output that is empty', async () => {
    expect(await render('{{upper missing}}', tracking)).toBe('');
  });
});
