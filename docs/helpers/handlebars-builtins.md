# Built-in Helpers

The control structures of the template (`#if`, `#unless`, `#each`, `#with`), `lookup`, and the helpers
that compare and combine values for a condition. Every example on this page is run by the docs test
(`tests/unit/docs/docs-outputs.test.ts`).

For optional paragraphs written as `[text]{condition}`, see [Optional clauses](../features/optional-clauses.md);
a condition there is the same expression as in `{{#if}}`.

## `#if`, `#else`, `#unless`

`{{#if condition}}...{{else}}...{{/if}}` prints the first part when the condition is true, the
second one when it is not. `{{#unless}}` is the opposite of `{{#if}}`.

A condition is true unless the value is missing, `false`, `0`, empty text or an empty list.

```markdown
---
vip: true
discount: 0
parties: []
---

{{#if vip}}Premium customer.{{else}}Standard customer.{{/if}}
{{#if discount}}Discount applies.{{else}}No discount.{{/if}}
{{#if parties}}Has parties.{{else}}No parties.{{/if}}
{{#unless parties}}No party is listed.{{/unless}}
{{#if missing}}x{{else}}The field is missing.{{/if}}
```

```text
Premium customer.
No discount.
No parties.
No party is listed.
The field is missing.
```

A condition can also compare with operators (`amount > 1000`, `tier == "gold" && vip`): see
[Conditionals](../features/conditionals.md).

An expression that cannot be evaluated is an error with exit code 6; it is never read as false.

## Comparison and logic helpers

They return `true` or `false`, and are written in parentheses inside a condition.

| Helper                  | True when                                      |
| ----------------------- | ---------------------------------------------- |
| `(eq a b)`, `(neq a b)` | `a` equals / does not equal `b`                |
| `(gt a b)`, `(gte a b)` | `a` is greater than / at least `b`             |
| `(lt a b)`, `(lte a b)` | `a` is less than / at most `b`                 |
| `(and a b c ...)`       | every operand is true (any number of operands) |
| `(or a b c ...)`        | at least one operand is true                   |
| `(not a)`               | `a` is false                                   |

```markdown
---
amount: 5000
tier: gold
vip: false
region: EU
---

{{#if (and (gt amount 1000) (eq tier "gold"))}}Gold above the threshold.{{/if}}
{{#if (or vip (eq region "EU") (eq region "UK"))}}Covered region.{{/if}}
{{#if (not vip)}}Not VIP.{{/if}}
{{#if (contains region "E")}}Region has an E.{{/if}}
```

```text
Gold above the threshold.
Covered region.
Not VIP.
Region has an E.
```

In `[text]{condition}` the words `and` and `or` are not operators: write `&&` and `||`, or a helper
in parentheses.

## `#each`

Repeats its block for every item of a list, or every value of an object.

Inside the block, `this`, `@index`, `@first`, `@last`, `@key`, `../` and `@root` are available:
see [Special values](special-values.md).

A field that the item lacks is missing: it never takes the value that the document has with the
same name. `{{else}}` runs when the list is empty.

```markdown
---
company: Acme
names: [Alice, Bob, Carol]
items:
  - name: Widget
    price: 10
  - name: Gadget
    price: 20
rates:
  hourly: 150
  daily: 1000
none: []
---

{{#each names}}
- {{@index}} {{this}} {{@first}} {{@last}}
{{/each}}

{{#each items}}
{{add @index 1}}. {{name}}: {{formatDollar price}} ({{../company}})
{{/each}}

{{#each rates}}
{{@key}}={{this}}
{{/each}}

{{#each none}}
x
{{else}}
Nothing listed.
{{/each}}

{{#each names}}{{this}}{{#unless @last}}, {{/unless}}{{/each}}
```

```text
- 0 Alice true false
- 1 Bob false false
- 2 Carol false true

1. Widget: $10.00 (Acme)
2. Gadget: $20.00 (Acme)

hourly=150
daily=1000

Nothing listed.

Alice, Bob, Carol
```

Loops over lists of parties and clauses are described in [Template loops](../features/template-loops.md).

## `#with`

Moves into an object: its fields are written without the prefix.

```markdown
---
client:
  name: Acme
  country: US
---

{{#with client}}{{name}} ({{country}}){{/with}}
```

```text
Acme (US)
```

## `lookup`

`{{lookup object "key"}}` reads a field whose name is in a text or another field. It works with a
text key.

```markdown
---
rates:
  hourly: 150
  daily: 1000
kind: daily
---

{{lookup rates "hourly"}} {{lookup rates kind}}
```

```text
150 1000
```

## See also

- [Special values](special-values.md): `@index`, `@first`, `@last`, `@key`, `../`, `@root`
- [Template loops](../features/template-loops.md)
- [Conditionals](../features/conditionals.md)
