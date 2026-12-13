# Core System Architecture

## High-Level System View

```mermaid
flowchart LR
    CLI[CLI and interactive UI] --> RO[resolveOptions]
    LIB[Library wrappers: generateHtml, generatePdf, generateDocx] --> RO
    RO --> PROC[processLegalMarkdown]
    PROC --> RES[LegalMarkdownProcessorResult]
    RES --> FG[generateAllFormats]
    FG --> HTML[html-body: HTML from the tree]
    HTML --> PDF[PDF connectors]
    HTML --> DOCX[DOCX generator]
    RES --> MD[Markdown]
    RES --> META[Metadata export]
    WEB[Browser bundle] --> PROC
    WEB --> HTML
```

`processLegalMarkdown` is the one entry to the pipeline. The CLI (file and stdin), the interactive UI, the library wrappers and the browser bundle all call it, after deciding their options in `resolveOptions`.

## Module Map

| Directory                | Holds                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `src/core/imports/`      | `assembleDocument`: imports, front matter merge, source map                              |
| `src/core/parsers/`      | The YAML parser (`yaml-parser.ts`) and the `force_commands` parser                       |
| `src/core/options/`      | `resolveOptions`, the one place where the options of a run are decided                   |
| `src/core/pipeline/`     | Masking, clause scanner, value table, `renderValue`, Markdown syntax, HTML body, formats |
| `src/core/dates/`        | `CalendarDate`: a day with no time zone, used for every date of a document               |
| `src/core/utils/`        | Front matter merge, Markdown scan, object flattening, reserved fields                    |
| `src/core/exporters/`    | Metadata export (YAML, JSON)                                                             |
| `src/extensions/remark/` | `processLegalMarkdown`, the function that runs the nine steps                            |
| `src/extensions/`        | Handlebars engine and template renderer, helpers, tracking, generators                   |
| `src/plugins/remark/`    | The remark plugins and the nodes they add to the tree                                    |
| `src/cli/`               | Commander entry, `CliService`, interactive UI, playground server                         |
| `src/config/`            | Configuration schema, loading and runtime copy                                           |
| `src/utils/`             | Path confinement, output guard, private temporary directories, package resources, logger |
| `src/errors/`            | The typed errors; each has a `code`                                                      |
| `src/web/`               | The React playground that uses the browser bundle                                        |

The package entry is `src/index.ts`. It re-exports the modules above and adds `generateHtml`, `generatePdf`, `generateDocx` and their `*Versions` variants.

## The Options Resolver

`src/core/options/resolve-options.ts` decides the options of a run. The command line, the interactive UI, the library wrappers and `processLegalMarkdown` itself all call `resolveOptions`; nobody merges options by hand. Precedence, highest first:

1. `force_commands` of the document, where they are honoured
2. what the caller gives: command-line flags, UI answers, library options
3. the configuration: global file, then project file, then environment
4. the built-in defaults

Two exceptions favour the command line: an output path given there wins over the `--output-name` of `force_commands`, and a document cannot turn on the export of its metadata. When a document replaces an option the caller gave, `resolveOptions` returns one message for it, and the caller logs it as a warning.

The CLI and the UI honour `force_commands`. The library does it only when the caller passes `honorForceCommands`; the wrappers never let the document choose the format.

## Shared Utilities

### Path confinement

`src/utils/path-confinement.ts` is the one module that decides whether a path named by a document may be reached. A document may reach files under its own directory and under the roots in `paths.imports` (or `--import-root`). `assembleDocument`, the stylesheet of `force_commands`, local DOCX images and `meta-*-output` files all go through `resolveWithinRoots`. Paths are compared by what they resolve to: symbolic links are followed, also for a file that does not exist yet. Paths the user types on the command line, or that the caller of the library passes, are not document paths and are not confined. See `13_security.md`.

### Output guard

`src/utils/output-guard.ts` stops a run from writing over its own input. `assertOutputsAreNotInput` compares by file identity, so a symbolic link or a hard link to the input counts as the input. It runs before any file is written or directory created.

### Package resources

`src/utils/package-resources.ts` gives the default and highlight stylesheets and the package version. They are embedded at build time into `src/generated/package-assets.ts` by `scripts/generate-package-assets.cjs`, so the lookup is the same in the npm package, in the sources and in the compiled binary, and never depends on the current working directory.

### Private temporary directories

`src/utils/private-temp-dir.ts` gives a PDF render a directory of its own. See `13_security.md`.

### Errors and logging

`src/errors/index.ts` defines `LegalMarkdownError` and its subclasses; `processLegalMarkdown` throws only these (an unknown error is wrapped in `ProcessingError`). `src/utils/logger.ts` is the logger; `debug` turns on its debug level.

## Where Each Concern Lives

| Concern                         | One owner                                            |
| ------------------------------- | ---------------------------------------------------- |
| Options of a run                | `resolveOptions`                                     |
| Paths a document may reach      | `resolveWithinRoots` in `path-confinement.ts`        |
| How a value is printed          | `renderValue` in `src/core/pipeline/render-value.ts` |
| The numbering of a legal header | `remarkHeaderNumbers`, in `data.legalHeader.prefix`  |
| HTML of a document              | `renderHtmlBody` in `src/core/pipeline/html-body.ts` |
| Stylesheets and package version | `package-resources.ts`                               |
| Temporary files of a render     | `private-temp-dir.ts`                                |
