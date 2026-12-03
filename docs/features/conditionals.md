# Conditionals

`{{#if condition}}...{{else}}...{{/if}}` prints a part of the document only when a condition holds.
It can hold a word, a whole paragraph or several sections, headers included. For a clause inside a
sentence, [`[text]{condition}`](optional-clauses.md) uses the same conditions.

Every example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`).

## A condition

A condition is a field, a comparison, or a combination of both.

| Form                     | Is true when                                                        |
| ------------------------ | ------------------------------------------------------------------- |
| `vip`                    | the field is not missing, `false`, `0`, empty text or an empty list |
| `client.active`          | the same, for a field inside an object                              |
| `amount > 1000`          | the comparison holds (`==`, `!=`, `>`, `>=`, `<`, `<=`)             |
| `tier == "gold"`         | the texts are equal; single quotes work too                         |
| `vip && amount > 1000`   | both are true                                                       |
| `vip \|\| amount > 1000` | one of them is true                                                 |
| `!vip`                   | `vip` is false                                                      |
| `(a \|\| b) && c`        | parentheses group; without them `&&` goes before `\|\|`             |
| `(gt amount 1000)`       | a [helper](../helpers/handlebars-builtins.md) in parentheses        |

```markdown
---
amount: 5000
tier: gold
vip: true
client:
  country: US
---

{{#if vip}}VIP customer.{{/if}}
{{#if amount > 1000}}Above the threshold.{{/if}}
{{#if tier == "gold" && client.country == "US"}}Gold in the US.{{/if}}
{{#if (or (eq tier "silver") (gte amount 5000))}}Silver, or 5000 and over.{{/if}}
```

```text
VIP customer.
Above the threshold.
Gold in the US.
Silver, or 5000 and over.
```

A text is not a number: `"5"` is not equal to `5`. Write numbers unquoted in the frontmatter if you
compare them.

Comparisons cannot be chained: `a > b > c` is an error (exit code 6) in `{{#if}}`, `{{else if}}`,
`{{#unless}}` and an optional clause, because it would compare `true` or `false` with a number. Write
`a > b && b > c`. The result of a comparison can be compared when it is in parentheses, as in
`(a > b) == c`.

```markdown
---
a: 3
b: 2
c: 5
---

{{#if a > b > c}}Never printed.{{/if}}
```

```text
Error: comparisons cannot be chained; write "a > b && b > c"
```

```markdown
---
a: 3
b: 2
c: 5
---

{{#if a > b && b > c}}Decreasing.{{else}}Not decreasing.{{/if}}
```

```text
Not decreasing.
```

An expression that cannot be evaluated is an error with exit code 6 and the line, never read as
false.

## `{{else}}` and `{{else if}}`

```markdown
---
tier: silver
---

{{#if tier == "gold"}}Gold terms.{{else if tier == "silver"}}Silver terms.{{else}}Standard terms.{{/if}}
```

```text
Silver terms.
```

## `{{#unless}}`

`{{#unless condition}}` prints when the condition is false.

```markdown
---
signed: false
---

{{#unless signed}}This agreement has not been signed.{{/unless}}
```

```text
This agreement has not been signed.
```

## Sections and nesting

A block can hold headers and paragraphs. Blocks nest. Leave a blank line before and after the tags
when the block holds whole paragraphs.

```markdown
---
includeWarranty: true
premium: true
---

{{#if includeWarranty}}

l. Warranty

The Provider warrants the services.

{{#if premium}}

ll. Premium support

Support is available all day.

{{/if}}

{{/if}}
```

```text
# 1. Warranty

The Provider warrants the services.

##   1. Premium support

Support is available all day.
```

The numbering of the headers counts only what is printed: a header in a block that is not printed
takes no number.

## `{{#field}}`

`{{#field}}...{{/field}}` is the same as `{{#if field}}`, for a field of the document.

```markdown
---
vip: true
---

{{#vip}}Priority handling.{{/vip}}
```

```text
Priority handling.
```

## An import inside a block

An `@import` is resolved before the conditions run. The imported file is read even in a block that
is not printed, so it must exist, and an error in it stops the run. See
[Partial imports](partial-imports.md#imports-and-conditions).

## See also

- [Built-in helpers](../helpers/handlebars-builtins.md): `eq`, `gt`, `and`, `or`, `not`...
- [Optional clauses](optional-clauses.md)
- [Template loops](template-loops.md)
