# Security Considerations

## Overview

Legal Markdown JS processes documents written by someone other than the person running it: a template downloaded from a repository, a clause library, a document received for review. The controls here keep such a document from reading or writing files it should not, from running code, and from changing how another part of the document is read.

## A Value Is Never Syntax

The central control is structural. A template prints markers, and the values stay in a table of the call (`string-transformations.md`). A value that holds `# Heading`, `@import secret.md`, `{{other}}`, `[x]{cond}`, `|key|` or HTML is placed in the tree as text, last, by `remarkValues`. It cannot become a header, an import, a template, a clause or a reference, because nothing reads the text after the value is in it. `{{{field}}}` is read as inline Markdown only (emphasis, links and code); any other syntax in it is text.

The same holds for code and escapes: fences, code spans and `\{{ }}` are masked before any step runs (`literal-text.ts`).

## Template Evaluation

- Handlebars runs on one instance with a fixed set of helpers (`src/extensions/handlebars-engine.ts`); a document cannot register one or call arbitrary JavaScript
- paths into the data go through `valueAt` (`src/extensions/template-loops.ts`), which reads own properties only and refuses the keys `__proto__`, `prototype` and `constructor`
- `replaceTemplateVariables` (`src/core/utils/template-variable-replacer.ts`), used for the values of `force_commands`, resolves only simple variable paths and leaves any other expression as written
- `{{#each}}` stops at `MAX_LOOP_ITERATIONS`
- HTML written from the tree escapes code and text whatever they hold; HTML the author wrote is kept, so review a document before opening its HTML from an untrusted source

## YAML

`js-yaml` parses the front matter with the project's schema, which only adds calendar dates to the default one. `src/core/parsers/yaml-parser.ts` enforces:

| Limit                 | Value       | Error              |
| --------------------- | ----------- | ------------------ |
| `MAX_YAML_SIZE`       | 1 MB        | `YamlParsingError` |
| `MAX_YAML_DEPTH`      | 20 levels   | `YamlParsingError` |
| `MAX_YAML_ALIAS_REFS` | 100 aliases | `YamlParsingError` |

The front matter merge (`src/core/utils/frontmatter-merger.ts`) skips unsafe key segments, and drops from imported files the fields that only the main document may set: the numbering formats (`level-*`) and `force_commands` (`src/core/utils/reserved-fields-filter.ts`). An imported file cannot change how the document is numbered or which options it asks for.

## File-System Boundaries

### What a document may reach

A document may reach files under its own directory and under the roots listed in `paths.imports` or passed with `--import-root`. Everything a document names goes through `resolveWithinRoots` (`src/utils/path-confinement.ts`):

- `@import` paths, in the main document and in every imported file (relative to that file)
- the stylesheet of `force_commands` (`--css`), or one in a configured `paths.styles`
- local images of a DOCX
- the files of `meta-*-output` metadata exports
- the output name of `force_commands`, which must stay in the output directory

Paths are compared by what they resolve to. Symbolic links are followed, also for a file that does not exist yet, so a link inside the allowed directory that points outside is rejected. A rejected path throws `ImportProcessingError` or `InputReadError`, naming the file and the line of the directive, and the CLI exits with code 3 (code 4 for an output). The message says how to allow it: add the directory to `paths.imports` or pass `--import-root`.

Paths the user types on the command line, or that the caller of the library passes, are not document paths and are not confined: the user chose them.

### Not overwriting the input

`assertOutputsAreNotInput` (`src/utils/output-guard.ts`) runs before any file is written or directory created, and again before a metadata export. It compares file identity, so `./a.md`, `sub/../a.md`, a symbolic link and a hard link to the input all count as the input. The error is `OutputCollisionError` and exit code 4. `--archive-source` refuses an archive directory that is the directory of the source.

### Temporary files

PDF renders from a file: the system browser and WeasyPrint load the HTML from disk. `src/utils/private-temp-dir.ts` gives each render its own `mkdtemp` directory with mode 0700 and files with mode 0600, so other local users cannot read the contract or replace it before the browser opens it. Names cannot leave the directory. The directory is removed when the render ends, when it throws, and when the process exits or receives `SIGINT`, `SIGTERM` or `SIGHUP`. `tests/e2e/pdf-temp-isolation.e2e.test.ts` checks it.

## Runtime Safeguards

- the browser sandbox stays on for PDF output. It is turned off only with `--no-sandbox` or `LEGAL_MD_NO_SANDBOX=1`, for a container running as root, and the help says it turns off a security layer (`src/extensions/generators/pdf-connectors/sandbox.ts`)
- remote images of a DOCX download with a deadline of 10 seconds (`REMOTE_ASSET_TIMEOUT_MS`), and a failure only drops that image with a warning
- `legal-md install-browser` is the only command that downloads a browser. `tests/e2e/no-implicit-install.e2e.test.ts` checks that nothing else does
- debug output is gated behind `--debug` or `debug: true`
- the playground server listens on `127.0.0.1` only

## Dependencies

- `npm audit` runs in CI as its own job
- packages are checked from an installed tarball outside the repository (`scripts/verify-tarball.mjs`, the `package` job of CI)
- releases are built by the release workflow; its security properties belong to that process and are not repeated here

Any feature that touches paths, metadata parsing or external execution starts from this page: say what it may reach, put it behind `path-confinement.ts`, and add the control here.
