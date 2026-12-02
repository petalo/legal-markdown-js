# Helpers

A helper is a function that a template calls: `{{formatCurrency amount "USD"}}`. The name comes
first and the arguments follow, separated by spaces. A helper inside another goes in parentheses:
`{{formatDate (addYears start 2) "legal"}}`. A call written like a function, `formatCurrency(amount)`,
or with operators, `{{price * quantity}}`, is not Legal Markdown and is an error (exit code 6).

Each helper is described on one page, with its arguments and what it prints. Here you only find
where.

| Page                                       | Helpers                                                                                                                                                                                                           |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Date helpers](date-helpers.md)            | `formatDate`, `addYears`, `addMonths`, `addDays`, `formatBasicDate`, and the `@today` value                                                                                                                       |
| [Number helpers](number-helpers.md)        | `formatCurrency`, `formatDollar`, `formatEuro`, `formatPound`, `formatInteger`, `formatPercent`, `numberToWords`, `round`, `ordinal`                                                                              |
| [Math helpers](math-helpers.md)            | `add`, `subtract`, `multiply`, `divide`, `modulo`, `power`, `abs`, `max`, `min`                                                                                                                                   |
| [String helpers](string-helpers.md)        | `capitalize`, `capitalizeWords`, `titleCase`, `upper`, `lower`, `clean`, `truncate`, `kebabCase`, `snakeCase`, `camelCase`, `pascalCase`, `padStart`, `padEnd`, `contains`, `replaceAll`, `initials`, `pluralize` |
| [Utility helpers](utility-helpers.md)      | `concat`, `join`, `length`, `default`                                                                                                                                                                             |
| [Built-in helpers](handlebars-builtins.md) | `#if`, `#unless`, `#each`, `#with`, `lookup`, `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `and`, `or`, `not`                                                                                                           |
| [Special values](special-values.md)        | `@index`, `@first`, `@last`, `@key`, `this`, `../`, `@root`                                                                                                                                                       |

## What every helper does with a missing or empty value

- A **missing** operand (the field is not in the frontmatter, or is `null`) leaves the whole
  expression as written, counts it as an unresolved field and the document is generated. With
  `--strict` the run exits with code 7.
- An **empty** operand (`""`) prints nothing.
- An operand of the wrong kind (`{{add "abc" 1}}`) is an error, exit code 6, naming the helper.

## Subexpressions

```markdown
---
price: 250
quantity: 3
---

Total: {{formatCurrency (multiply price quantity) "USD"}}
Reference: {{upper (concat "po-" quantity)}}
```

```text
Total: $750.00
Reference: PO-3
```

## See also

- [Variables and values](../features/mixins-variables.md)
- [Conditionals](../features/conditionals.md)
