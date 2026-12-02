# Golden coverage

Every fixture, by directory. `spec/` expectations are hand-written;
`snapshots/markdown/` records today's output (see `README.md`). A name in both
columns is a spec fixture with a snapshot twin.

| Fixture                                | Feature                                                                        | spec/                      | snapshots/markdown/ |
| -------------------------------------- | ------------------------------------------------------------------------------ | -------------------------- | ------------------- |
| `00-noop-passthrough`                  | No directives: passthrough                                                     | green                      | -                   |
| `01-import-single-noop`                | Single import without frontmatter                                              | green                      | -                   |
| `02-import-multiple-noop`              | Multiple imports without frontmatter                                           | green                      | -                   |
| `10-mixins-in-headers-and-text`        | Fields in Markdown headings and text                                           | green                      | -                   |
| `12-optional-clauses-no-subs`          | Optional clauses, flat keys                                                    | green                      | -                   |
| `13-optional-clauses-subs`             | Nested optional clauses                                                        | green                      | -                   |
| `14-opt-clauses-with-mixins`           | Optional clauses with fields                                                   | green                      | -                   |
| `20-headers-basic`                     | Legal headers: basic numbering and reset                                       | green                      | -                   |
| `21-headers-no-indent`                 | Legal headers: noIndent                                                        | green                      | -                   |
| `25-headers-no-reset`                  | Legal headers: noReset                                                         | green                      | -                   |
| `26-headers-one-per-line-rule`         | Legal headers: a run-on line is one header (section 2.3)                       | green                      | -                   |
| `30-headers-leader-types`              | Header formats %R, %A, %a, %r                                                  | green                      | -                   |
| `31-headers-format-aliases`            | Header formats %c, %o (aliases)                                                | green                      | -                   |
| `32-headers-format-level-refs`         | Header formats %l1-%l4, %02n, %03n, %02l1                                      | green                      | -                   |
| `33-headers-format-parent-refs`        | Header formats %s, %t, %f, %i                                                  | green                      | -                   |
| `34-headers-combined-tokens`           | Header formats: tokens written together                                        | green                      | -                   |
| `35-headers-titles-that-look-numbered` | Titles that look numbered take a number                                        | green                      | -                   |
| `36-headers-with-crossrefs`            | Cross-references defined at the start of a title, used in titles and body      | expected failure until T47 | recorded            |
| `37-headers-parent-refs-simple`        | Header format %n.%s                                                            | green                      | -                   |
| `38-headers-parent-refs-deep`          | Header formats %s, %t, %f, one header per level                                | green                      | -                   |
| `39-headers-inline-content`            | Links, emphasis and code in titles and in the next line                        | green                      | -                   |
| `40-combo-headers-and-mixins`          | Legal headers with fields                                                      | green                      | -                   |
| `42-combo-headers-clauses-and-mixins`  | Legal headers with clauses and fields                                          | green                      | -                   |
| `50-frontmatter-import-single`         | Import frontmatter merge: single                                               | green                      | -                   |
| `51-frontmatter-import-nested`         | Import frontmatter merge: nested                                               | green                      | -                   |
| `52-frontmatter-conflict-source-wins`  | Import frontmatter merge: main wins on conflict                                | green                      | -                   |
| `53-frontmatter-nested-objects`        | Import frontmatter merge: nested objects by leaf                               | green                      | -                   |
| `54-frontmatter-arrays-atomic`         | Import frontmatter merge: arrays are atomic                                    | green                      | -                   |
| `55-frontmatter-type-mismatches`       | Import frontmatter merge: type mismatches                                      | green                      | -                   |
| `56-frontmatter-force-commands`        | Import frontmatter merge: force_commands                                       | green                      | -                   |
| `57-frontmatter-passthrough`           | Nested frontmatter values                                                      | green                      | -                   |
| `60-frontmatter-dates-and-types`       | Frontmatter dates and scalar types                                             | green                      | -                   |
| `61-frontmatter-reserved-fields`       | Import frontmatter merge: reserved keys filtered                               | green                      | -                   |
| `62-signature-lines-basic`             | Signature lines                                                                | green                      | -                   |
| `63-date-processing-format`            | @today in frontmatter and date-format                                          | -                          | recorded            |
| `64-loops-each-array`                  | Loops over arrays of objects                                                   | green                      | -                   |
| `65-crossrefs-body-text`               | Cross-references in body text                                                  | expected failure until T47 | recorded            |
| `66-mixed-features-combo`              | Mixed: headers, clause, import, @today, cross-reference, signature             | expected failure until T47 | recorded            |
| `67-large-document-stress`             | Mixed: nested headers, loop, literal clause condition, @today                  | green                      | -                   |
| `70-circular-import-self`              | Circular import: self (error)                                                  | green                      | -                   |
| `71-circular-import-pair`              | Circular import: pair with section (error)                                     | green                      | -                   |
| `72-deep-import-chain`                 | Import chain beyond the depth limit (error)                                    | green                      | -                   |
| `80-headers-default-no-yaml`           | Default header formats, no frontmatter                                         | green                      | -                   |
| `81-headers-default-with-other-yaml`   | Default header formats with other frontmatter                                  | green                      | -                   |
| `82-combo-headers-default-with-mixins` | Default header formats with fields                                             | green                      | -                   |
| `83-bom-utf8-handling`                 | UTF-8 BOM before frontmatter                                                   | green                      | -                   |
| `84-malformed-yaml-error`              | Invalid YAML is fatal, with line                                               | green                      | -                   |
| `85-empty-document`                    | Empty document                                                                 | green                      | -                   |
| `86-unicode-variables`                 | Unicode field names and values                                                 | green                      | -                   |
| `87-all-nine-header-levels`            | All nine header levels                                                         | green                      | -                   |
| `90-real-nda`                          | Real-world mutual NDA                                                          | green                      | -                   |
| `91-real-employment-contract`          | Real-world employment contract: imports, cross-references, nine levels         | -                          | recorded            |
| `92-helpers-string`                    | String helpers                                                                 | green                      | -                   |
| `93-helpers-number`                    | Number helpers                                                                 | green                      | recorded            |
| `94-helpers-date`                      | Date helpers                                                                   | green                      | -                   |
| `95-helpers-math`                      | Math helpers with tracking                                                     | green                      | -                   |
| `96-helpers-comparison`                | Comparison and logic helpers                                                   | green                      | -                   |
| `97-helpers-combined`                  | Combined helpers in an NDA                                                     | green                      | -                   |
| `98-helpers-extended`                  | Extended helpers with tracking                                                 | green                      | -                   |
| `99-integration-all-features`          | Integration: import, headers, clause, cross-reference                          | expected failure until T47 | recorded            |
| `100-locale-mixed`                     | Locale overrides in helpers                                                    | green                      | -                   |
| `101-helpers-case-converters`          | Case converter helpers with tracking, code spans                               | green                      | -                   |
| `102-helpers-currency-shortcuts`       | Currency shortcut helpers                                                      | green                      | -                   |
| `103-helpers-power-trim`               | power and trim helpers with tracking                                           | -                          | recorded            |
| `104-date-chained-arithmetic`          | @today arithmetic chains                                                       | green                      | -                   |
| `105-crossref-misplaced-key`           | Cross-reference key position                                                   | expected failure until T47 | recorded            |
| `106-loop-missing-value-placeholders`  | Loops with empty values; bracketed values                                      | green                      | -                   |
| `107-helper-tracking-consistency`      | Helper tracking spans                                                          | green                      | -                   |
| `108-locale-spanish`                   | Spanish locale helpers                                                         | green                      | -                   |
| `109-import-quoted-paths`              | Import paths: unquoted, quoted, with spaces                                    | green                      | -                   |
| `110-import-subdirectory-chain`        | Imports from subdirectories, chained                                           | green                      | -                   |
| `120-markdown-constructs`              | Ordinary Markdown round trip (block and inline constructs)                     | green                      | -                   |
| `121-markdown-escapes-and-email`       | Markdown backslash escapes and email addresses in prose                        | green                      | -                   |
| `122-field-escape-and-code`            | Template escape \{{ }} and fields in code                                      | green                      | -                   |
| `123-clause-expressions`               | Clause conditions: dotted paths, comparisons, and/or; the `[{{key}}text]` form | green                      | -                   |
| `124-crlf-input`                       | CRLF input                                                                     | green                      | -                   |
| `125-values-absent-and-empty`          | Absent, null, empty and bracketed values in fields, helpers and loops          | green                      | -                   |

HTML: `html.test.ts` snapshots the `<body>` of five plain Markdown snippets
(nested lists, table, blockquotes, code blocks, paragraphs) in
`snapshots/html/`. No fixture goes through the HTML path yet; that comes with
T45.

Totals: 70 spec fixtures (64 green, 6 expected failures), 10 snapshots.
