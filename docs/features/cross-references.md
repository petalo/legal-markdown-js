# Cross-References

A cross-reference cites a numbered header by a key, so the number is always the right one: the key
`|payment|` prints the number of the header that defines it.

Every example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`).

## Define a key, cite it

A header defines its key at the very start of the title, between pipes: `l. |key| Title`. Anywhere
else, `|key|` is a citation. The title of the header does not print the key.

```markdown
---
level-1: "Article %n"
level-2: "Section %l1.%l2"
---

l. |scope| Scope

ll. |fees| Fees

l. Payment

As described in |scope|, the fees of |fees| are due monthly.

ll. Late payment

Late payments follow |fees|, as set in |scope|.
```

```text
# Article 1 Scope

##   Section 1.1 Fees

# Article 2 Payment

As described in Article 1, the fees of Section 1.1 are due monthly.

##   Section 2.1 Late payment

Late payments follow Section 1.1, as set in Article 1.
```

A citation prints the number as the header prints it, with its words and punctuation: `Article 1`,
`Section 1.2`. The number comes from the numbering of the headers ([Headers](headers-numbering.md)),
so it is the same in Markdown, HTML, PDF and DOCX and follows `--no-reset` and the formats.

- A citation can be in a paragraph, a list, a quote, a link text, another header, an optional clause
  or a loop, and it can come before the header it cites. In a table cell the pipes split the cell:
  cite from the text around the table.
- A key can hold letters, digits, `-`, `_` and `.`, and is case sensitive.
- A citation inside a code span or a fenced block is left as written.
- The text between pipes that is not a defined key (`|something else|`) is plain text.

## Choose the formats with citations in mind

A citation prints the whole number, so with the default format `%n.` a sentence ends with two
periods: `see 1..`. Formats without the final period read well in a sentence: `Article %n`,
`Section %l1.%l2`, `%n`.

## Errors and warnings

- Two headers that define the same key are an error (exit code 6) that names both lines.
- A citation of a key that no header defines stays as written and counts as an unresolved field:
  the CLI warns, and `--strict` exits with code 7.
- A `|key|` in the middle or at the end of a title is a citation, not a definition. If nothing
  defines it, it is unresolved. Put the key first. At the end of a title, the warning also gives the
  file, the line and how to write it.

```markdown
l. |a| One

l. |a| Two
```

```text
Error: the reference key "a" is already defined
```

```markdown
l. |a| One

See |a| and |nowhere|.
```

```text
# 1. One

See 1. and |nowhere|.
```

## What a citation is not

`|word|` never reads a metadata field of the same name, and the document's metadata has no
`_cross_references` list. To print a value, use [`{{field}}`](mixins-variables.md).

## Without references

`--no-references` leaves every `|key|` as written; the headers still number.

## See also

- [Headers and numbering](headers-numbering.md)
- [Variables](mixins-variables.md)
