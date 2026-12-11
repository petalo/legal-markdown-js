# Contributing to legal-markdown-js

Thanks for working on legal-markdown-js. This page covers how to set up the
repository, what must be green before you open a pull request, how commits and
pull requests are written, and where the rest of the developer documentation
lives. Facts that are described elsewhere are linked, not repeated.

## Requirements

- Node.js 24 or newer (`engines` in `package.json`). CI runs the test job on
  Node 24 and 26.
- npm, which ships with Node.
- Only for the PDF tests: WeasyPrint and a Chrome that Puppeteer installs when
  you ask for it (see below).
- Only for building the macOS binary: [Bun](https://bun.sh).

## Set up the repository

```sh
git clone https://github.com/petalo/legal-markdown-js.git
cd legal-markdown-js
npm ci
```

`npm ci` installs exactly what `package-lock.json` records. Its `prepare` script
installs the Git hooks (Husky), so `git commit` runs commitlint and lint-staged
from the start. The install does not download a browser: `puppeteer-core` has no
install script.

Chrome is needed only by the PDF tests and by PDF output. Install it when you
need it:

```sh
npx tsx src/cli/main.ts install-browser
```

WeasyPrint is the second PDF backend. CI installs it with `apt-get` on Ubuntu
and with `brew` on macOS; `npm run test:pdf:backends` reports which backends the
tests can find on your machine.

## Before you open a pull request

These commands are the ones CI runs. Run them on your branch and fix what fails:

```sh
npm run typecheck
npm run lint
npm run format:check
npm run test:settings
npm run build
npm test
```

`npm run validate` runs typecheck, `test:settings`, lint, `publint`, the full
test suite and the build. It takes several minutes. It does not run the format
check or `attw`, so run those too: `npm run format:check` and
`npm run validate:package`. The full list of scripts is in
[docs/development/scripts-reference.md](docs/development/scripts-reference.md).

The date handling is tested in three time zones. CI runs the suite with `TZ=UTC`
on both Node versions and, on Node 24, the unit, integration and golden tests again
with `TZ=America/Los_Angeles` and `TZ=Pacific/Auckland` (without the ones that start a
browser) and with `LC_ALL=es_ES.UTF-8`, because no output follows the language of the machine. Run
them with:

```sh
TZ=America/Los_Angeles npx vitest run tests/unit tests/integration tests/golden
TZ=Pacific/Auckland npx vitest run tests/unit tests/integration tests/golden
LC_ALL=es_ES.UTF-8 npx vitest run tests/unit tests/integration tests/golden
```

## Tests

`npm test` runs the whole suite once and exits. `npm run test:watch` reruns the
tests that change while you edit. `npm run test:unit`,
`npm run test:integration` and `npm run test:e2e` run one layer each; the e2e
layer needs WeasyPrint and Chrome. The layers, the fixtures and the golden rules
are described in
[docs/development/testing-guide.md](docs/development/testing-guide.md) and
[tests/golden/README.md](tests/golden/README.md).

Golden fixtures under `tests/golden/spec/` are written by hand. Do not run
`UPDATE_GOLDEN` on them: the spec run refuses to start with it set. A change to
the output that the spec does not expect is a bug to fix, not a fixture to
regenerate.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). The
`commit-msg` hook runs commitlint with `@commitlint/config-conventional` and the
project rules in `.commitlintrc.json`:

- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`,
  `ci`, `chore`, `revert`.
- The header is at most 100 characters.
- A breaking change is marked with `!` after the type (`feat!: ...`) and a
  `BREAKING CHANGE:` footer that says what changes for users.

```text
fix(cli): keep the output path when a directory is given
feat!: take cross-references from the header numbering

BREAKING CHANGE: references are numbered as the headers are; the old
numbering is no longer printed.
```

The `pre-commit` hook runs lint-staged: Prettier and ESLint on the staged files
and the tests that match them. Do not skip hooks with `--no-verify`; fix the
failure instead. Release versions are not chosen by hand: semantic-release reads
these commits (see
[docs/development/releasing.md](docs/development/releasing.md)).

## Pull requests

- Keep one logical change in each pull request. A behaviour change and the
  documentation that describes it belong in the same pull request.
- Open the pull request against the branch the maintainer names. CI runs on pull
  requests to `main`, `develop` and `integration/5.0`.
- Five CI checks gate a pull request:
  - `CI / Test (Node 24) (pull_request)`
  - `CI / Test (Node 26) (pull_request)`
  - `CI / Package (installed tarball)`
  - `CI / Binary (macOS)`
  - `CI / Security Audit (pull_request)`
- Describe what changed and how you checked it. Say which checks you could not
  run on your machine, and why.
- Do not publish a package, a release or a binary from a branch. Releases are
  made by the release workflow after a merge to `main`.

## Where things are

| Path                                        | What it holds                                                     |
| ------------------------------------------- | ----------------------------------------------------------------- |
| `src/core`, `src/plugins`, `src/extensions` | Processing pipeline, remark plugins, generators (HTML, PDF, DOCX) |
| `src/cli`                                   | The `legal-md` command, the interactive UI and the playground     |
| `src/web`                                   | The browser bundle and its Vite configuration                     |
| `tests/`                                    | Unit, integration, e2e, playground and golden tests               |
| `docs/`                                     | User and developer documentation                                  |
| `scripts/`                                  | Build, release and verification scripts                           |

The design is described in
[docs/architecture](docs/architecture/01_overview.md). Code standards (JSDoc,
imports, ESM only) are in
[docs/development/development-guidelines.md](docs/development/development-guidelines.md).

## Reporting security issues

Do not open a public issue for a vulnerability. Follow
[SECURITY.md](SECURITY.md).

## License

By contributing you agree that your contribution is released under the MIT
license in [LICENSE](LICENSE).
