# Migrating Templates to the Handlebars Syntax

A template written for 3.x with function calls, operators, ternaries or `||` fallbacks does not run
in 4.x and 5.0: the first such expression stops the run with exit code 6 and a message that names
the line.

```text
[error] TEMPLATE_ERROR: contract.md:12: {{formatCurrency(license_fee, currency)}}: Legacy template syntax detected. Please migrate to Handlebars syntax.
```

This page translates each old form. The other incompatible changes of 5.0 are in
[Migrating from 4.x to 5.0](migration-5.0.md). Helpers are described in the [helpers section](helpers/README.md).
Every example with an output on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`).

## Translation table

| Old form                             | Now                                                  |
| ------------------------------------ | ---------------------------------------------------- |
| `{{formatDate(start, "legal")}}`     | `{{formatDate start "legal"}}`                       |
| `{{formatCurrency(fee, currency)}}`  | `{{formatCurrency fee currency}}`                    |
| `{{price * quantity}}`               | `{{multiply price quantity}}`                        |
| `{{subtotal + tax}}`                 | `{{add subtotal tax}}`                               |
| `{{"$" + price}}`                    | `{{concat "$" price}}`                               |
| `{{(price * quantity) * (1 + tax)}}` | `{{multiply (multiply price quantity) (add 1 tax)}}` |
| `{{vip ? "Premium" : "Standard"}}`   | `{{#if vip}}Premium{{else}}Standard{{/if}}`          |
| `{{name \|\| "n/a"}}`                | `{{default name "n/a"}}`                             |
| `{{items[0].name}}`                  | `{{items.0.name}}`                                   |
| `{{@parent.@index}}`                 | `{{../field}}` for a field of the enclosing level    |
| `{{#if price > 100}}`                | still valid; `{{#if (gt price 100)}}` is the same    |
| `@include file.md`                   | removed: use `@import file.md`                       |

An expression that is not a call of a helper, a field or a block is an error: there is no fallback
that prints it as text.

## Patterns

**Date arithmetic.** Helpers nest in parentheses:

```markdown
---
start: 2025-01-15
term: 24
---

Ends on {{formatDate (addMonths start term) "legal"}}.
```

```text
Ends on January 15, 2027.
```

**Calculated amounts.**

```markdown
---
price: 100
quantity: 5
tax: 0.08
---

Total: {{formatCurrency (multiply (multiply price quantity) (add 1 tax)) "USD"}}
```

```text
Total: $540.00
```

**A choice and a fallback.**

```markdown
---
vip: true
nickname: ""
---

Status: {{#if vip}}Premium Member{{else}}Standard Member{{/if}}. Nickname: {{default nickname "none"}}.
```

```text
Status: Premium Member. Nickname: none.
```

**A loop with the enclosing level.**

```markdown
---
company: ACME Corp
departments:
  - name: Engineering
    members: [Alice, Bob]
---

{{#each departments}}
{{#each members}}
- {{this}}, {{../name}}, {{../../company}}
{{/each}}
{{/each}}
```

```text
- Alice, Engineering, ACME Corp
- Bob, Engineering, ACME Corp
```

## Steps

1. Run `legal-md contract.md --stdout`. The error names the first line that is not valid; fix it and
   run again. Code spans and fenced code are never read as templates, so an example written there
   stays as it is.
2. Replace every form of the table above.
3. Check the report at the end of the run: a field that is missing is listed as unresolved, and
   `--strict` turns the list into exit code 7.
4. Check the values: `{{field}}` prints literal text now, and `{{{field}}}` is for a value with inline
   Markdown ([Variables](features/mixins-variables.md#values-are-text)).

## See also

- [Helpers](helpers/README.md)
- [Variables](features/mixins-variables.md)
- [Conditionals](features/conditionals.md)
