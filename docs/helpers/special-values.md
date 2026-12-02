# Special Values

Values that the template provides: the variables of a loop, the parent levels, `@root` and
`@today`. Every example on this page is run by the docs test
(`tests/unit/docs/docs-outputs.test.ts`).

## Loop variables

Inside `{{#each}}`:

| Value             | Is                                                          |
| ----------------- | ----------------------------------------------------------- |
| `{{this}}`        | the current item, for a list of texts or numbers            |
| `{{name}}`        | the field `name` of the current item, for a list of objects |
| `{{@index}}`      | the position, from 0; `{{add @index 1}}` counts from 1      |
| `{{@first}}`      | `true` for the first item                                   |
| `{{@last}}`       | `true` for the last item                                    |
| `{{@key}}`        | the key, when the loop runs over an object                  |
| `{{../field}}`    | a field of the enclosing level (the list is one level)      |
| `{{../../field}}` | two levels up, and so on                                    |
| `{{@root.field}}` | a field of the document, at any depth                       |

There is no `@total`. The size of a list is `{{length list}}`.

```markdown
---
company: Acme
services:
  - name: Hosting
    tags: [cloud, eu]
  - name: Support
    tags: [24x7]
---

{{#each services}}
{{add @index 1}} of {{length ../services}}: {{name}}{{#if @first}} (first){{/if}}{{#if @last}} (last){{/if}}

{{#each tags}}
- {{this}} ({{../name}}, {{../../company}}, {{@root.company}})
{{/each}}

{{/each}}
```

```text
1 of 2: Hosting (first)

- cloud (Hosting, Acme, Acme)
- eu (Hosting, Acme, Acme)

2 of 2: Support (last)

- 24x7 (Support, Acme, Acme)
```

A field that the current item does not have is missing. It does not take the value that the
document has with that name; `{{@root.name}}` or `{{../name}}` says which one you mean.

## `@today`

The local date of whoever runs the tool, with a format in brackets and arithmetic:
`{{@today}}`, `{{@today[legal]}}`, `{{@today+30d}}`. It is described in
[Date helpers](date-helpers.md#today), with its formats and units.

## See also

- [Built-in helpers](handlebars-builtins.md): `#each`, `#with`, `lookup`
- [Template loops](../features/template-loops.md)
