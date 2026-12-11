# Features

The syntax of a Legal Markdown document, one page per feature. The [helpers](../helpers/README.md)
that templates call have their own section.

## Writing a document

- [YAML frontmatter](yaml-frontmatter.md): the data of the document and the keys that configure it
- [Variables](mixins-variables.md): `{{field}}`, `{{{field}}}`, and what a missing or empty value does
- [Headers and numbering](headers-numbering.md): `l.` to `lllllllll.`, the numbering formats
- [Cross-references](cross-references.md): `l. |key| Title` and `|key|`
- [Optional clauses](optional-clauses.md): `[text]{condition}`
- [Conditionals](conditionals.md): `{{#if}}`, `{{else}}`, `{{#unless}}` and the conditions
- [Template loops](template-loops.md): `{{#each}}`
- [Partial imports](partial-imports.md): `@import` and the merge of frontmatter
- [Date processing](date-processing.md): where the date syntax is described
- [Signature lines](signature-lines.md): runs of underscores

## Running it

- [Force commands](force-commands.md): options that a document asks for
- [Smart archiving](smart-archiving.md): `--archive-source`

## Navigation

- [Back to the documentation](../README.md)
- [Helpers](../helpers/README.md)
- [Output formats](../output/README.md)
