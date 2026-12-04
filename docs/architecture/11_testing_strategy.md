# Testing Architecture

## Overview

Tests run with Vitest, over strict TypeScript. The rule that shapes them: **behaviour is tested through the two seams a user has**, `processLegalMarkdown` (and the wrappers around it) and the CLI. Tests of a remark plugin or a pipeline step are for pure functions only; anything about what a document becomes goes through a whole document.

## Test Layers

```mermaid
graph LR
    UNIT[Unit] --> CORE[core, parsers, options, dates]
    UNIT --> PLUGINS[plugins and pure functions]
    UNIT --> CLI[CLI and config]
    UNIT --> DOCS[docs examples]

    INTEGRATION[Integration] --> LIB[processLegalMarkdown]
    INTEGRATION --> CLIINT[CLI end to end]
    INTEGRATION --> FORMATS[HTML, PDF, DOCX]

    GOLDEN[Golden] --> SPEC[spec]
    GOLDEN --> SNAP[snapshots]

    E2E[E2E] --> CLIE2E[Built CLI]
    E2E --> PDF[PDF and DOCX]
    WEB[Web] --> COMP[Playground components]
```

| Layer       | Path                                       | What it checks                                                  |
| ----------- | ------------------------------------------ | --------------------------------------------------------------- |
| Unit        | `tests/unit/`                              | Modules and pure functions                                      |
| Integration | `tests/integration/`                       | Whole documents through the library and the CLI                 |
| Golden      | `tests/golden/`                            | Whole documents against an expected file, see below             |
| E2E         | `tests/e2e/`                               | The built CLI, PDF and DOCX generation, temp-file isolation     |
| Web         | `src/web/src/` (`*.test.ts`, `*.test.tsx`) | Playground components, with jsdom                               |
| Playground  | `tests/playground/playground.spec.ts`      | Playwright smoke test of the playground, run by hand, not in CI |

`vitest.config.ts` defines these as projects: `unit` and `integration` together, `e2e` (one worker, forks), `golden` and `web`. A global setup creates `src/generated/` when it is missing (`tests/global-setup.ts`).

## Key Suites

| Path                                                            | Purpose                                                                    |
| --------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `tests/integration/import-assembly.integration.test.ts`         | Imports, the source map and the confinement of paths                       |
| `tests/integration/value-markers.integration.test.ts`           | A value is never read as syntax: headings, references, imports, templates  |
| `tests/integration/render-value.integration.test.ts`            | How each kind of value prints                                              |
| `tests/integration/html-from-ast.integration.test.ts`           | HTML comes from the tree, and the clean and review variants agree          |
| `tests/integration/tracking-modes-matrix.integration.test.ts`   | Every combination of tracking options                                      |
| `tests/integration/clauses-and-code.integration.test.ts`        | Optional clauses and masked code                                           |
| `tests/integration/plugin-order-validation.integration.test.ts` | The debug-time check of the plugin order                                   |
| `tests/integration/pipeline-3-phase.integration.test.ts`        | Several formats from one processed result; needs a PDF backend             |
| `tests/integration/stdout-clean.integration.test.ts`            | Standard output carries only the document                                  |
| `tests/unit/docs/docs-examples.test.ts`                         | Every `legal-md` line and template example in `docs/` against the real CLI |
| `tests/e2e/cli-flag-coverage.e2e.test.ts`                       | Every option of the help is exercised                                      |
| `tests/e2e/pdf-temp-isolation.e2e.test.ts`                      | A PDF render leaves nothing readable in a shared temp directory            |

## Golden Fixtures

A golden fixture sends a whole document through `processLegalMarkdown` and compares the result with files on disk, byte for byte. There are two kinds, in separate directories:

- `tests/golden/spec/` (run by `spec.test.ts`): the **correct** output, written and reviewed by hand. `UPDATE_GOLDEN` is refused there: an expectation that changes is rewritten by hand, in the same change as the code that makes it change
- `tests/golden/snapshots/` (run by `snapshots.test.ts` and `html.test.ts`): what the code outputs today, defects included. `UPDATE_GOLDEN=1` may regenerate these, with the diff shown and justified

The harness (`tests/golden/harness.ts`) fixes the clock at `2026-03-04T12:00:00Z`. Layout, `config.yaml` keys and the rules for adding a fixture are in `tests/golden/README.md`; `tests/golden/COVERAGE.md` lists what the fixtures cover.

## Tooling

| Command                    | What it runs                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------- |
| `npm test`                 | Vitest in watch mode                                                                   |
| `npm run test:unit`        | `tests/unit`                                                                           |
| `npm run test:integration` | `tests/integration`                                                                    |
| `npm run test:e2e`         | `tests/e2e`, with `E2E_TESTS=1`, after checking the PDF backends                       |
| `npm run test:coverage`    | A full run with coverage; thresholds of 80% for statements, branches, functions, lines |
| `npm run test:settings`    | Checks the test settings (`scripts/check-test-settings.cjs`)                           |
| `npm run typecheck`        | `tsc --noEmit`                                                                         |

## CI

`.github/workflows/ci.yml` has four jobs, which show up as five checks: the main one runs on Node 24 and on Node 26 (type check, lint, format check, build, test settings, package validation, the docs tests and the tests with coverage; on Node 24 also the examples, the unit, integration and golden tests again in `TZ=America/Los_Angeles` and `TZ=Pacific/Auckland`, without the ones that start a browser (the tag `browser`), and in `LC_ALL=es_ES.UTF-8`), one installs the packed tarball outside the repository and checks it, PDFs with the Chrome of the runner image included, one builds the macOS binary, and a security audit. The time zone runs exist because every date of a document is a calendar date, and the day that prints must not depend on where the tool runs. The locale run is there for the same reason: amounts, dates and ordinals never follow the language of the machine.

## Data and Fixtures

- `tests/fixtures/` holds inputs shared across suites
- tests that write files create their own temporary directory and remove it
- documents that need a fixed clock use the harness's; others do not depend on "today"
