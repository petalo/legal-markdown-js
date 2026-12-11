# Mathematical Helpers

Arithmetic for amounts, terms and totals: `add`, `subtract`, `multiply`, `divide`, `modulo`,
`power`, `abs`, `max` and `min`. Every example on this page is run by the docs test
(`tests/unit/docs/docs-outputs.test.ts`).

An expression such as `{{price * quantity}}` is not Legal Markdown. A helper takes its operands as
arguments: `{{multiply price quantity}}`.

## The helpers

| Helper             | Prints                                         |
| ------------------ | ---------------------------------------------- |
| `{{add a b}}`      | `a + b`                                        |
| `{{subtract a b}}` | `a - b`                                        |
| `{{multiply a b}}` | `a * b`                                        |
| `{{divide a b}}`   | `a / b`                                        |
| `{{modulo a b}}`   | the remainder of `a / b`, with the sign of `a` |
| `{{power a b}}`    | `a` to the power `b`                           |
| `{{abs a}}`        | the absolute value of `a`                      |
| `{{max a b}}`      | the larger of `a` and `b`                      |
| `{{min a b}}`      | the smaller of `a` and `b`                     |

```markdown
---
a: 10
b: 4
---

{{add a b}}
{{subtract a b}}
{{multiply a b}}
{{divide a b}}
{{modulo a b}}
{{power 2 10}}
{{abs -5}}
{{max a b}}
{{min a b}}
```

```text
14
6
40
2.5
2
1024
5
10
4
```

## Operands

An operand is a number, a field that holds one, the result of another helper, or a number written
as text. Text follows the rules of [Numbers written as text](number-helpers.md#numbers-written-as-text):
`"10"` is 10, and `"1.500"` is an error until you declare `inputFormat="en"` or `inputFormat="eu"`
on the helper.

```markdown
---
price: "1.234,50"
---

{{multiply price 2 inputFormat="eu"}}
{{add "5" "10"}}
```

```text
2469
15
```

- An operand that is not a number is an error (exit code 6), and so is a result that is not a
  number, such as dividing by zero.
- An empty operand (`""`) prints nothing, as an empty field does.
- A missing operand leaves the whole expression as written and counts as an unresolved field. The
  document is still generated, and `--strict` turns it into exit code 7.

```markdown
---
a: 10
empty: ""
---

[{{multiply a empty}}]
{{multiply a missing}}
```

```text
\[]
{{multiply a missing}}
```

## What a result looks like

A result prints as JavaScript prints a number, with no thousands separators and no rounding. A
result such as `0.1 * 0.2` carries the usual binary artefact. Round a result before you print it,
and format an amount with a [number helper](number-helpers.md):

```markdown
{{multiply 0.1 0.2}}
{{round (multiply 0.1 0.2) 2}}
{{divide 10 3}}
{{formatCurrency (multiply 10 4) "USD"}}
{{formatCurrency (divide 85 2) "USD" 1}}
```

```text
0.020000000000000004
0.02
3.3333333333333335
$40.00
$42.5
```

## Totals in a document

```markdown
---
hours: 8
rate: 150
tax: 0.21
---

Fee: {{formatCurrency (multiply hours rate) "USD"}}
Tax: {{formatCurrency (multiply (multiply hours rate) tax) "USD"}}
Total: {{formatCurrency (multiply (multiply hours rate) (add 1 tax)) "USD"}}
```

```text
Fee: $1,200.00
Tax: $252.00
Total: $1,452.00
```

## See also

- [Number helpers](number-helpers.md): `formatCurrency`, `round`, `formatPercent`...
- [Built-in helpers](handlebars-builtins.md): `gt`, `lt`, `eq`... to compare amounts in a condition
