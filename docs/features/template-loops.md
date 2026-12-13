# Template Loops

`{{#each list}}...{{/each}}` repeats a block for every item of a list or object in the frontmatter:
a table row per product, a header per party, a bullet per item.

Every example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`). The
variables of a loop (`this`, `@index`, `@first`, `@last`, `@key`, `../`, `@root`) are listed in
[Special values](../helpers/special-values.md).

## A list of texts

```markdown
---
items:
  - Apple
  - Banana
  - Cherry
---

{{#each items}}
- {{this}}
{{/each}}
```

```text
- Apple
- Banana
- Cherry
```

## A list of objects

Inside the block, the fields of the current item are written without a prefix. Dates, amounts and
every helper work on them as anywhere else. A date prints in the `date-format` of the document.

```markdown
---
date-format: legal
products:
  - name: Laptop
    price: 999
    since: 2025-01-15
  - name: Mouse
    price: 29
    since: 2024-06-01
---

| Product | Price | Since |
| --- | --- | --- |
{{#each products}}
| {{name}} | {{formatDollar price}} | {{since}} |
{{/each}}

{{#each products}}
- {{name}}, offered since {{formatDate since "MMMM YYYY"}}{{#if @last}}.{{else}};{{/if}}
{{/each}}
```

```text
| Product | Price   | Since            |
| ------- | ------- | ---------------- |
| Laptop  | $999.00 | January 15, 2025 |
| Mouse   | $29.00  | June 1, 2024     |

- Laptop, offered since January 2025;
- Mouse, offered since June 2024.
```

A field that the item lacks is missing, and prints as written; it does not take the value that the
document has with the same name. Use `{{../name}}` or `{{@root.name}}` to read the document's.

## Headers in a loop

Legal headers inside a loop are numbered one after another, as if you had written them.

```markdown
---
parties:
  - name: Acme
    role: Provider
  - name: Beta
    role: Client
---

l. Parties

{{#each parties}}
ll. {{name}}

{{role}} of the agreement.

{{/each}}
```

```text
# 1. Parties

##   1. Acme

Provider of the agreement.

##   2. Beta

Client of the agreement.
```

## An empty list, and `{{else}}`

```markdown
---
exhibits: []
---

{{#each exhibits}}
- {{this}}
{{else}}
No exhibits are attached.
{{/each}}
```

```text
No exhibits are attached.
```

## Conditions and nested loops

```markdown
---
services:
  - name: Hosting
    price: 500
    tags: [cloud, eu]
  - name: Support
    price: 50
    tags: [24x7]
---

{{#each services}}
**{{name}}**{{#if price > 100}} (premium){{/if}}

{{#each tags}}
- {{this}} ({{../name}})
{{/each}}

{{/each}}
```

```text
**Hosting** (premium)

- cloud (Hosting)
- eu (Hosting)

**Support**

- 24x7 (Support)
```

## An object

Over an object, `{{@key}}` is the key and `{{this}}` the value.

```markdown
---
rates:
  hourly: 150
  daily: 1000
---

{{#each rates}}
- {{@key}}: {{this}}
{{/each}}
```

```text
- hourly: 150
- daily: 1000
```

## Blank lines

The Markdown output keeps the lines as you write them. A table needs its rows on consecutive lines
and a list its items on consecutive lines, so put the `{{#each}}` and `{{/each}}` tags on their own
lines, as in the examples, and leave a blank line between paragraphs of the repeated block.

## See also

- [Special values](../helpers/special-values.md)
- [Built-in helpers](../helpers/handlebars-builtins.md): `#each`, `#with`, `lookup`
- [Conditionals](conditionals.md)
