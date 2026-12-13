/**
 * @fileoverview T68: the field report knows a field by its path in the data of the
 * document, wherever it is read, and a field that only decides something is not
 * `declared`. The unresolved fields do not depend on it.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { processLegalMarkdown } from '../../src/index.js';

const DATA = `---
name: john doe
client: { name: Acme, country: US, contact: { email: a@b.c } }
items:
  - { name: One, value: 1, tags: [x, y] }
  - { name: Two, value: 2, tags: [] }
list: [p, q]
prices: { gold: 10, silver: 5 }
tier: gold
flag: true
none: null
spare: never
---
`;

async function report(body: string, options = {}) {
  const result = await processLegalMarkdown(DATA + body, { enableFieldTracking: true, ...options });
  const plain = await processLegalMarkdown(DATA + body, options);
  expect(result.unresolvedFields).toEqual(plain.unresolvedFields);
  const fields = result.fieldReport!.fields;
  return {
    result,
    total: result.fieldReport!.totalFields,
    printed: Object.fromEntries(
      [...fields.values()]
        .filter(({ status }) => status === 'filled' || status === 'empty')
        .map(({ name, value }) => [name, value])
    ),
    status: (name: string) => fields.get(name)?.status,
    field: (name: string) => fields.get(name),
  };
}

describe('the path of a field', () => {
  it.each<[string, string, Record<string, unknown>]>([
    [
      'inside #with',
      '{{#with client}}{{name}} {{country}}{{/with}}',
      { 'client.name': 'Acme', 'client.country': 'US' },
    ],
    [
      'nested #with',
      '{{#with client}}{{#with contact}}{{email}}{{/with}}{{/with}}',
      { 'client.contact.email': 'a@b.c' },
    ],
    [
      'this.x and ./x',
      '{{#with client}}{{this.name}} {{./country}}{{/with}}',
      { 'client.name': 'Acme', 'client.country': 'US' },
    ],
    ['this.x at the top', '{{this.name}} {{./tier}}', { name: 'john doe', tier: 'gold' }],
    ['../ from #with', '{{#with client}}{{../name}}{{/with}}', { name: 'john doe' }],
    [
      '../ from a condition in #with',
      '{{#with client}}{{#if name}}{{../name}}{{/if}}{{/with}}',
      { name: 'john doe' },
    ],
    ['@root', '{{#each items}}{{@root.client.name}}{{/each}}', { 'client.name': 'Acme' }],
    [
      'inside #each',
      '{{#each items}}{{name}}-{{/each}}',
      { 'items.0.name': 'One', 'items.1.name': 'Two' },
    ],
    ['an item', '{{#each list}}{{this}}{{.}}{{/each}}', { 'list.0': 'p', 'list.1': 'q' }],
    [
      'nested loops',
      '{{#each items}}{{#each tags}}{{this}}{{../name}}{{../../tier}}{{/each}}{{/each}}',
      { 'items.0.tags.0': 'x', 'items.0.tags.1': 'y', 'items.0.name': 'One', tier: 'gold' },
    ],
    [
      'a loop over an object',
      '{{#each prices}}{{@key}}: {{this}} {{/each}}',
      { 'prices.gold': 10, 'prices.silver': 5 },
    ],
    [
      'block parameters',
      '{{#each items as |item i|}}{{i}} {{item.name}}{{/each}}',
      { 'items.0.name': 'One', 'items.1.name': 'Two' },
    ],
    [
      'a block parameter of an outer block',
      '{{#each items as |item|}}{{#each item.tags}}{{item.name}}{{/each}}{{/each}}',
      { 'items.0.name': 'One' },
    ],
    [
      'a block parameter and a path of this',
      '{{#with client as |name|}}{{this.name}} {{name.country}}{{/with}}',
      { 'client.name': 'Acme', 'client.country': 'US' },
    ],
    [
      'the block of a list',
      '{{#items}}{{name}}{{/items}}',
      { 'items.0.name': 'One', 'items.1.name': 'Two' },
    ],
    ['the block of an object', '{{#client}}{{name}}{{/client}}', { 'client.name': 'Acme' }],
    ['the block of a yes or no', '{{#flag}}{{tier}}{{/flag}}', { tier: 'gold' }],
    [
      'a block of an object in a loop',
      '{{#each items}}{{#client}}{{name}}{{/client}}{{#../client}}{{name}}{{/../client}}{{/each}}',
      { 'client.name': 'Acme' },
    ],
    [
      'a helper in #with',
      '{{#with client}}{{upper name}} {{upper ../name}} {{upper @root.tier}}{{/with}}',
      { 'client.name': 'Acme', name: 'john doe', tier: 'gold' },
    ],
    [
      'a helper of an item',
      '{{#each list}}{{upper this}}{{/each}}',
      { 'list.0': 'p', 'list.1': 'q' },
    ],
    [
      'a helper of a block parameter',
      '{{#each items as |it|}}{{upper it.name}}{{/each}}',
      { 'items.0.name': 'One', 'items.1.name': 'Two' },
    ],
    ['lookup', '{{lookup prices tier}}', { 'prices.gold': 10, tier: 'gold' }],
    [
      'lookup by position',
      '{{#each items}}{{lookup ../list @index}}{{/each}}',
      { 'list.0': 'p', 'list.1': 'q' },
    ],
    [
      'lookup by a key parameter',
      '{{#each prices as |v k|}}{{lookup ../prices k}}{{/each}}',
      { 'prices.gold': 10, 'prices.silver': 5 },
    ],
    ['lookup in a helper', '{{multiply (lookup prices "silver") 2}}', { 'prices.silver': 5 }],
    ['#with a lookup', '{{#with (lookup items 1)}}{{name}}{{/with}}', { 'items.1.name': 'Two' }],
    ['an index', '{{items.1.name}}', { 'items.1.name': 'Two' }],
    ['nothing of the data', '{{#each list}}{{@index}}{{@first}}{{/each}}', {}],
  ])('%s', async (_name, body, expected) => {
    expect((await report(body)).printed).toEqual(expected);
  });

  it('a field of a block does not take the place of one of the document', async () => {
    const { field } = await report(
      '{{name}} {{#with client}}{{name}}{{/with}} {{#each items}}{{name}}{{/each}}'
    );
    expect(field('name')).toMatchObject({ value: 'john doe', originalValue: '{{name}}' });
    expect(field('client.name')).toMatchObject({ value: 'Acme', originalValue: '{{name}}' });
  });

  it('what a helper gives to a block is no field of the document', async () => {
    const { printed, field } = await report('{{#with (default missing client)}}{{name}}{{/with}}');
    expect(printed).toEqual({});
    expect(field('name')?.value).toBe('john doe');
  });

  it('@index is the one of its own loop', async () => {
    const { result } = await report(
      '{{#each items}}{{#each tags}}{{@../index}}{{@index}} {{/each}}{{/each}}',
      { enableFieldTrackingInMarkdown: false }
    );
    expect(result.content.trim()).toBe('00 01');
  });

  it('a missing field is empty at its path, and is named as it is written', async () => {
    const { printed, result } = await report(
      '{{#each items}}{{gone}}{{/each}}{{#with client}}{{gone}}{{/with}}'
    );
    expect(printed).toEqual({
      'items.0.gone': undefined,
      'items.1.gone': undefined,
      'client.gone': undefined,
    });
    expect(result.unresolvedFields).toEqual(['gone']);
  });

  it('the spans keep the name as it is written', async () => {
    const { result } = await report(
      '{{#with client}}{{name}}{{/with}} {{#each list}}{{this}}{{/each}}'
    );
    expect(result.content).toContain('data-field="name">Acme');
    expect(result.content).toContain('data-field=".">p');
  });
});

describe('a field that is not printed', () => {
  it.each<[string, string, string[]]>([
    ['#if', '{{#if flag}}x{{/if}}', ['flag']],
    ['#if that does not hold', '{{#if none}}x{{/if}}', ['none']],
    ['#unless', '{{#unless flag}}x{{/unless}}', ['flag']],
    ['else if', '{{#if none}}x{{else if flag}}y{{/if}}', ['none', 'flag']],
    ['a branch that does not run', '{{#if none}}{{#if flag}}x{{/if}}{{/if}}', ['none', 'flag']],
    [
      'a comparison',
      '{{#if prices.gold > prices.silver && tier == "gold"}}x{{/if}}',
      ['prices.gold', 'prices.silver', 'tier'],
    ],
    ['a helper in a condition', '{{#if (eq tier "gold")}}x{{/if}}', ['tier']],
    ['a clause', '[text]{flag && tier == "gold"}', ['flag', 'tier']],
    ['a clause of the specification', '[{{flag}}text]', ['flag']],
    ['#each', '{{#each list}}x{{/each}}', ['list']],
    ['the block of a field', '{{#flag}}x{{/flag}}', ['flag']],
    [
      'in #with',
      '{{#with client}}{{#if country}}x{{/if}}{{#if ../flag}}y{{/if}}{{/with}}',
      ['client.country', 'flag'],
    ],
    ['in a loop', '{{#each list}}{{#if @root.flag}}x{{/if}}{{/each}}', ['list', 'flag']],
    [
      'in a loop over an object',
      '{{#each prices}}{{#if this}}x{{/if}}{{/each}}',
      ['prices.gold', 'prices.silver'],
    ],
    ['in the block of a yes or no', '{{#flag}}{{#if tier}}x{{/if}}{{/flag}}', ['flag', 'tier']],
    ['in a loop that has printed an item', '{{#each items}}{{name}}{{/each}}', ['items']],
    ['a lookup', '{{#if (lookup prices tier)}}x{{/if}}', ['prices.gold', 'tier']],
  ])('%s: logic, and not counted as printed', async (_name, body, logic) => {
    const { result, total, printed, status } = await report(body);
    const found = [...result.fieldReport!.fields.values()].filter(f => f.status === 'logic');
    expect(found.map(f => f.name).sort()).toEqual([...logic].sort());
    for (const field of found) expect(field.hasLogic).toBe(true);
    expect(total).toBe(Object.keys(printed).length);
    expect(status('spare')).toBe('declared');
  });

  it('is filled when it is also printed', async () => {
    expect((await report('{{#if tier}}{{tier}}{{/if}}')).status('tier')).toBe('filled');
  });

  it('is not there when the data does not have it', async () => {
    const { status, result } = await report('{{#if gone}}x{{/if}}[y]{gone.too}');
    expect(status('gone')).toBeUndefined();
    expect(status('gone.too')).toBeUndefined();
    expect(result.unresolvedFields).toEqual([]);
  });

  it('is declared when nothing reads it, also in code', async () => {
    const { status } = await report('`{{#if flag}}`');
    expect(status('flag')).toBe('declared');
    expect(status('client.name')).toBe('declared');
  });

  it('a clause counts with noMixins too', async () => {
    expect((await report('[x]{flag}', { noMixins: true })).status('flag')).toBe('logic');
  });
});

describe('the helpers reference of the playground', () => {
  it('has the value of each field of the document', async () => {
    const file = path.join(__dirname, '../../examples/playground/02-helpers-reference.md');
    const { fieldReport, metadata } = await processLegalMarkdown(fs.readFileSync(file, 'utf8'), {
      enableFieldTracking: true,
    });
    expect(fieldReport!.fields.get('name')).toMatchObject({ value: metadata.name });
    expect(fieldReport!.fields.get('client.name')).toMatchObject({
      status: 'filled',
      value: 'Acme Corp',
    });
    expect(fieldReport!.fields.get('active')?.status).not.toBe('declared');
    for (const local of ['value', 'country']) expect(fieldReport!.fields.has(local)).toBe(false);
  });
});
