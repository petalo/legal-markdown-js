# Development Guide

This page covers working on the code once the repository is set up: running
the CLI from source, the generated sources, the environment variables the
tools read, what each CI job does, and the problems people hit most often.
Setup, the checks to run before a pull request and the commit rules are in
[CONTRIBUTING.md](../../CONTRIBUTING.md). The list of every npm script is in
[scripts-reference.md](scripts-reference.md).

## Run from source

```sh
npm run cli -- input.md output.html    # the legal-md CLI, through tsx
npm run cli -- --help
npm run cli:ui                         # the interactive terminal UI (experimental)
npm run dev:web:server                 # the browser playground on port 5174
```

Everything after `--` goes to the CLI. `npm run cli` needs the generated
sources described below; `npm run build` creates them as well.

## Generated sources

`src/generated/` is git-ignored. `scripts/ensure-generated.cjs` creates it: the
bundled `llms.txt`, the default stylesheets and the package version, and an
empty stub for the embedded playground assets. The `prelint` and `pretypecheck`
hooks run the script, and so does the build. On a fresh clone, run it once
before `npm run cli` or `npm run cli:ui`:

```sh
node scripts/ensure-generated.cjs
```

`npm run build:llms-module` is the same script under another name.

## Environment variables

| Variable                | Read by                                                                | Effect                                                                                                                                                |
| ----------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LEGAL_MD_NO_SANDBOX=1` | PDF generation (`src/extensions/generators/pdf-connectors/sandbox.ts`) | Starts Chrome without its sandbox. The default keeps the sandbox on. Use it only where the sandbox cannot start, such as a container running as root. |
| `PUPPETEER_CACHE_DIR`   | PDF generation, `install-browser` and `scripts/check-pdf-backends.cjs` | Where `install-browser` puts Chrome, and one place PDF generation looks for it. CI uses `~/.cache/puppeteer-global`.                                  |
| `TZ`                    | Node and the tests                                                     | Time zone the date tests run in. CI uses `UTC`, `America/Los_Angeles` and `Pacific/Auckland`.                                                         |
| `VITEST_TEST_TIMEOUT`   | `vitest.config.ts`                                                     | Per-test timeout in milliseconds. CI sets 45000.                                                                                                      |
| `LEGAL_MD_BINARY`       | Binary e2e tests                                                       | Path of the compiled binary to run them against.                                                                                                      |

## CI

Two workflows matter. Both are in `.github/workflows/`.

`ci.yml` runs on pushes and pull requests to `main`, `develop` and
`integration/5.0`. It has five jobs, and their names are the check names that
branch protection requires:

| Check                                                                         | What it runs                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CI / Test (Node 24) (pull_request)` and `CI / Test (Node 26) (pull_request)` | Typecheck, lint, format check, build, `test:settings`, `publint` and `attw`, then the coverage run with `TZ=UTC`. On Node 24 the suite runs again with the two other time zones, without the tests with the tag `browser`. Installs WeasyPrint and Chrome first; Node 24 uses that Chrome and Node 26 the one of the runner image. |
| `CI / Package (installed tarball)`                                            | Builds, packs the package and runs `scripts/verify-tarball.mjs` against the installed tarball outside the repository, PDFs with the Chrome of the runner image included.                                                                                                                                                           |
| `CI / Binary (macOS)`                                                         | Runs `npm run build:binaries` on `macos-latest`, the DOCX smoke test and the binary e2e tests.                                                                                                                                                                                                                                     |
| `CI / Security Audit (pull_request)`                                          | `npm audit --audit-level high --omit=dev`.                                                                                                                                                                                                                                                                                         |

Every job installs with `npm ci`, or with `npm ci --ignore-scripts` where no
browser is needed. Chrome is installed only in the test job, by an explicit
`npx tsx src/cli/main.ts install-browser`.

`release.yml` runs on pushes to `main`. It publishes the release. See
[releasing.md](releasing.md).

## Troubleshooting

**`npm run cli` fails with `Cannot find module .../src/generated/...`.** The
generated sources do not exist yet. Run `node scripts/ensure-generated.cjs` (see
above).

**PDF output fails with a Chrome launch error.** Install Chrome with
`npx tsx src/cli/main.ts install-browser`. If Chrome starts but its sandbox does
not, and you understand what that means, set `LEGAL_MD_NO_SANDBOX=1` for that
run. Do not set it on a workstation where it is not needed.

**`npm run test:pdf:backends` exits with 1.** It reports which PDF backend is
missing and exits with 1 when one is. WeasyPrint must be on the `PATH`
(`brew install weasyprint` on macOS, `apt-get install weasyprint` on Ubuntu).

**`git commit` does not run the checks.** The hooks are installed by
`npm ci` through `prepare`. Check `git config core.hooksPath`: it should point
at `.husky/_`. Run `npx husky` to install them again.

**The commit is rejected by commitlint.** The header does not follow
`type(scope)!: subject` with one of the allowed types. See
[CONTRIBUTING.md](../../CONTRIBUTING.md#commits).

**A test passes on your machine and fails in CI.** Run it with the time zone
CI uses, and check whether it needs WeasyPrint or Chrome. CI has both, your
machine may not.

## Where to go next

- [testing-guide.md](testing-guide.md): the test layers, fixtures and golden rules.
- [development-guidelines.md](development-guidelines.md): code standards.
- [bundling.md](bundling.md): what the npm package, the browser bundle and the
  binary are built from.
- [releasing.md](releasing.md): how a release is cut, and what is still set up
  by hand.
- [../architecture/01_overview.md](../architecture/01_overview.md): the design.
