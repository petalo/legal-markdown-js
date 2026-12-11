# Troubleshooting

## Overview

Symptoms, what causes them in the pipeline, and how to look inside a run. Every message below was produced by the CLI of this version.

## Exit Codes

`legal-md` exits with a code that says the kind of failure (`src/cli/exit-codes.ts`; the table is in `07_cli_system.md`). A script can branch on it: 3 means an input problem, 4 an output problem, 5 the YAML, 6 the template, 7 unresolved fields under `--strict`.

## Common Failures

| Symptom                                                                                                 | Exit                  | Cause                                                                        | What to do                                                                                  |
| ------------------------------------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `YAML_PARSING_ERROR: Invalid YAML Front Matter in "a.md" at line 2: ...`                                | 5                     | The front matter is not valid YAML, in the document or in an import          | Fix the line it names                                                                       |
| `YAML_PARSING_ERROR: ... there are blank lines before the first "---" line`                             | 5                     | Blank lines come before the front matter                                     | Remove them, or write `***` if the lines are rules                                          |
| `IMPORT_PROCESSING_ERROR: a.md:1: @import ../b.md is outside the directory of the document`             | 3                     | The import leaves the document directory and the allowed roots               | Move the file, or add its directory to `paths.imports` or pass `--import-root`              |
| `IMPORT_PROCESSING_ERROR: ...: circular import (a.md -> b.md -> a.md)`                                  | 3                     | Two files import each other                                                  | Break the cycle                                                                             |
| `TEMPLATE_ERROR: a.md:1: ... has text besides the path`                                                 | 6                     | An `@import` line carries more text                                          | Put `@import path` alone on its line                                                        |
| `TEMPLATE_ERROR: a.md:1: cannot evaluate the condition "foo(" of an optional clause`                    | 6                     | The condition of `[text]{condition}` is not valid                            | Fix the expression; it is read as `{{#if}}` reads it                                        |
| `TEMPLATE_ERROR: a.md:5: {{#if a > b > c}}: comparisons cannot be chained`                              | 6                     | A condition compares the result of a comparison                              | Write `a > b && b > c`                                                                      |
| `TEMPLATE_ERROR: a.md:5: the bracket of "[interval [0" has no pair in front of the optional clause ...` | 6                     | A lone `[` has taken the condition of a clause                               | Write `\[` for the lone one                                                                 |
| `TEMPLATE_ERROR: a.md:5: the bracket of "]{x} B" has no pair: another "]" closes the bracket of ...`    | 6                     | A lone `]` has closed a clause before its condition                          | Write `\]` for the lone one                                                                 |
| `[WARN] a.md:5: "[{{party}}text]" is an optional clause and does not print the value of "party"`        | 0                     | `[{{party}}text]` is a clause and `party` is not a yes or a no               | Write `\[{{party}}, text]` or `{{party}}[, text]{party}`                                    |
| `TEMPLATE_ERROR: a.md:5: the reference key "a" is already defined at a.md:3`                            | 6                     | Two headers define the same `\|key\|`                                        | Rename one                                                                                  |
| `OUTPUT_COLLISION: Refusing to write ...: it is the input file`                                         | 4                     | The output is the input, spelled any way                                     | Choose another output name                                                                  |
| `FILE_NOT_FOUND: File not found: ...`                                                                   | 3                     | The input does not exist; a relative input is looked up in `paths.input`     | Pass the right path                                                                         |
| `USAGE_ERROR: Invalid --pdf-connector value: bad`                                                       | 2                     | An option has a value it does not accept                                     | Use one of the listed values                                                                |
| `[WARN] 1 unresolved field: absent` and `{{absent}}` in the output                                      | 0 (7 with `--strict`) | The field is absent or `null`; an empty one prints nothing                   | Add it to the front matter, or fix its name                                                 |
| `\|key\|` stays in the text                                                                             | 0 (7 with `--strict`) | No legal header defines `key`; a key is defined only at the start of a title | Write `l. \|key\| Title` on the header                                                      |
| Headings have no numbers                                                                                | 0                     | `--no-headers`, or the text does not use `l.`                                | Remove `--no-headers`; a heading without `l.` takes no number                               |
| A field prints its braces                                                                               | 0                     | It is in code, escaped with `\{{ }}`, or `--no-mixins` is on                 | Check for a code span, a backslash, or the flag                                             |
| `No PDF backend is available`                                                                           | 1                     | No Chrome for Puppeteer, system browser or WeasyPrint was found              | Install one, or run `legal-md install-browser`; see `--pdf-connector`                       |
| PDF fails to start Chrome in a container                                                                | 1                     | The browser cannot start its sandbox                                         | Rerun with `--no-sandbox` or `LEGAL_MD_NO_SANDBOX=1`, knowing it turns off a security layer |

## Looking Inside a Run

1. **`--debug`** prints the stack trace of an error, the metadata the run ended with, and runs the plugin order check (`plugin-capabilities.md`). To see the log of each step as well (what was parsed, how many clauses were found, how long it took), also set `LOG_LEVEL=debug`
2. **`--no-mixins`** leaves `{{fields}}` as written, which separates a template problem from a Markdown one. **`--no-headers`**, **`--no-references`** and **`--no-clauses`** switch one step off. **`--no-imports`** leaves the `@import` lines
3. **`--enable-field-tracking`** writes every printed value in a span with its field name, so you see which value came from which field (`05_field_tracking.md`)
4. **`--import-tracing`** surrounds each imported block with comments naming its file
5. **`--yaml`** processes only the front matter; **`--export-json`** writes the metadata the run ended with, merged and with its dates, which is what the template saw
6. **`--strict`** makes unresolved fields a failure, after writing the outputs
7. From code: `result.warnings`, `result.unresolvedFields` and `result.sourceMap` (`locateLine` turns a line of the assembled text into `file:line`)

## Diagnostics Checklist

1. Run with `--debug` and read the first error: it names a file and a line
2. Check the exit code against the table above
3. Reduce the document: remove imports with `--no-imports`, then clauses with `--no-clauses`
4. Compare with a fixture: `tests/golden/spec/` has a document for each feature, with its expected output (`11_testing_strategy.md`)
5. Run `npm run test:integration` to see whether a regression is global

## Where to Report

An issue should have the command, the exit code, the output of `--debug`, and the smallest document that shows it. If the output is wrong rather than an error, include the expected output and which step of `03_processing_pipeline.md` you think is responsible.
