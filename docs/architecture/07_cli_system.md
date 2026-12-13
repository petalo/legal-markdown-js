# CLI Architecture

## Overview

`legal-md` has one entry binary, `dist/cli/main.js` (`src/cli/main.ts`), that routes by its first argument:

| First argument    | Goes to                        | What it is                                                                      |
| ----------------- | ------------------------------ | ------------------------------------------------------------------------------- |
| `ui`              | `src/cli/interactive/index.ts` | The interactive terminal UI (experimental)                                      |
| `playground`      | `src/cli/playground/index.ts`  | A local server for the web playground                                           |
| `install-browser` | `src/cli/install-browser.ts`   | Downloads Chrome for PDF output                                                 |
| anything else     | `src/cli/index.ts`             | The processing CLI, with `init` and `config` commands (defined in `program.ts`) |

The package also installs `legal-markdown-js` (the same entry) and `legal-md-playground` as binaries. `legal-md install-browser` is the only command that downloads a browser; nothing else does.

The CLI does no processing of its own. It parses arguments, hands one set of decisions to `CliService`, and turns errors into exit codes.

## Component Diagram

```mermaid
flowchart TD
    MAIN[main.ts] -->|default| IDX[cli/index.ts: commander]
    MAIN -->|ui| UI[cli/interactive/index.ts: prompts]
    MAIN -->|playground| PG[cli/playground/index.ts]
    IDX --> SVC[CliService]
    UI --> ISVC[InteractiveService]
    ISVC -->|CliOptions| SVC
    SVC --> RO[resolveOptions]
    SVC --> PROC[processLegalMarkdown]
    SVC --> FG[generateAllFormats]
    FG --> GEN[HTML, PDF, DOCX generators]
    IDX --> CFG[loadConfig]
```

## The Batch CLI Flow

`src/cli/program.ts` defines the options with commander (`createProgram`), groups them in the help (`legal-md --help`), loads the configuration, and builds a `CliOptions` from the flags (`cliOptionsFrom`). Importing it runs nothing: `src/cli/index.ts` parses the arguments of the process with it, and `parseDocumentCommand` parses a command without running it. Then:

1. `assertStdinArguments` checks that `--stdin` is not combined with an input file.
2. `CliService.processFile` (or `processStdin`) reads the document. A path with an unsupported extension (`.tex`, `.rst`) is rejected.
3. `prepare` takes every decision of the run and writes nothing: it reads the front matter, reads `force_commands` when honoured, and calls `resolveOptions` with the flags, the configuration and the commands. It then decides the output directory and the names, and checks that the flags make sense together (for example, `--headers` cannot be combined with output formats).
4. `execute` first asserts that no output, nor the metadata export, is the source. Then:
   - with `--headers`, it writes the source with its front matter filled in with header patterns, and stops
   - without an HTML, PDF or DOCX output, it runs `processLegalMarkdown` and delivers the Markdown to a file, to standard output, or both
   - with one, it runs `processLegalMarkdown` once and hands the result to `generateAllFormats`; with `--html --stdout` the HTML is rendered in memory so no file appears in the output directory
5. It reports the unresolved fields as a warning. With `--strict` they become `UnresolvedFieldsError`, exit code 7, after the outputs are written.
6. With `--archive-source`, the source file moves to the archive directory.

`CliService.plan(input, output)` takes the decisions of step 3 and stops: it returns the files with whether each one exists, the options resolved, where each shown value comes from (`given`, `document`, or the layer of the configuration that sets it: `environment`, `project`, `global`, `default`, from `configOrigin`), and what the document asks for in `force_commands`, honoured or not. `inspect(plan)` processes that plan in memory, writing and printing nothing, and returns the unresolved fields, the warnings and the files read (the document and its imports, with their text). `run(plan)` executes it with the text that `plan` read, so what was reviewed is what is generated.

The formatted branch calls `buildProcessingContext` (`src/core/pipeline/context-builder.ts`) before `processLegalMarkdown`; it parses the front matter, resolves options and returns the context that carries `rawContent`, `metadata` and `options`.

### Errors and exit codes

Every failure is a `LegalMarkdownError` with a `code`. `fail` in `src/cli/program.ts` prints one line, `formatCliError(error)`, and exits with `exitCodeFor(error)` (`src/cli/exit-codes.ts`):

| Code | Meaning                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------- |
| 0    | Success (there may be warnings)                                                                               |
| 1    | General error                                                                                                 |
| 2    | Invalid arguments or options                                                                                  |
| 3    | Input not found, unreadable, unsupported, or outside the allowed directories                                  |
| 4    | Output or metadata export cannot be written, is outside the allowed directories, or would overwrite the input |
| 5    | Invalid YAML in the front matter                                                                              |
| 6    | Template error                                                                                                |
| 7    | `--strict` and fields left unresolved (the document is generated)                                             |

`--debug` also prints the stack trace.

## The Interactive Flow

`legal-md ui` (`src/cli/interactive/index.ts`) is experimental: it may change in a minor version. It needs a terminal: without one, on stdin or stdout, it exits with 2 and reads and writes nothing. It asks, with `@inquirer/prompts` (`src/cli/interactive/prompts/`), for the input file, the output formats, the processing options, the stylesheet and the archive. If the document has `force_commands`, it offers to use them. `InteractiveService` maps the answers to a `CliOptions` and calls `CliService` exactly as the command line does, so the interactive UI and the CLI cannot differ in what a run does. What the user did not answer is `undefined`, which `resolveOptions` fills from the document, the configuration or the defaults.

## Service Layer

| Component                  | Responsibility                                                                   |
| -------------------------- | -------------------------------------------------------------------------------- |
| `CliService`               | Decide a run (`prepare`), execute it, report it, archive the source              |
| `InteractiveService`       | Translate the answers of the UI into `CliOptions`                                |
| `resolveOptions`           | The options of a run, in one function (see `02_core_system.md`)                  |
| `plannedOutputPaths`       | Every file a run is about to write; `CliService.plan` shows them without writing |
| `assertOutputsAreNotInput` | Stops an output from overwriting its input                                       |

## The Playground Server

`legal-md playground` serves the built playground (`dist/web`, or the assets embedded in the binary) from a static HTTP server on `127.0.0.1`, port 7891 (`--port`) or the next free one, and opens a browser (`--no-open`). It checks its arguments as the other subcommands do. It looks for the files next to the module, next to the binary, and in the working directory, in that order.

## Configuration

`loadConfig` (`src/config/index.ts`) merges, lowest priority first: the defaults, the global file (`~/.config/legal-md/config.yaml`), the project file (found with cosmiconfig: `package.json`, `.legalmdrc`, `.legalmdrc.yaml`, `.legalmdrc.json`, `legalmd.config.js`, `legalmd.config.ts`, which needs the `typescript` package), and the environment. A file that cannot be read or has an invalid value is a `ConfigurationError`. Relative paths in a project file are relative to that file. `legal-md init` writes a project file, and `legal-md config show|get|set` reads and edits it.

## Command-Line Surface

The options are listed by `legal-md --help`, and described with examples in `docs/cli_reference.md`. This page does not repeat them: a list kept in two places drifts, and `tests/unit/docs/docs-examples.test.ts` checks the documented options against the real help.
