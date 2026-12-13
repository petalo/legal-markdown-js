# Testing Guide

The suite runs on Vitest. This page says which layer tests what, which command
runs it, and how to add a test. The golden fixture rules live with the fixtures
in [tests/golden/README.md](../../tests/golden/README.md); the setup each layer
needs is in [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Layers

Vitest runs the projects defined in `vitest.config.ts`:

| Layer       | Location                         | Pool               | What it checks                                                                 |
| ----------- | -------------------------------- | ------------------ | ------------------------------------------------------------------------------ |
| unit        | `tests/unit/**/*.test.ts`        | threads            | Functions and modules, plus the docs tests in `tests/unit/docs/`               |
| integration | `tests/integration/**/*.test.ts` | threads            | The pipeline end to end, through `processLegalMarkdown` and the CLI            |
| golden      | `tests/golden/**/*.test.ts`      | threads            | Whole documents compared byte for byte with fixtures on disk                   |
| e2e         | `tests/e2e/**/*.test.ts`         | one fork at a time | The built CLI, the binary (when `LEGAL_MD_BINARY` is set), PDF and DOCX output |
| web         | `src/web/src/**/*.test.{ts,tsx}` | jsdom              | The browser UI components                                                      |

`npm test` runs all of them once. The e2e layer needs WeasyPrint and Chrome; the
PDF tests in the other layers need them too. The walks of `legal-md ui`
(`tests/e2e/ui.e2e.test.ts`) need `python3`, which drives the pseudo-terminal
(`tests/utils/pty-run.py`): without it they are skipped locally and fail on CI.
With `LEGAL_MD_BINARY` they walk the compiled binary.

The playground has its own Playwright suite in `tests/playground/`, run with
`npm run test:playground:ui`. It is not part of `npm test`.

## Commands

| Command                      | What it does                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                   | Runs every project once and exits.                                                                                        |
| `npm run test:watch`         | Reruns the tests affected by each change.                                                                                 |
| `npm run test:changed`       | Runs the tests related to the changed files (`vitest --changed`).                                                         |
| `npm run test:unit`          | Runs `tests/unit` only.                                                                                                   |
| `npm run test:integration`   | Runs `tests/integration` only.                                                                                            |
| `npm run test:e2e`           | Checks the PDF backends, then runs the e2e layer.                                                                         |
| `npm run test:coverage`      | Runs the suite with V8 coverage. The thresholds are 80% for statements, branches, functions and lines over `src/**/*.ts`. |
| `npm run test:ui`            | Opens the Vitest UI.                                                                                                      |
| `npm run test:settings`      | Checks the test runner configuration (`scripts/check-test-settings.cjs`).                                                 |
| `npm run test:playground:ui` | Runs the Playwright playground suite.                                                                                     |

`npm run test:staged` runs the tests that match the staged files. The
`pre-commit` hook calls it through lint-staged.

## Writing a test

- Test behaviour through `processLegalMarkdown` (exported from `src/index.ts`)
  or through the CLI. A test that calls one internal helper proves little about
  what a user gets.
- Unit-test a plugin only when the function is pure. A plugin that reads the
  file system or the tree belongs in an integration test.
- Put a document fixture in `tests/fixtures/` when a test needs a file on disk,
  and keep the file small.
- A date in a test must not depend on the time zone the suite runs in. The
  golden harness fixes the clock at `2026-03-04T12:00:00Z`.
- A test that starts a Chrome has the tag `browser`
  (`it('...', { tags: ['browser'] }, ...)`). The time zone runs of CI leave these
  tests out and fail when another test starts a browser.

## Docs tests

`tests/unit/docs/docs-examples.test.ts` reads every page under `docs/` (except
`docs/audits/`, `docs/archive/` and the generated `docs/api/`), `README.md` and
`llms.txt`. It checks two things:

- Every option on a `legal-md` line in a shell block exists in `legal-md
--help`, `legal-md init --help` or `legal-md config --help`.
- Every template example in a `markdown` block with frontmatter is processed by
  `processLegalMarkdown` without error.

It is mandatory: one unknown option, one documented subcommand that does not
exist or one example that fails to process fails the test, and CI runs it in
its own step. There is no report mode. To run only the docs tests:

```sh
npx vitest run tests/unit/docs
```

Two more tests compare the output shown next to an example with the real one.
`docs-outputs.test.ts` does it for the feature and helper pages, and
`docs-migration.test.ts` for `docs/migration-5.0.md`, where each example also
states the exit code, the warnings or the files that the command produces.

`tests/unit/docs/prettier-docs.test.ts` checks that Prettier leaves the fenced
Legal Markdown samples in the docs untouched.

## Golden fixtures

Two kinds of fixture live in `tests/golden/`, and the rules for each are in
[tests/golden/README.md](../../tests/golden/README.md):

- `spec/` holds the expected output, written by hand. `UPDATE_GOLDEN` is
  refused there.
- `snapshots/` holds what the code produces today. A snapshot can be regenerated
  with `UPDATE_GOLDEN=1`, and the pull request must show and justify the diff.
