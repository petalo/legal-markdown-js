# YAML Frontmatter

The frontmatter is the YAML block at the top of a document. It holds the data that the template
prints (`{{client.name}}`) and a few keys that configure the document.

Every example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`).

## Where it starts and ends

A document has frontmatter when its first line is exactly `---` and a later line is exactly `---`.
A byte-order mark at the start and Windows line endings are accepted.

```markdown
---
title: Service Agreement
client:
  name: Acme Corp
  contacts:
    - name: Ann
      email: ann@example.com
fee: 5000
active: true
---

{{title}}: {{client.name}}, {{client.contacts.0.email}}, {{fee}}.
```

```text
Service Agreement: Acme Corp, ann@example.com, 5000.
```

- The document has frontmatter only if the file **starts** with `---`, after an optional byte-order
  mark: nothing else, not even a blank line, comes before it. When only blank lines come before it and
  the block is, or tries to be, a YAML mapping, the run stops with exit code 5 instead of printing
  the block. The error names the file and the line, and there are two ways out: remove the blank
  lines, or, if the `---` lines were meant as horizontal rules, write them as `***`. A block further
  down, with text before it, is body.

```markdown

---
title: Service Agreement
---

{{title}}
```

```text
Error: there are blank lines before the first "---" line
```

- Any other `---` is a horizontal rule: a document that opens with one and has no closing `---`
  has no frontmatter, and the text after a `---` that follows the frontmatter is body.
- YAML that does not parse is an error: the run stops with exit code 5 and the line of the error.
  It is never ignored.
- **Padded frontmatter** is also exit code 5: both `---` lines have a blank line on their inner
  side (right after the opening one and right before the closing one) and the text between them is,
  or tries to be, a YAML mapping. A blank line on only one side is fine. The error names the line, and
  there are two ways out: remove the blank lines, or, if the two lines were meant as horizontal rules,
  write them as `***`.

```markdown
---

title: Service Agreement

---

{{title}}
```

```text
Error: there is a blank line next to both "---" lines
```

- In both cases, text between the two `---` lines that is not YAML (prose, a list, a heading) is body, and the
  lines are horizontal rules.

## Values

YAML types are kept: texts, numbers, booleans, lists, objects and `null`.

- `007` is the number 7 and `"007"` the text. Quote what must stay as written.
- A date written `2025-01-15` is a calendar date, with no time zone: it prints the same day
  wherever the document is processed (ISO, unless you set a [`date-format`](#date-format-and-locale)).
- `@today`, whole as the value of a field, quoted or not, is the date of the day the document is
  processed: `signed: @today`. In `{{ }}` it also takes formats and arithmetic
  ([`@today`](../helpers/date-helpers.md#today)).
- Missing and `null` fields are unresolved; `""` is filled and prints nothing
  ([Variables](mixins-variables.md#missing-null-and-empty)).

## Keys that configure the document

| Key                                                          | Effect                                                                                                                                                                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `level-1` ... `level-9`                                      | The format of the header numbers of each level ([Headers](headers-numbering.md))                                                                                                                              |
| `level-one` ... `level-nine`, `level_one`...                 | The same keys, spelled out                                                                                                                                                                                    |
| `date-format`, `locale`                                      | How dates print; the language of month names and ordinals, and how amounts are written ([below](#date-format-and-locale))                                                                                     |
| `meta-yaml-output`, `meta-json-output`, `meta-output-path`   | The names and the directory of the metadata files, when `--export-yaml` or `--export-json` asks for them ([CLI reference](../cli_reference.md))                                                               |
| `force_commands`                                             | Options the document asks for, honoured by the CLI ([Force commands](force-commands.md))                                                                                                                      |
| `title`, `author`, `description`, `date`, `lang`, `keywords` | What the HTML output puts in `<head>` and `<html lang>`: `author`, `description`, `date`, `keywords` as `<meta>`, `lang` as the language. The `<title>` is `--title`, then `title`, then the name of the file |

Everything else is data for the template. Only the keys of that table, and no others, change how
the document is processed. In particular:

- `no-reset` and `no-indent` are **options of the command line** (`--no-reset`, `--no-indent`).
  The same words in the frontmatter do nothing.
- A document cannot turn on the export of its metadata. Use `--export-yaml` or `--export-json`
  ([CLI reference](../cli_reference.md)).
- There is no inheritance between documents. Reuse comes from [imports](partial-imports.md).
- There is no `timezone` key: dates have no time zone.

These keys are never taken from an imported file (the document's own value is the only one),
whatever the import says: the header formats, `force_commands`, `date-format`, `locale` and `lang`.

## `date-format` and `locale`

`date-format` is the format of every date that has no format of its own, with the same names and
patterns as `formatDate`. `locale` is the language of `MMMM` and `MMM`, of the suffix of `ordinal` and of the way
`formatCurrency`, `formatDollar`, `formatEuro` and `formatPound` write an amount.
An unknown one (`xx`, `es_ES`) is a warning, and the output is in English.

```markdown
---
start: 2025-03-14
date-format: "D MMMM YYYY"
locale: es
---

Starts on {{start}}.
```

```text
Starts on 14 marzo 2025.
```

Names and patterns: [Date helpers](../helpers/date-helpers.md#formatdate).

## Header formats

```markdown
---
level-1: "Article %n."
level-2: "Section %l1.%l2"
---

l. Definitions

ll. Terms
```

```text
# Article 1. Definitions

##   Section 1.1 Terms
```

The tokens (`%n`, `%l1`, `%R`...) are listed in [Headers and numbering](headers-numbering.md). The
command `legal-md --headers contract.md` writes the source with a complete set of formats in its
frontmatter, to start from. It also writes `no-indent`, `no-reset` and `level-style` with an empty
value: they have no effect.

## Keys that start with `_`

A key that starts with `_`, at any depth, is private to the template: it prints in the document
but is left out of `--export-yaml` and `--export-json`.

## Imported frontmatter

The frontmatter of an imported file is merged into the document's. The main document wins and,
between imports, the first one. See [Partial imports](partial-imports.md#frontmatter-of-the-imported-files).

## See also

- [Variables](mixins-variables.md)
- [Headers and numbering](headers-numbering.md)
- [Force commands](force-commands.md)
