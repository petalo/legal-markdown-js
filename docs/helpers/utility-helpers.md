# Utility Helpers

`concat`, `join`, `length` and `default`. Every example on this page is run by the docs test
(`tests/unit/docs/docs-outputs.test.ts`).

## `concat`

Joins any number of values into one text. Numbers become text: `concat` never adds. For
arithmetic use [`add`](math-helpers.md).

```markdown
---
price: 100
year: 2025
---

{{concat "$" price}}
{{concat "REF-" year "-" 42}}
{{concat 10 5}}
{{add 10 5}}
{{upper (concat "ref-" year)}}
```

```text
$100
REF-2025-42
105
15
REF-2025
```

An empty or missing value inside `concat` adds nothing to the text.

## `join`

Joins the items of a list with a separator (`, ` by default).

```markdown
---
parties:
  - Acme
  - Beta
  - Gamma
---

{{join parties}}
{{join parties " and "}}
```

```text
Acme, Beta, Gamma
Acme and Beta and Gamma
```

## `length`

The number of items of a list or of characters of a text. Anything else has length 0.

```markdown
---
parties:
  - Acme
  - Beta
---

{{length parties}} parties
{{length "abc"}}
```

```text
2 parties
3
```

## `default`

`{{default value fallback}}` prints `value`, or `fallback` when the value is missing, empty text,
`0` or `false`. Use it to give an optional field a printed value; the field itself stays unresolved
in the report when it is missing and you print it directly.

```markdown
---
empty: ""
zero: 0
name: Acme
---

{{default name "n/a"}}
{{default empty "n/a"}}
{{default missing "n/a"}}
{{default zero "none"}}
```

```text
Acme
n/a
n/a
none
```

## See also

- [String helpers](string-helpers.md)
- [Built-in helpers](handlebars-builtins.md)
