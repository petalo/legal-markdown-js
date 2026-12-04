# Variables

`{{field}}` prints a value from the frontmatter. This page is about the values: how they print, and
what happens when one is missing or empty. Helpers, conditions and loops have their own pages.

Every example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`).

## A first document

```markdown
---
title: Software License Agreement
client_name: Acme Corp
license_fee: 5000
currency: USD
payment_terms: 30
---

# {{title}}

This agreement is with {{client_name}}. The license fee is
{{formatCurrency license_fee currency}}.

Payment is due within {{payment_terms}} days.
```

```text
# Software License Agreement

This agreement is with Acme Corp. The license fee is
$5,000.00.

Payment is due within 30 days.
```

## Fields

```markdown
---
title: Software License Agreement
client:
  name: Acme Corp
  address:
    city: Madrid
fee: 5000
paid: false
tags: [cloud, eu]
parties:
  - name: Ann
  - name: Bo
---

{{title}} for {{client.name}}, {{client.address.city}}.
Fee: {{fee}}. Paid: {{paid}}. Tags: {{tags}}. First tag: {{tags.0}}. Second party: {{parties.1.name}}.
```

```text
Software License Agreement for Acme Corp, Madrid.
Fee: 5000. Paid: false. Tags: cloud,eu. First tag: cloud. Second party: Bo.
```

A path is written with dots, and a list position is a number in the path. The names are case
sensitive. A list printed as a whole separates its items with a comma; `join` chooses the
separator ([Utility helpers](../helpers/utility-helpers.md)).

## Helpers

A helper formats a value: its name first, then its arguments, as in `{{formatCurrency fee "USD"}}`.
They are listed in the [helpers section](../helpers/README.md).

```markdown
---
fee: 5000
---

Fee: {{formatCurrency fee "USD"}}
```

```text
Fee: $5,000.00
```

## Values are text

`{{field}}` prints the value as literal text. A value never becomes Markdown, a header, an
`@import`, a reference or another template, even when it holds `**`, `#`, `|key|` or `{{`. In the
Markdown output the characters that Markdown could read are escaped, so the text stays literal when
it is rendered; HTML, PDF and DOCX print it as it is.

```markdown
---
note: "**not bold** # not a heading |not-a-reference| {{not-a-field}}"
---

{{note}}
```

```text
\*\*not bold\*\* # not a heading |not-a-reference| {{not-a-field}}
```

### `{{{field}}}`: a value with inline Markdown

Three braces declare that the value holds inline Markdown: bold, italics, code and links. It
never creates headers, references, imports or templates.

```markdown
---
party: "**Acme Corp**, see [the site](https://example.com)"
---

Plain: {{party}}

With Markdown: {{{party}}}
```

```text
Plain: \*\*Acme Corp\*\*, see \[the site]\(https\://example.com)

With Markdown: **Acme Corp**, see [the site](https://example.com)
```

The same holds in helpers, subexpressions and loops: `{{upper name}}` prints text and
`{{{upper name}}}` prints inline Markdown.

## Missing, `null` and empty

| The field is...    | `{{field}}` prints      | Counts as  |
| ------------------ | ----------------------- | ---------- |
| missing, or `null` | `{{field}}`, as written | unresolved |
| `""` (empty text)  | nothing                 | filled     |
| `0`, `false`       | `0`, `false`            | filled     |

The rule is the same at the root of the document, inside helpers and inside loops. Inside
`{{#each}}` an item that lacks a field never takes the value that the document has with that name
([Template loops](template-loops.md)).

```markdown
---
filled: Acme
empty: ""
nothing: null
zero: 0
---

({{filled}}) ({{empty}}) ({{nothing}}) ({{absent}}) ({{zero}})
```

```text
(Acme) () ({{nothing}}) ({{absent}}) (0)
```

Unresolved fields do not stop the run. The CLI lists them on stderr at the end and exits with
code 0; with `--strict` it still writes the document and exits with code 7. The list also includes
a `|key|` that no header defines.

```bash
legal-md contract.md --strict
```

```text
Acme {{missing}} |ref|

[error] UNRESOLVED_FIELDS: 2 unresolved fields: missing, |ref|
```

### A value that looks like `[TEXT]`

A value such as `"[To be defined]"` is a normal value and prints as written. With
`--bracketed-as-pending` it counts as unresolved, and prints as `{{field}}`, in the root, in helpers
and in loops, so that `--strict` can find it.

## Literal braces

A backslash before the braces prints them: `\{{name}}` prints `{{name}}`. Code spans and fenced
code are never processed.

```markdown
---
name: Acme
---

Write \{{name}} to print the field, as in `{{name}}`.

{{name}}
```

```text
Write {{name}} to print the field, as in `{{name}}`.

Acme
```

## An expression that is not valid

An operator, a ternary, a `||` fallback or a call written like a function (`formatCurrency(amount)`)
in `{{ }}` is not Legal Markdown. The run stops with exit code 6 and a message that names the line:

```markdown
---
price: 5
quantity: 3
---

{{price * quantity}}
```

```text
Error: Legacy template syntax detected
```

Write `{{formatCurrency amount "USD"}}`, `{{multiply price quantity}}`, `{{concat "$" price}}`,
`{{default value "n/a"}}`, and use [`{{#if}}`](conditionals.md) for a choice.

The same text inside a code span or a fence is left as it is.

## `--no-mixins`

`--no-mixins` leaves every `{{field}}` as written, as the original Legal Markdown does. Headers,
clauses, references and imports still run.

<!-- options: {"noMixins": true} -->

```markdown
---
name: Acme
---

Dear {{name}}: {{#if name}}hello{{/if}}.
```

```text
Dear {{name}}: {{#if name}}hello{{/if}}.
```

## See also

- [Helpers](../helpers/README.md): `formatCurrency`, `formatDate`, `upper`...
- [Conditionals](conditionals.md) and [Optional clauses](optional-clauses.md)
- [Template loops](template-loops.md)
- [YAML frontmatter](yaml-frontmatter.md)
