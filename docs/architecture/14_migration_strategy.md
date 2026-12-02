# Migration Strategy

## Overview

Version 5.0 replaced the pipeline that earlier versions used. This page says what changed in the architecture and why, for someone who knows the old code. It is a record of the transition, not a plan: the old pipeline is gone.

## What Was Wrong

The old pipeline had seventeen steps, and six of them rewrote raw text. Text that one step produced was read by the next, so a value that looked like a header, an `@import` or a template could be taken for one. HTML was made by writing the Markdown and parsing it again, so the HTML and the Markdown could disagree.

## What Replaced It

| Before                                              | Now                                                                              |
| --------------------------------------------------- | -------------------------------------------------------------------------------- |
| Imports as a step on the text, after templates      | `assembleDocument`: first, on text, confined, with a source map                  |
| Regular expressions over the whole text             | A Markdown scan for code, a bracket scanner for clauses, node types for the rest |
| Values written into the text                        | Markers in the text, values in a table, put in the tree last                     |
| A separate evaluator for clauses                    | One evaluator, the one of `{{#if}}`                                              |
| Headers, references and numbering as text rewriting | Plugins on the tree; the numbering is computed once                              |
| Markdown written, then parsed again for HTML        | HTML from the same tree (`renderHtmlBody`)                                       |
| Options merged in each caller                       | `resolveOptions`                                                                 |
| Stylesheets found in the working directory          | Embedded in the package, read through `package-resources.ts`                     |
| A fixed temporary name for PDF renders              | A private directory per render                                                   |

Full detail of the new design is in `03_processing_pipeline.md`.

## How It Was Done

The change was made in stages, each a pull request that kept the tests green:

1. **Assembly and the clause scanner** (steps 1 to 5): one text, masked code, linear scan of clauses
2. **Values** (steps 6 and 8): the template prints markers; `remarkValues` puts values in the tree
3. **Output from the tree** (step 9): HTML, PDF and DOCX from the same tree as the Markdown
4. **Headers and references** (step 7): every legal header numbered once; references take the prefix of the header they name

Each stage replaced the expectations of the golden fixtures that changed by hand. The `spec` fixtures are the contract of the new behaviour (`11_testing_strategy.md`).

## Compatibility

User-facing changes of 5.0 (removed options, changed syntax, changed defaults) are in the release notes and the user documentation; this set describes the code. A document that depends on a removed behaviour fails with a typed error that names the file and line, and the CLI exit code tells the kind (`07_cli_system.md`).

## What Remains

- `buildProcessingContext` is still called by the formatted branch of the CLI, although `processLegalMarkdown` does not need it
- the plugin registry and order validator remain as a debug-time check (`plugin-capabilities.md`)
- the library has no registration API for helpers or plugins (`08_extensions.md`)

Keep this list honest when any of them goes.
