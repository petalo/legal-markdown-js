# Partial Imports

`@import path` puts the text of another file in its place, so a contract can be built from shared
clauses. The frontmatter of the imported file is merged into the document's.

Every example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`); the
files that the examples import are the ones shown with their name.

## Syntax

`@import` is a directive only on a line of its own, with nothing but the path:

```text
@import clauses/payment.md
@import "clauses/standard terms.md"
@import clauses/payment.md#Fees
```

- The path is relative to the file that has the `@import` line, so a clause can import another
  one next to it.
- A path with spaces goes in double quotes.
- `#Section` imports only that section: the text under the header named `Section` (without the
  header itself) up to the next header of the same or a higher level. A section name has no spaces.
- Inside a sentence, a list item, a quote, a table or a clause, `@import` is plain text, and what
  looks like a directive (`@import` and the path of a file) is a warning with its file and line. In code spans and fences it is left as written.
- There is no `@include`.

<!-- file: clauses/payment.md -->

```markdown
---
payment_days: 30
currency: EUR
---

Payment is due within {{payment_days}} days.
```

<!-- file: clauses/confidentiality.md -->

```markdown
# Scope

All information is confidential.

# Term

The duty lasts five years.
```

```markdown
---
payment_days: 15
---

l. Payment

@import clauses/payment.md

l. Confidentiality

@import clauses/confidentiality.md#Term
```

```text
# 1. Payment

Payment is due within 15 days.

# 2. Confidentiality

The duty lasts five years.
```

The imported text is part of the document: its fields are filled with the data of the document,
and its headers are numbered in sequence with the headers around them.

## Frontmatter of the imported files

The frontmatter of each imported file is merged into the document's, field by field:

- The main document wins over any import.
- Between imports, the first one in order of appearance wins, and an import's own imports count
  at the place of their `@import` line (depth first).
- The configuration keys of the document (the header formats `level-1`..., `force_commands`,
  `date-format`, `locale`...) are never taken from an import.

In the first example `payment_days` is the 15 of the document, not the 30 of `clauses/payment.md`.
In this one the document does not define it, so the 30 of the import is used, with the `currency`.

```markdown
---
title: Master Agreement
---

@import clauses/payment.md

Currency: {{currency}}. Days: {{payment_days}}.
```

```text
Payment is due within 30 days.

Currency: EUR. Days: 30.
```

`--disable-frontmatter-merge` turns the merge off: the imported text still prints, but its fields
are not defined. `--log-import-operations` warns about imported frontmatter that is dropped.

## Imports and conditions

An `@import` is resolved before any condition runs, wherever it is. So:

- A file imported in a block that is not printed is still read: it must exist, its frontmatter
  must be valid, and its frontmatter is merged.
- The text of the file is dropped with the block.

```markdown
---
include: false
---

{{#if include}}
@import clauses/missing.md
{{/if}}
```

```text
Error: @import clauses/missing.md: file not found
```

## Limits and errors

An import that cannot be done stops the run. A missing file, a path outside the allowed
directories, a cycle, a nested depth over 10 and a section that does not exist exit with code 3
and name the file and the line. `@import path` followed by more text exits with code 6.

- **Depth:** an import may import another, up to 10 levels from the document. An 11th level is an
  error.
- **Cycles:** a file that imports itself, directly or through others, is an error that names the
  chain (`a.md -> b.md -> a.md`).
- **Allowed directories:** the directory of the document and everything below it. To read a file
  from somewhere else, give its directory with `--import-root <dir>` (repeatable) or list it in
  `paths.imports` of the configuration. An absolute path has to be inside one of them. The error
  names the key to add.

```markdown
@import ../secret.md
```

```text
Error: @import ../secret.md is outside the directory of the document
```

## Options

| Option                        | Effect                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| `--no-imports`                | `@import` lines stay as written                                                         |
| `--import-root <dir>`         | Allows imports from `dir`, besides the directory of the document                        |
| `--disable-frontmatter-merge` | Does not merge the frontmatter of the imported files                                    |
| `--import-tracing`            | Writes `<!-- start import: file -->` and `<!-- end import: file -->` around each import |
| `--log-import-operations`     | Warns about imported frontmatter that is dropped                                        |

## See also

- [YAML frontmatter](yaml-frontmatter.md)
- [Conditionals](conditionals.md)
