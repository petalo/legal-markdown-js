# String Helpers

Helpers that change how a text is written: case, length, padding, search and plurals. Every
example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`).

A text operand can be a quoted text, a field or the result of another helper. Text helpers never
add Markdown to what they print: the result is plain text, as any other value
([Variables](../features/mixins-variables.md#values-are-text)).

| Helper                               | What it does                                                   |
| ------------------------------------ | -------------------------------------------------------------- |
| `capitalize text`                    | First letter in uppercase, the rest in lowercase               |
| `capitalizeWords text`               | First letter of every word in uppercase                        |
| `titleCase text`                     | Title case: small words (`of`, `the`, `and`...) stay lowercase |
| `upper text`, `uppercase text`       | All uppercase                                                  |
| `lower text`, `lowercase text`       | All lowercase                                                  |
| `clean text`, `trim text`            | Trims the ends and collapses runs of spaces to one             |
| `truncate text length suffix`        | Cuts to `length` characters, suffix included (default `...`)   |
| `kebabCase text`                     | `service-level-agreement`                                      |
| `snakeCase text`                     | `service_level_agreement`                                      |
| `camelCase text`                     | `serviceLevelAgreement`                                        |
| `pascalCase text`                    | `ServiceLevelAgreement`                                        |
| `padStart text length char`          | Pads on the left up to `length` (default char: space)          |
| `padEnd text length char`            | Pads on the right                                              |
| `contains text part caseSensitive`   | `true` or `false`; not case sensitive unless you pass `true`   |
| `replaceAll text search replacement` | Replaces every occurrence of `search`                          |
| `initials name`                      | `Maria del Carmen Lopez` prints `MDCL`                         |
| `pluralize count word plural`        | `word` for 1, `plural` otherwise (default: `word` plus `s`)    |

```markdown
{{capitalize "hello WORLD"}}
{{capitalizeWords "hello big world"}}
{{titleCase "the law of the land"}}
{{titleCase "SERVICE agreement"}}
{{upper "net 30"}}
{{lower "NET 30"}}
{{clean "  service   level  "}}
{{truncate "The quick brown fox" 10}}
{{truncate "The quick brown fox" 10 "~"}}
{{truncate "short" 10}}
```

```text
Hello world
Hello Big World
The Law of the Land
Service Agreement
NET 30
net 30
service level
The qui...
The quick\~
short
```

(The `\~` is how the Markdown output writes a literal `~`; in HTML it is `~`.)

```markdown
{{kebabCase "Service Level Agreement"}}
{{snakeCase "Service Level Agreement"}}
{{camelCase "Service Level Agreement"}}
{{pascalCase "service level agreement"}}
{{padStart "7" 3 "0"}}
{{padEnd "7" 3 "-"}}
{{initials "Maria del Carmen Lopez"}}
```

```text
service-level-agreement
service_level_agreement
serviceLevelAgreement
ServiceLevelAgreement
007
7--
MDCL
```

## `contains` and `replaceAll`

```markdown
---
clause: "the law of the land"
---

{{contains clause "LAW"}}
{{contains clause "LAW" true}}
{{replaceAll clause "the" "a"}}
```

```text
true
false
a law of a land
```

`contains` is for conditions, where it needs parentheses: `{{#if (contains email "@acme.com")}}`.

## `pluralize`

`{{pluralize count "word"}}` adds an `s` unless the count is 1. Give the plural as a third argument
when it is not regular. The count can be a field.

```markdown
---
days: 30
---

{{days}} {{pluralize days "day"}}
{{pluralize 1 "day"}}
{{pluralize 2 "party" "parties"}}
```

```text
30 days
day
parties
```

The spec of Legal Markdown writes the word first, `{{pluralize "day" 2}}`. That order is read too, when
the first argument is not a number and the second is, and it gives the same text. The
[helpers reference](../../examples/playground/02-helpers-reference.md) of the playground uses it.

```markdown
{{pluralize "day" 2}} {{pluralize 2 "day"}}
```

```text
days days
```

## See also

- [Utility helpers](utility-helpers.md): `concat`, `join`, `length`, `default`
- [Built-in helpers](handlebars-builtins.md)
