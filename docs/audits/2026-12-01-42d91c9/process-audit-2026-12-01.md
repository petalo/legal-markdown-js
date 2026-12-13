# Process audit - legal-markdown-js - 2026-12-01

Snapshot: `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52` (short `42d91c9`), clean
tree, branch `diegomarino/audit-dic-2026`. Package version 4.3.0.

Scope note (maintainer instruction, overrides the spec's read-everything
default): the contents of `tests/` (golden fixtures, HTML snapshots, unit,
integration, e2e suites) and the sample documents under `examples/` were **not
read**. Only test configuration and harness entry points were opened
(`vitest.config.ts`, `playwright.config.ts`, `tests/setup.ts`,
`tests/e2e/cli-target-command.ts`, the first lines of
`tests/unit/cli/playground-codegen.unit.test.ts`, and a grep of
`tests/e2e/cli-params.e2e.test.ts`) where a finding required it.

Conventions used below: `$S` is the session scratch directory; `$S/proj` is a
throwaway consumer project with the packed tarball of this snapshot installed;
`legal-md` means `$S/proj/node_modules/.bin/legal-md` unless stated; every
command was run with `HOME=$S/home` (throwaway) and stdin closed
(`</dev/null`), no TTY.

Counts: 3 Critical, 8 High, 10 Medium, 3 Low. Evidence: 22 CONFIRMED,
2 PLAUSIBLE.

## 1. Summary table

| ID | Severity | Process | Issue | Evidence |
| --- | --- | --- | --- | --- |
| P1 | Critical | Output / concurrency | Parallel PDF generation in one working directory writes another document's content into the PDF (shared `.temp/temp-<ms>.html`); the documented `Promise.all([generatePdf...])` pattern produced 4 identical PDFs | CONFIRMED |
| P2 | Critical | Output lifecycle | `legal-md doc.md --html --to-markdown` overwrites the source template `doc.md` with processed output, exit 0 | CONFIRMED |
| P3 | Critical | Output lifecycle | `legal-md doc.md --html --stdout` overwrites and then deletes any existing `doc.html` next to the source | CONFIRMED |
| P4 | High | Agent ergonomics | Documented exit codes 2-6 do not exist; every failure exits 1 | CONFIRMED |
| P5 | High | Primary lifecycle | Broken documents succeed silently: invalid YAML, unresolved `{{field}}`, missing `@import`, dangling cross-reference all exit 0 with no warning; `validationMode: strict` changes nothing | CONFIRMED |
| P6 | High | Output lifecycle | Relative output directories are dropped for `--html/--pdf/--docx`; a verbatim docs command writes to the wrong directory with exit 0 | CONFIRMED |
| P7 | High | Review output | `--highlight` output carries no highlight CSS outside a repo checkout (npm install and binary) | CONFIRMED |
| P8 | High | Homebrew / binary | Compiled standalone binary hangs forever on `--docx` | CONFIRMED |
| P9 | High | Onboarding | README's first command `npx legal-md ...` is an npm 404; `npx legal-markdown-js ...` cannot resolve an executable | CONFIRMED |
| P10 | High | Troubleshooting / batch | Diagnostic and batch journeys are documented with roughly 100 flags and a `batch` subcommand that do not exist | CONFIRMED |
| P11 | High | Archive lifecycle | Default `--archive-source` archives into the current directory: the source is renamed or replaced in place (docs promise `processed/`) | CONFIRMED |
| P12 | Medium | Agent ergonomics | `--version` prints `0.1.0` or the version of whatever `package.json` is in the cwd, never 4.3.0 | CONFIRMED |
| P13 | Medium | Onboarding | `legal-md ui` and `legal-md playground` are advertised by `--help` and README but fail under an npm install | CONFIRMED |
| P14 | Medium | Configuration | `legal-md init` without a TTY crashes with a stack trace and exits 0; there is no non-interactive init | CONFIRMED |
| P15 | Medium | Configuration | `config set` reports success while the value stays shadowed; parent-directory config is not found; `config show` names the wrong source; unknown keys are accepted | CONFIRMED |
| P16 | Medium | Force commands | `--output-name` and helper expressions in `force_commands` are ignored by the CLI | CONFIRMED |
| P17 | Medium | Primary lifecycle | `--headers` on a file, `--no-indent`, and `.tex` input are silent no-ops that exit 0 | CONFIRMED |
| P18 | Medium | Contributor workflow | `npm test` silently compiles a 109 MB binary, rewrites a tracked source file and runs `git checkout` on it when bun is installed | CONFIRMED |
| P19 | Medium | Contributor workflow | Green state is not reachable from the docs: `npm run build` dirties a tracked file and breaks `format:check`, `npm run commit` has no `cz`, `npm test` needs WeasyPrint | CONFIRMED |
| P20 | Medium | Persistent state | Config files carry no version stamp and nothing migrates or warns about the three older config formats still documented or referenced | CONFIRMED |
| P21 | Medium | Install script | `install.sh` moves the binary into `/usr/local/bin` without privilege handling | PLAUSIBLE |
| P22 | Low | PDF backend | `--pdf-connector system-chrome` reports failure although the PDF was written (Chrome 158 exits 2) | CONFIRMED |
| P23 | Low | Side processes | `.temp/` is left in the working directory after every PDF; interrupted runs leave full HTML copies of the document there | CONFIRMED |
| P24 | Low | Release | Binary, install script and Homebrew publication depend on a `release: created` event that the `GITHUB_TOKEN` fallback never emits | PLAUSIBLE |

## 2. Process map

The product is a stateless transformer plus three small persistent surfaces
(config files, the archive directory, generated artifacts). The lifecycle fits
a stateDiagram; the contributor and release flows are listed as prose after it
because they branch across CI jobs.

```mermaid
stateDiagram-v2
    [*] --> Installed: npm install legal-markdown-js (CONFIRMED)
    [*] --> InstallFailed: npx legal-md (CONFIRMED 404, P9)
    [*] --> BinaryInstalled: brew / install.sh (BLOCKED, P21 PLAUSIBLE)
    InstallFailed --> [*]: dead end, no hint

    Installed --> Configured: legal-md config set (CONFIRMED)
    Installed --> InitCrashed: legal-md init without TTY (CONFIRMED exit 0, P14)
    InitCrashed --> Installed: nothing written
    Configured --> ConfigShadowed: config set under package.json legalmd key (CONFIRMED, P15)
    ConfigShadowed --> ConfigShadowed: config set again, no exit command
    Configured --> ConfigCorrupt: hand edit breaks YAML (CONFIRMED)
    ConfigCorrupt --> Configured: hand edit only

    Installed --> SourceReady: author doc.md
    Configured --> SourceReady
    SourceReady --> Processed: legal-md in out.md (CONFIRMED)
    SourceReady --> ProcessedSilentlyBroken: bad YAML or unresolved field, exit 0 (CONFIRMED, P5)
    SourceReady --> Formatted: --html / --pdf / --docx (CONFIRMED)
    SourceReady --> FormattedWrongDir: relative out dir dropped (CONFIRMED, P6)
    SourceReady --> PdfCrossContaminated: parallel PDF runs in one cwd (CONFIRMED, P1)
    SourceReady --> SourceOverwritten: --html --to-markdown (CONFIRMED, P2)
    SourceReady --> SiblingHtmlDeleted: --html --stdout (CONFIRMED, P3)
    SourceReady --> Hung: binary --docx (CONFIRMED, P8)
    Hung --> [*]: kill only
    SourceOverwritten --> [*]: unrecoverable without VCS
    PdfCrossContaminated --> [*]: undetectable by exit code

    Processed --> Processed: re-run overwrites output (CONFIRMED idempotent)
    Formatted --> Formatted: re-run overwrites output (CONFIRMED idempotent)
    Processed --> Archived: --archive-source dir (CONFIRMED)
    Formatted --> Archived: --archive-source dir (CONFIRMED)
    Processed --> RenamedInPlace: --archive-source with default dir (CONFIRMED, P11)
    RenamedInPlace --> RenamedInPlace: re-run renames again (_1, _1_1)
    Archived --> SourceMissing: second run, file not found exit 1 (CONFIRMED)
    SourceMissing --> SourceReady: manual mv back, no restore command
    Archived --> [*]
```

Dead ends and unreachable states:

- `ConfigShadowed` (CONFIRMED): no command moves the value forward; the user
  must discover that `package.json` or `.legalmdrc` wins and edit it by hand.
- `SourceMissing` after archiving (CONFIRMED): documented as a move, but there
  is no `unarchive`/restore command and the default directory makes it
  `RenamedInPlace` instead.
- `Hung` (CONFIRMED on a local build of this snapshot): no timeout, no output.
- Unreachable from any command (CONFIRMED absent): "validated" and
  "health-checked" states promised by `docs/reference/troubleshooting.md`, and
  a "batch processed" state through the CLI (`processBatch` exists only as an
  API export).
- `.temp/temp-*.html` orphan files (CONFIRMED): created by PDF runs, removed
  only on the happy path, never by any cleanup command.

Contributor flow (CONFIRMED unless noted): clean export -> `npm ci`
(postinstall not exercised, BLOCKED) -> `npm run build` (exit 0, rewrites
tracked `src/generated/llms-txt.ts`) -> `npm run typecheck` / `lint` /
`test:settings` (exit 0) -> `npm run format:check` (exit 1 after build) ->
`npm test` (exit 1: 2 WeasyPrint tests, 2 binary DOCX tests; builds a binary as
a side effect) -> `npm run commit` (exit 127).

Release flow (PLAUSIBLE, traced only): push to `main` -> `release` job
(build, test, `semantic-release`: npm publish, tag, GitHub release) ->
`release: created` event -> `upload-packages` job (zips, macOS binaries via
bun cross-compile, `install.sh`, Homebrew tap push). The second hop does not
fire when the release is created with `GITHUB_TOKEN` (P24).

## 3. Process coverage accounting

- Snapshot: `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52`, clean tree at start.
  The worktree was not modified except for this report and its sidecar
  (untracked under `docs/audits/`). No git state was changed.
- Exclusion (maintainer instruction): contents of `tests/` and sample documents
  under `examples/` not read; see the scope note at the top.
- Prior reports: `docs/audits/` contained only the empty run directory
  `2026-12-01-42d91c9/` at start, so there are no prior findings to mark
  UNRESOLVED or fixed. A sibling `security-audit-2026-12-01.md` from the same
  orchestrated run appeared during this audit; it is not a prior report and
  was not read.
- Toolchain: macOS 27.0.0 (Darwin arm64), Node v24.21.0, npm 11.19.0, bun
  1.4.4, system Google Chrome 158.0.8127.88, Puppeteer launching Chrome
  145.0.7632.77 (per `scripts/check-pdf-backends.cjs`). WeasyPrint and pandoc
  not installed. CI targets Node 20 and 22 on Ubuntu; none of that was
  exercised.
- Discovery surfaces read: `README.md`, `llms.txt`, `package.json`,
  `.env.example`, `.releaserc.json`, `.husky/*`, `.gitignore`,
  `.prettierignore`, `.github/workflows/{ci,release,pages}.yml`,
  `docs/getting_started.md`, `docs/cli_reference.md`,
  `docs/advanced/configuration.md`, `docs/development/release-process.md`,
  `docs/development/release-instructions.md`,
  `docs/development/scripts-reference.md`,
  `docs/architecture/10_build_deployment.md`, the first 140 lines of
  `docs/advanced/batch-processing.md`, command/heading skims of
  `docs/reference/troubleshooting.md`, `docs/advanced/error-handling.md`,
  `docs/features/smart-archiving.md`, `docs/output/pdf-generation.md`
  (lines 360-392), plus a flag census across all of `docs/`.
- Source read in full: `src/cli/index.ts`, `src/cli/main.ts`,
  `src/cli/service.ts`, `src/cli/playground/index.ts`,
  `src/cli/interactive/index.ts`, `src/cli/interactive/service.ts`,
  `src/cli/utils/version.ts`, `src/config/*`, `src/constants/paths.ts`,
  `src/utils/archive-manager.ts`, `src/core/pipeline/format-generator.ts`,
  `src/core/parsers/force-commands-parser.ts`, the PDF connector resolver,
  `scripts/postinstall.cjs`, `scripts/install.sh`, `scripts/web-serve.cjs`,
  `scripts/check-pdf-backends.cjs`, `scripts/embed-web-assets.ts`,
  `scripts/generate-llms-module.cjs`. Read in part: `pdf-generator.ts`,
  `html-generator.ts`, `system-chrome-connector.ts`,
  `puppeteer-connector.ts`, `errors/index.ts`, `batch-processor.ts`,
  `scripts/build-packages.cjs`, `scripts/install-from-npm-osx.sh`,
  `scripts/cli-audit.sh`, `interactive/prompts/filename.ts`.
- Fixtures (all throwaway, under `$S`): `checkout/` (git-archive export of the
  snapshot, `npm ci --ignore-scripts`, `npm run build`), `pristine/` (second
  export for diffing), `proj/` (consumer project with the packed tarball),
  `home/` (throwaway `HOME`), workspaces `ws1`-`ws15` each seeded with the
  README quick-start contract or small purpose-built documents.
- Workflows fully walked: consumer onboarding, markdown/HTML/PDF/DOCX
  generation, stdin/stdout, metadata export, error paths, config
  show/get/set, archive lifecycle with re-runs, force commands, concurrency
  (three rounds plus two controls plus the API pattern), interruption
  (SIGINT, SIGKILL), playground server start/stop, contributor build and test.
- Partially walked: interactive UI and `init` (prompt flows cannot be driven
  without a TTY; only the no-TTY behaviour and code were checked), compiled
  binary (local darwin-arm64 build produced by the test suite, not the
  released artifact).
- Blocked or intentionally not run:
  - `curl -fsSL .../releases/latest/download/install.sh | sh` and
    `brew tap petalo/legal-markdown && brew install legal-md`: install into
    system locations.
  - `node scripts/postinstall.cjs` / `npm ci` with lifecycle scripts: downloads
    Chrome into `~/.cache/puppeteer-global` and can run `apt-get` on Linux.
  - `npm run release:dry`, `npx semantic-release`, `npm publish`: need the real
    repository and credentials.
  - `legal-md playground` on the binary: opens the user's browser.
  - `npm run test:playground:ui`, `npm run dev:web`: Playwright/browser
    sessions.
  - `scripts/install-from-npm-osx.sh`: installs Homebrew/Node globally.
  - Anything on Linux or Windows.
- Blind spots: the released Homebrew/GitHub binaries, Windows path handling,
  WeasyPrint paths, the interactive prompt flows end to end, the web
  playground UI, `examples/run-all.sh` and generated run scripts, and whether
  the README quick-start output table matches real output (it showed
  `## 2.1. Payment` where the CLI printed `##   1. Payment`; left to the docs
  audit).

## 4. Exit-code table

Documented contract (`docs/cli_reference.md:744-756`): 0 success, 1 general,
2 invalid arguments, 3 input not found, 4 output write error, 5 YAML parsing
error, 6 template processing error.

| Command | Scenario | Documented | Observed |
| --- | --- | --- | --- |
| `legal-md contract.md output.md` | happy path | 0 | 0 |
| `legal-md contract.md --html` / `--docx` / `--pdf` | happy path | 0 | 0 |
| `cat contract.md \| legal-md --stdin --stdout` | happy path | 0 | 0 |
| `legal-md --stdin --stdout` | stdin closed, empty input | - | 0, prints a blank line |
| `legal-md` | no input | 2 | 1 |
| `legal-md contract.md --bogus` | unknown option | 2 | 1 |
| `legal-md -v` | documented version alias | 0 | 1 (`unknown option '-v'`) |
| `legal-md contract.md --pdf --pdf-connector bogus` | invalid value | 2 | 1, stack trace |
| `legal-md missing.md out.md` | input not found | 3 | 1 |
| `legal-md ro out.md` | input is a directory | 3 | 1, raw `EISDIR` trace |
| `legal-md contract.md $PWD/ro/out.md` | unwritable output | 4 | 1, raw `EACCES` trace |
| `legal-md badyaml.md out.md` | invalid YAML front matter | 5 | 0, "Successfully processed" |
| `legal-md --throwOnYamlError badyaml.md out.md` | invalid YAML, strict flag | 5 | 1 |
| `legal-md missing.md --stdout` | unresolved field, missing import, dangling reference | 6 | 0 |
| same with `LEGAL_MD_VALIDATION_MODE=strict` or config `strict` | as above | 6 | 0 |
| `legal-md contract.md --docx --stdout` | binary to stdout | - | 1 |
| `legal-md contract.md --pdf --stdout` | binary to stdout, file input | - | 0, writes `contract.pdf`, stdout empty |
| `cat c.md \| legal-md --stdin --html` | no output path | - | 1 |
| `legal-md contract.md --pdf --pdf-connector weasyprint` | backend missing | - | 1 |
| `legal-md contract.md --pdf --pdf-connector system-chrome` | Chrome 158 | 0 | 1, PDF written anyway (P22) |
| `legal-md c4.md out.md --archive-source ./roarch` | archive dir unwritable | - | 0, `[warn]` only |
| `legal-md input.md --archive-source` (second run) | source already archived | - | 1 |
| `legal-md a.md --html --to-markdown` | source overwritten (P2) | - | 0 |
| `legal-md index.md --html --stdout` | sibling `index.html` deleted (P3) | - | 0 |
| 6 parallel `legal-md docN.md --pdf` | cross-contaminated PDFs (P1) | - | 0 for all six |
| `legal-md config get nope.key` | unknown key | - | 1 |
| `legal-md config set bogus.key 5` | unknown key | - | 0, written to file |
| `legal-md config set processing.validationMode bogus` | invalid value | - | 1, uncaught trace, file unchanged |
| `legal-md config set pdf.format Letter` | shadowed by `package.json` | - | 0, value not effective (P15) |
| `legal-md init` / `legal-md init --global` | no TTY | - | 0, `ExitPromptError` trace, nothing written |
| `legal-md-ui` | no TTY | - | 0, "Goodbye" |
| `legal-md ui` / `legal-md playground` | npm install | 0 | 1, "File not found: ui" |
| `legal-md batch ./contracts --output ./processed --recursive` | documented batch | 0 | 1 |
| `legal-md --validate doc.md`, `--health-check`, `--diagnostics`, `--verbose` | documented diagnostics | 0 | 1 |
| `legal-md contract.md --stdout` with corrupt `.legalmdrc.yaml` | corrupt state | - | 1, names file and position |
| `<binary> contract.md --docx` | compiled binary | 0 | none: hung, killed after 60 s |
| `legal-md c.md --pdf --highlight` + SIGINT | interrupted | - | 130, temp HTML left behind |
| `npm run build` (checkout) | contributor | 0 | 0 |
| `npm run format:check` after build | contributor | 0 | 1 |
| `npm run test:pdf:backends` | no WeasyPrint | - | 1 |
| `npx vitest run` | no WeasyPrint, bun present | 0 | 1 (4 failed, 3476 passed) |
| `npm run commit` | contributor | 0 | 127 |
| `npm view legal-md` | README `npx legal-md` target | - | npm 404 |
| `npx --no-install legal-markdown-js --help` | getting-started fallback | 0 | 1 |

## 5. Gaps and errors by process

### P1 - Critical - Concurrent PDF generation swaps document contents (CONFIRMED)

Location: `src/extensions/generators/pdf-generator.ts:980-982` (and the same
pattern at `:764-767`): every PDF render writes its HTML to
`path.join(process.cwd(), '.temp', 'temp-' + Date.now() + '.html')`.

Reproduce:

```bash
cd $S/ws10
for i in 1 2 3 4 5 6; do printf -- '---\nclient: Client-%s\n---\n\nl. Parties\n\nAgreement with {{client}} UNIQUE-%s.\n' $i $i > doc$i.md; done
for i in 1 2 3 4 5 6; do ( legal-md doc$i.md --pdf </dev/null >/dev/null 2>&1 ) & done; wait
for i in 1 2 3 4 5 6; do echo "doc$i.pdf $(strings doc$i.pdf | grep -ao '/Title ([^)]*)' | head -1)"; done
```

Observed in three consecutive rounds: all six processes exit 0; round one
`doc3.pdf` and `doc4.pdf` carried `/Title (doc5)`, round two `doc5.pdf` carried
`/Title (doc4)`, round three `doc3.pdf` carried `/Title (doc1)`. Controls:
sequential runs and one-directory-per-process runs were always correct. The
in-process pattern recommended at `docs/output/pdf-generation.md:374-378`
is worse:

```bash
cd $S/ws11   # node_modules symlinked to $S/proj/node_modules
node par.mjs  # await Promise.all([1,2,3,4].map(n => generatePdf(mk(n), `./api${n}.pdf`, { title: `api${n}` })))
```

All four files came out byte-identical in size (24749) with `/Title (api2)`.

Who is stranded: anyone batching contracts with `xargs -P`, a shell `&` loop,
a CI matrix sharing a workspace, or the documented `Promise.all`. A PDF named
for one client contains another client's agreement, and every exit code and
log line says success. For a legal-document generator this is an unsafe export
that cannot be detected without opening each file.

Direction: write the temp HTML with `fs.mkdtemp` under `os.tmpdir()` (or a
random suffix, as `system-chrome-connector.ts:117` already does) and remove it
in `finally`; add a regression test that renders N distinct documents
concurrently and asserts each PDF's title.

Acceptance check: the two command sequences above. Today at least one
`docN.pdf` reports another document's title within three rounds and all
`apiN.pdf` report `api2`; fixed when every `docN.pdf` reports `/Title (docN)`
across ten rounds and `api1..4.pdf` report `api1..4`.

### P2 - Critical - `--html --to-markdown` overwrites the source template (CONFIRMED)

Location: `src/cli/service.ts:369-370` (base name and directory derive from the
input when no output is given) and `:418` (`markdown: options.toMarkdown`),
with the write at `src/core/pipeline/format-generator.ts:643-644`.

Reproduce:

```bash
cd $S/ws14 && cp $S/ws1/contract.md a.md && md5 -q a.md
legal-md a.md --html --to-markdown </dev/null; echo $?
md5 -q a.md; head -3 a.md
```

Observed: exit 0, the checksum changes (`5e2c5df2...` to `9166a743...`) and
`a.md` now begins `# 1. Parties` / `Agreement with **ACME Corp**.` - the YAML
front matter, variables and conditional clause are gone. `legal-md b.md b.md`
does the same with no guard.

Who is stranded: a user who wants HTML plus a markdown copy follows the help
text ("Convert output to markdown format") and loses the template. Without
version control the source is unrecoverable. The interactive UI offers the
input basename as the default output filename
(`src/cli/interactive/prompts/filename.ts`) and writes markdown into the
output directory, so the same overwrite is PLAUSIBLE there when input and
output directories coincide (not driven: no TTY).

Direction: refuse to write any output whose resolved path equals the resolved
input path (exit non-zero, name both paths); for `--to-markdown` without an
explicit output, pick a non-colliding name such as `<base>.processed.md`.

Acceptance check: the sequence above. Fails today because the second `md5`
differs; passes when `a.md` is byte-identical afterwards and either a distinct
markdown file exists or the command exits non-zero with a message naming the
collision.

### P3 - Critical - `--html --stdout` deletes an existing HTML file (CONFIRMED)

Location: `src/cli/service.ts:437-443`: the HTML is first written to
`<outputDir>/<basename>.html`, read back, then `fs.unlinkSync`ed.

Reproduce:

```bash
cd $S/ws15 && cp $S/ws1/contract.md index.md && echo '<html>HAND WRITTEN PAGE</html>' > index.html
legal-md index.md --html --stdout </dev/null >/dev/null; echo $?; ls
```

Observed: exit 0 and `ls` shows only `index.md`; `index.html` is gone. The
same happened to a previously generated `contract.html` in `ws1`.

Who is stranded: an agent or script that previews HTML on stdout, a mode whose
contract is "nothing touches disk", silently destroys a sibling file with the
same base name: yesterday's deliverable or an unrelated hand-written page.

Direction: render HTML in memory for stdout (the generator already returns the
string, `format-generator.ts:413-418`), or write the intermediate to a unique
temp path; never write to or unlink a path the user did not ask for.

Acceptance check: the sequence above. Fails today (`index.html` missing);
passes when `index.html` still contains `HAND WRITTEN PAGE` and stdout holds
the rendered document.

### P4 - High - Documented exit codes are not implemented (CONFIRMED)

Location: `docs/cli_reference.md:744-756` versus `src/cli/index.ts:707-737`
(every branch calls `process.exit(1)`; a repo-wide search finds no other exit
value).

Reproduce: `legal-md missing.md out.md; echo $?` prints 1 (documented 3);
`legal-md contract.md --bogus; echo $?` prints 1 (documented 2);
`legal-md contract.md $PWD/ro/out.md; echo $?` prints 1 (documented 4);
`legal-md --throwOnYamlError badyaml.md o.md; echo $?` prints 1 (documented 5).

Who is stranded: an agent that branches on the table (retry on 4, fix input on
3, fix YAML on 5) can never take any branch but "general error", and stderr is
a mix of prose and raw Node stack traces, so there is nothing else to parse.

Direction: either implement the table (map `FileNotFoundError`,
`YamlParsingError`, write errors and commander usage errors via
`program.exitOverride`) or delete it and document "0 or 1"; in both cases
print one stable `Error [CODE]: message` line and keep stack traces behind
`--debug`.

Acceptance check: `legal-md missing.md out.md; test $? -eq 3` and
`legal-md contract.md --bogus; test $? -eq 2` fail today and pass once the
codes exist (or the table is removed and a doc test asserts the two-value
contract).

### P5 - High - Broken documents succeed silently (CONFIRMED)

Location: `src/cli/service.ts:235-242` (prints "Successfully processed"
unconditionally); validation mode is read at
`src/core/pipeline/pipeline-builder.ts:97-98, 297-299`.

Reproduce:

```bash
cd $S/ws3
printf -- '---\ntitle: [unclosed\nfoo: : bar\n---\n\nl. Hello {{title}}\n' > badyaml.md
legal-md badyaml.md out.md; echo $?; cat out.md
printf -- '---\nclient: ACME\n---\n\nl. Hello {{missing_field}} and {{client}}\n\n@import nothere.md\n\nSee |nope|.\n' > missing.md
legal-md missing.md --stdout; echo $?
LEGAL_MD_VALIDATION_MODE=strict legal-md missing.md --stdout; echo $?
```

Observed: exit 0 each time; stderr shows only `[ok] Output written` /
`Successfully processed`; `out.md` is `# 1. Hello {{title}}`; the second
document prints `# 1. Hello {{missing_field}} and ACME@import nothere.mdSee |nope|.`
on one line. Strict mode (env var or `config set processing.validationMode strict`)
gives the identical result. `legal-md --yaml badyaml.md`, the documented
"check YAML syntax" step, also exits 0.

Who is stranded: a pipeline generating contracts ships documents with literal
`{{placeholders}}` and import directives in the body, and no exit code,
warning or structured output distinguishes them from good ones. The
programmatic API returns a field report; the CLI exposes none of it.

Direction: count unresolved fields, failed imports and unresolved references
during processing and print a stderr summary; add a `--strict` flag (and honor
`validationMode: strict`) that exits non-zero when any are present; warn on
front matter that fails to parse even without `--throwOnYamlError`.

Acceptance check: `legal-md --strict missing.md --stdout; test $? -ne 0` (flag
does not exist today, exit 1 for the wrong reason) and
`legal-md badyaml.md out.md 2>&1 | grep -qi yaml` (no match today) both pass
once fixed.

### P6 - High - Relative output directories are dropped for formatted output (CONFIRMED)

Location: `src/cli/service.ts:162-168` (`getOutputDirectory` honors only
absolute paths) together with `:369-370`.

Reproduce (the second command is verbatim from `docs/cli_reference.md:305`):

```bash
cd $S/ws1 && legal-md contract.md sub/dir/out3.html --html </dev/null; ls sub
cd $S/ws2 && mkdir -p output && cat contract.md | legal-md --stdin --docx ./output/document.docx; ls . output
```

Observed: both exit 0; `sub/` does not exist and `out3.html` is in the cwd;
`document.docx` is in the cwd and `output/` is empty. Markdown output behaves
differently: `legal-md contract.md sub/x.md` does create `sub/x.md`.

Who is stranded: any script or agent writing `build/contract.pdf` gets exit 0
and then cannot find the artifact; the next step fails, or worse, publishes a
stale file that already sat at `build/contract.pdf`. The real path is printed
only inside a decorated stderr block.

Direction: resolve the output path once (`path.resolve(outputDir, outputPath)`)
and use its `dirname` for every format, exactly as the markdown branch does.

Acceptance check: `legal-md contract.md sub/dir/out3.html --html && test -f sub/dir/out3.html`
fails today and passes once fixed.

### P7 - High - `--highlight` produces no visible highlighting outside the repo (CONFIRMED)

Location: `src/cli/service.ts:63-72` and
`src/cli/interactive/service.ts:26-35`: in the ESM build `__dirname` is
undefined, so the highlight stylesheet is looked up at
`process.cwd()/src/styles/highlight.css`; `html-generator.ts:310-318` swallows
the read failure.

Reproduce:

```bash
cd $S/ws1 && legal-md contract.md --html --highlight </dev/null; wc -c contract.html contract.HIGHLIGHT.html
cd $S/checkout && node dist/cli/index.js $S/ws_repo/contract.md $S/ws_repo/c.html --html --highlight; wc -c $S/ws_repo/c*.html
```

Observed: installed package, 747 vs 888 bytes, the `<style>` block of the
highlight file is empty (only the `<span class="legal-field imported-value">`
wrappers differ); from the repo root the highlight file is 5715 bytes with the
stylesheet embedded. The compiled binary gives 888 bytes as well. Exit 0, no
warning in all cases.

Who is stranded: a reviewer following "generate PDF with highlighting for
review" (`docs/getting_started.md:172-173`) receives a `.HIGHLIGHT` file that
looks identical to the clean one. The package ships
`dist/styles/highlight.css`; it is simply never found. The repo's own tests
pass because they run from the repo root.

Direction: resolve the stylesheet relative to the module
(`fileURLToPath(import.meta.url)`), embed it as a string for the compiled
binary, and make a missing highlight stylesheet a hard error when
`--highlight` is requested.

Acceptance check: in a directory with no `src/`,
`legal-md contract.md --html --highlight && grep -q 'imported-value' <(sed -n '/<style>/,/<\/style>/p' contract.HIGHLIGHT.html)`
fails today and passes once fixed.

### P8 - High - Compiled binary hangs on `--docx` (CONFIRMED on a local build)

Location: command sequence; artifact built by `package.json:44`
(`build:binary`).

Reproduce:

```bash
cd $S/ws12 && cp $S/ws1/contract.md .
$S/checkout/dist/bin/legal-md contract.md d2.docx --docx --debug </dev/null
```

Observed: prints `[info] Processing file: contract.md` and then nothing; still
running after 60 s at 0.0 % CPU; killed with SIGTERM (exit 143); no `.docx`
written. Markdown, HTML and PDF work in the same binary, and the Node CLI
produces the DOCX in under a second. The repository's own e2e suite shows the
same thing (`[binary] generates a DOCX file` and
`[binary] writes DOCX to file when --stdin is used` time out at 12 s), but CI
never sees it because the test job has no bun and falls back to the Node CLI
(`tests/e2e/cli-target-command.ts:20-32`).

Caveat: this is the binary this snapshot builds on macOS arm64 with bun 1.4.4,
not the artifact attached to the GitHub release (cross-compiled on Ubuntu);
the released binary was not downloaded (BLOCKED).

Who is stranded: Homebrew and install-script users are told `--docx` works;
the command never returns, prints nothing, and blocks a CI job until its
global timeout.

Direction: find the import that never settles under `bun build --compile`
(DOCX generation is reached through dynamic `import()` in
`format-generator.ts:440-441`), make it static or bundle-safe, install bun in
the CI test job so the `[binary]` variants run, and add a smoke test of the
released artifact before the Homebrew formula is bumped.

Acceptance check: `npm run build:binary && ./dist/bin/legal-md contract.md out.docx --docx && test -s out.docx`
never completes today and passes within a few seconds once fixed.

### P9 - High - README's first install command fails (CONFIRMED)

Location: `README.md:38` (`npx legal-md contract.md output.md` under "Run
without installing globally") and `docs/getting_started.md:402`
(`npx legal-markdown-js input.md output.md`).

Reproduce: `npm view legal-md name version` returns
`npm error 404 ... 'legal-md@*' could not be found`;
`cd $S/proj && npx --no-install legal-markdown-js --help` returns
`npm error could not determine executable to run` (the package exposes three
bins, none named after the package).

Who is stranded: a first-time user copies the first command in the README and
gets an npm 404 with no pointer to the real package name. The unclaimed
`legal-md` name also means that command would run whatever anyone publishes
there (cross-reference: security audit, dependency confusion).

Direction: change both to `npx -p legal-markdown-js legal-md ...` (or
`npx legal-markdown-js@latest` after adding a bin named `legal-markdown-js`),
and consider registering the `legal-md` package name as an alias.

Acceptance check: in an empty directory, the exact command printed in the
README's "Run without installing globally" block exits 0 and writes
`output.md`. Fails today with npm 404.

### P10 - High - Troubleshooting, validation and batch journeys do not exist (CONFIRMED)

Location: `docs/reference/troubleshooting.md:35-57, 101-104, 157-188, 399-407`,
`docs/advanced/error-handling.md:324-327, 731-740`,
`docs/advanced/batch-processing.md:55-61`,
`docs/processing/performance.md:623-632`, `docs/advanced/best-practices.md:311-398`.

A census of every `legal-md` invocation under `docs/` found about 100 distinct
flags that the CLI does not define, among them `--validate`, `--health-check`,
`--diagnostics`, `--verbose`, `--log-level`, `--list-fields`,
`--validate-yaml`, `--debug-imports`, `--check-pdf-deps`, `--safe-mode`,
`--no-field-tracking`, `--batch`, `--concurrency`, `--config-path`, plus the
`legal-md batch` subcommand. `llms.txt` additionally tells agents the CLI
"supports batch ... workflows".

Reproduce:

```bash
cd $S/ws4
legal-md --validate contracts/a.md; echo $?     # error: unknown option '--validate', 1
legal-md --health-check; echo $?                # unknown option, 1
legal-md --diagnostics; echo $?                 # unknown option, 1
legal-md --verbose contracts/a.md; echo $?      # unknown option, 1
legal-md batch ./contracts --output ./processed --recursive; echo $?   # unknown option '--output', 1
```

Who is stranded: exactly the user who is already stuck. The troubleshooting
guide's "First Steps Checklist" fails at step 3, the "Quick Health Check" at
step 1, and every recovery recipe after that is an unknown-option error. There
is no preflight or doctor command at all, and directory batch processing is
reachable only by writing a Node script around `processBatch`.

Direction: delete or rewrite those sections against the real flag list
(`tests/e2e/cli-flag-manifest.ts` already enumerates it and could gate the
docs); then decide which promised commands are worth building, in order:
`legal-md doctor` (Node version, config sources, PDF backends), `--strict` /
`validate` (see P5), `legal-md batch`.

Acceptance check: a docs lint that extracts every `legal-md` invocation from
`docs/**/*.md`, `README.md` and `llms.txt` and runs each option through the
CLI's option table reports zero unknown options; it reports about 100 today.

### P11 - High - Default `--archive-source` renames the source in place (CONFIRMED)

Location: `src/config/schema.ts:60` (`archive: '.'`) used by
`src/cli/service.ts:547-550`; documented as "default directory (from
ARCHIVE_DIR env var or 'processed')" at `docs/cli_reference.md:332-333` and
`archive: processed` at `docs/advanced/configuration.md:56`.

Reproduce:

```bash
cd $S/ws8 && cp $S/ws1/contract.md input.md && printf '# Static\n\nNo processing here.\n' > static.md
legal-md input.md --archive-source </dev/null; ls
legal-md static.md --archive-source </dev/null; ls
legal-md static_1.md --archive-source </dev/null; ls
legal-md input.md --archive-source </dev/null; echo $?
```

Observed: `input.md` disappears and `input.ORIGINAL.md` plus
`input.PROCESSED.md` appear in the same directory; `static.md` becomes
`static_1.md`, then `static_1_1.md`; the re-run on `input.md` exits 1 "File not
found". No `processed/` directory is ever created.

Who is stranded: the first archiving example in the CLI reference moves
nothing anywhere; it renames the user's source beside itself. Any Makefile,
loop or agent that addresses the document by name fails on the next run, and
the suggested fix in the error (`legal-md config set paths.input .`) is
unrelated. Content is preserved, so this is a broken journey rather than data
loss.

Direction: make the built-in default `processed` (matching both docs), or
refuse to archive when the archive directory resolves to the source's own
directory; print the destination on stderr without `--debug`.

Acceptance check: `legal-md input.md --archive-source && test -f processed/input.ORIGINAL.md && test ! -e input.ORIGINAL.md`
fails today and passes once fixed.

### P12 - Medium - `--version` reports the wrong version (CONFIRMED)

Location: `src/cli/utils/version.ts:31-46`: `__dirname` throws in ESM, the
fallback reads `process.cwd()/package.json`, the last resort is the literal
`'0.1.0'`.

Reproduce: `cd $S/ws1 && legal-md --version` prints `0.1.0`;
`cd $S/proj && legal-md --version` prints `1.0.0` (the consumer project's own
version); `cd $S/ws5 && legal-md --version` prints `9.9.9`; the compiled binary
prints `0.1.0`. Only running from the repo root prints `4.3.0`. Also
`legal-md -v` (documented at `docs/cli_reference.md:55`) is an unknown option;
the real alias is `-V`.

Stranded: bug reports, the troubleshooting guide's step 1, the Homebrew
formula test, and any agent gating on a minimum version all read a wrong
number. Direction: inline the version at build time (the build already
generates `src/generated/llms-txt.ts`; do the same for the version) and accept
`-v`.

### P13 - Medium - `legal-md ui` / `legal-md playground` fail under npm (CONFIRMED)

Location: `package.json:204-205` (bin points at `dist/cli/index.js`, not the
router `dist/cli/main.js`), help text at `src/cli/index.ts:758-764`,
`README.md:171, 181`.

Reproduce: `legal-md ui; echo $?` and `legal-md playground; echo $?` both print
"File not found: ui" / "playground" and exit 1, while `legal-md --help` from
the same install lists them under "Subcommands". `legal-md-ui` and
`legal-md-playground` work (the latter served HTTP 200 on port 7963 and
stopped cleanly on SIGINT).

Stranded: users following `--help` itself. Direction: point the `legal-md` bin
at `dist/cli/main.js`, or register `ui` and `playground` as commander
subcommands in `index.ts`.

### P14 - Medium - `legal-md init` cannot run without a TTY and exits 0 (CONFIRMED)

Location: `src/cli/index.ts:241-332` (no try/catch, no flags other than
`--global`).

Reproduce: `cd $S/ws4 && legal-md init </dev/null; echo $?` prints the first
prompt, an uncaught `ExitPromptError: User force closed the prompt with 0 null`
stack trace, and exit status 0; no file is written. `legal-md init --global`
behaves the same. `legal-md-ui </dev/null` prints "Goodbye" and exits 0.

Stranded: a CI job or agent running the documented quick start
(`docs/advanced/configuration.md:13-16`) believes configuration was created.
The working non-interactive path, `legal-md config set <key> <value>`, exists
but is not presented as the alternative. Direction: detect
`!process.stdin.isTTY`, exit non-zero with a one-line hint pointing at
`config set`, and add `init --yes` (write defaults) plus `--set key=value`.

### P15 - Medium - Config writes can be silently ineffective (CONFIRMED)

Location: `src/cli/index.ts:188-190, 349-351, 425-437`,
`src/config/index.ts:137-152`.

Reproduce:

```bash
cd $S/ws5 && printf '{"name":"x","version":"9.9.9","legalmd":{"pdf":{"format":"A4"},"paths":{"output":"out"}}}' > package.json
legal-md config set pdf.format Letter; legal-md config get pdf.format   # "Updated ... .legalmdrc.yaml", then A4
legal-md config show | head -5                                           # Project: .legalmdrc.yaml (active)
cd $S/ws6 && printf 'pdf:\n  format: Letter\n' > .legalmdrc.yaml && mkdir -p child && cd child
legal-md config get pdf.format                                           # A4
cd $S/ws4 && legal-md config set bogus.key 5; echo $?                    # 0, written
```

Four separate defects: (a) `config set` always writes `.legalmdrc.yaml`, but
`package.json` and `.legalmdrc` win the first-match search, so the write is
acknowledged and ignored; (b) `config show` skips `package.json` when naming
the active source and reports the losing file as "(active)"; (c) the docs say
the search walks "the current directory upward"
(`docs/advanced/configuration.md:32`) but cosmiconfig is created without a
search strategy and only the cwd is consulted, so running from a subdirectory
drops the project config; (d) unknown keys are stored with exit 0, so a typo
such as `path.output` never takes effect and never errors.

Stranded: `ConfigShadowed` is a state with no exit command. Direction: have
`config set` write to the file cosmiconfig actually resolved (or refuse and
name it), make `config show` print `projectResult.filepath`, set
`searchStrategy: 'project'` or fix the doc, and reject keys absent from
`DEFAULT_CONFIG`.

### P16 - Medium - `force_commands --output-name` and helpers are ignored (CONFIRMED)

Location: `src/core/parsers/force-commands-parser.ts:379-381` stores
`options.output`; `src/cli/service.ts:369-370` never reads it. Documented at
`docs/cli_reference.md:441-486` ("full template variable resolution", "This
generates: `Contract_Acme_Corporation_20240101.pdf`").

Reproduce: in `$S/ws9`, a document with
`force_commands: --output-name Contract_{{client_name}}_{{formatDate effective_date "YYYYMMDD"}}.html --title "Agreement - {{client_name}}" --html --export-yaml`;
`legal-md fc.md` prints `Applied force commands: output, title, html, exportYaml`
and writes `fc.html`, exit 0. Only the interactive UI consumes
`forceCommands.output`. A non-existent `--css corporate.css` in
`force_commands` is also accepted without any warning.

Stranded: self-configuring documents, the feature's whole point, produce a
file under a different name than the document declares, so downstream steps
look for a file that is not there. Direction: honor `output` in
`CliService`, evaluate helper expressions or reject them loudly, and warn on a
missing CSS file.

### P17 - Medium - Documented flags and formats that are silent no-ops (CONFIRMED)

Location: `src/cli/service.ts:212-233` (`noIndent: false` hard-coded at `:223`
and `:294`; `autoPopulateHeaders` handled only in `processContent`, `:277-281`);
no reStructuredText or LaTeX converter is wired into the CLI path.

Reproduce in `$S/ws3`:
`legal-md --headers contract.md hdr.md` is byte-identical to a normal run
(the same flag over `--stdin` does emit the populated YAML);
`legal-md contract.md --no-indent --stdout` is byte-identical to the run
without the flag (`##   1. Payment` keeps its indentation);
`legal-md in.tex tex.md` copies the LaTeX source through unchanged and prints
"Successfully processed". All exit 0. Docs: `docs/cli_reference.md:106, 630`,
`docs/getting_started.md:351-367`.

Stranded: the user gets success and unchanged output and cannot tell a
misused flag from a bug. Direction: wire `--headers` and `--no-indent` into
`processFile`, and either implement or remove the `.rst`/`.tex` claims,
failing with a clear message on unsupported extensions.

### P18 - Medium - `npm test` builds a binary and rewrites tracked source (CONFIRMED)

Location: `tests/e2e/cli-target-command.ts:20-32, 42-52` runs
`npm run -s build:binary` whenever bun is on PATH and `dist/bin/legal-md` is
missing or older than `dist/cli/index.js`; `package.json:44` chains
`build:embed-web` (overwrites `src/cli/playground/embedded-assets.ts`),
`bun build --compile`, then `git checkout src/cli/playground/embedded-assets.ts`.

Reproduce: in `$S/checkout` (export, no `.git`) after `npm run build`, run
`npx vitest run`. Afterwards `dist/bin/legal-md` exists (109,502,690 bytes) and
`src/cli/playground/embedded-assets.ts` has grown from a 6-line stub to
4,786,854 bytes. The e2e suite ran without `E2E_TESTS=1`.

Consequences: in a git checkout the chain ends with a `git checkout` of that
file from inside the test run, silently discarding any uncommitted edit to it;
if `bun build` fails, or in a tarball/export without `.git`, the 4.7 MB file
stays and the next `npm run build` / `npm pack` ships the playground embedded
in `dist/cli/playground/embedded-assets.js`; `format:check` then fails on it.
The test outcome also differs by machine: with bun the `[binary]` variants run
(and fail, P8), without bun they quietly test the Node CLI twice.

Direction: never build inside test collection; generate the embed into an
untracked path (for example `dist/.embed/`) selected by a build-time define so
no tracked file is rewritten and no `git checkout` is needed; gate `[binary]`
tests behind an explicit env var and provide bun in CI.

### P19 - Medium - The documented contributor path does not reach green (CONFIRMED)

Reproduce in `$S/checkout`:

- `npm run build` exits 0 but rewrites tracked `src/generated/llms-txt.ts`
  (`scripts/generate-llms-module.cjs` emits `JSON.stringify` double quotes; the
  committed file is Prettier-formatted with single quotes).
  `diff $S/pristine/src/generated/llms-txt.ts src/generated/llms-txt.ts`
  differs, and `npm run format:check` then exits 1. CI passes only because it
  runs `format:check` before `build` (`.github/workflows/ci.yml:59-63`); the
  documented local order in `docs/development/scripts-reference.md`
  ("CI/CD Simulation") happens to match, but `npm run validate` followed by any
  format check does not.
- `npm run commit` exits 127 (`sh: cz: command not found`); commitizen is not a
  dependency (`package.json:53`), yet the release docs present it as the commit
  path.
- `npx vitest run` exits 1 on a machine without WeasyPrint (2 failures); the
  README lists WeasyPrint as required only for `test:e2e` and `test:ci`.
  `npm run validate` therefore cannot pass.
- `docs/development/scripts-reference.md` still documents Jest flags
  (`--testNamePattern`, `--clearCache`, `npx jest --showConfig`), `ts-node`,
  and a `--metadata` CLI option, none of which exist.

Stranded: a new contributor following the docs ends with a dirty tree, a red
test run and a missing commit command, with no document that says which of
these are expected. Direction: make the generator emit Prettier-stable output
(or untrack the file), add commitizen or drop the script, skip WeasyPrint
tests when the backend is absent (as `[binary]` already falls back), and
refresh the scripts reference.

### P20 - Medium - No version stamp or migration for persisted config (CONFIRMED)

Location: `src/config/schema.ts` (no `version` key),
`src/config/index.ts:18-25, 141`.

Persisted state is limited to config files, and three generations coexist with
nothing connecting them: `~/.legalmd` and `legal-markdown.config.js`
(`docs/getting_started.md:298-337`, still presented as current),
`~/.config/legal-markdown-js/.env` (`scripts/install-from-npm-osx.sh:262`,
`src/cli/interactive/utils/installation-detector.ts:80`), and the current
`~/.config/legal-md/config.yaml` / `.legalmdrc*`.

Reproduce: in `$S/ws13` create `legal-markdown.config.js` and `~/.legalmd`
exactly as the getting-started guide shows; `legal-md config show` reports
"Using defaults only" with exit 0. `validateConfig` also drops every unknown
key silently, so a file written for an older or newer shape loads without a
word.

Stranded: users who configured an earlier release, or who follow the current
getting-started page, have settings that are never applied and no signal why.
Direction: add `version: 1` to the written config, warn once when a legacy
file is present (and offer `legal-md config migrate`), warn on unknown keys,
and remove the legacy formats from the guide.

### P21 - Medium - `install.sh` cannot install on a default macOS (PLAUSIBLE)

Location: `scripts/install.sh:6, 29-33`: downloads to `/tmp/legal-md` and
runs `mv` into `/usr/local/bin` under `set -e`, with no `sudo`, no existence
check and no fallback directory.

Evidence: on this machine `/usr/local/bin` is `drwxr-xr-x root wheel` and
`test -w /usr/local/bin` is false; on Apple Silicon Macs without Intel
Homebrew the directory often does not exist. The script itself was not run
(BLOCKED: it installs into a system path); the exact command would be
`curl -fsSL https://github.com/petalo/legal-markdown-js/releases/latest/download/install.sh | sh`.

Stranded: the README's third install path ends in `mv: ... Permission denied`
with no next step, and the fixed `/tmp/legal-md` name is shared between users.
Direction: use `mktemp`, install to `${INSTALL_DIR:-$HOME/.local/bin}` or
escalate with an explicit message, verify a published checksum, and print PATH
guidance.

### P22 - Low - `system-chrome` connector reports failure after writing the PDF (CONFIRMED on this machine)

Location: `src/extensions/generators/pdf-connectors/system-chrome-connector.ts:141-147`.

Reproduce: `legal-md contract.md --pdf --pdf-connector system-chrome; echo $?`
prints `System chrome print-to-pdf exited with code 2` with a stack trace and
exits 1, yet `contract.pdf` was rewritten (54,404 bytes). Running the same
Chrome 158 command line by hand prints "22185 bytes written to file" followed
by "Teardown watchdog expired" and exit 2. The root cause may be specific to
this Chrome build or this sandboxed session; the default `auto` path was
unaffected.

Direction: treat "output exists, is non-empty and newer than start" as success
with a warning, capture Chrome's stderr into the error, and add a timeout.

### P23 - Low - Temp artifacts accumulate in the working directory (CONFIRMED)

Location: `src/extensions/generators/pdf-generator.ts:764-767, 980-982`
(cleanup only at `:929, :1135`).

Reproduce: any `legal-md x.md --pdf` leaves an empty `.temp/` in the cwd;
`legal-md c.md --pdf --highlight` interrupted with SIGINT after 0.9 s (exit
130) or SIGKILL (exit 137) leaves `.temp/temp-<ms>.html` holding the fully
rendered document. A later successful run does not remove the orphans, and no
command or doc mentions the directory. The repo's `.gitignore` happens to
cover `*.temp`; user projects do not.

Direction: same fix as P1 (OS temp dir with `finally` cleanup), plus removing
the directory when empty.

### P24 - Low - Binary and Homebrew publication hinge on an event that may never fire (PLAUSIBLE)

Location: `.github/workflows/release.yml:7-8, 30, 78, 83-86`.

`upload-packages` runs only on `release: created`. The release is created by
`semantic-release` using `secrets.RELEASE_TOKEN || secrets.GITHUB_TOKEN`;
GitHub does not start workflows from events caused by `GITHUB_TOKEN`, so if
`RELEASE_TOKEN` is ever absent or expired the npm publish succeeds while the
zips, macOS binaries, `install.sh` asset and Homebrew bump silently do not
happen, and `releases/latest/download/install.sh` starts returning 404 for the
new "latest". Not verifiable from the repo (secrets and run history are
external). Related drift: `docs/development/release-instructions.md` says the
job runs "when a tag is created", and
`docs/development/release-process.md:324-326` lists required checks
`Test (Node 16/18/20)` while CI runs Node 20 and 22.

Direction: chain the upload job with `needs: release` and a
`new_release_published` output (or `workflow_run`), and fail the release when
assets are missing.

## 6. Missing-process backlog

Ordered by unblocking value.

1. Safe output writing: unique temp paths, never unlink or overwrite a path
   the user did not name, refuse input == output (P1, P2, P3, P23).
2. `--strict` / `legal-md validate <file>`: non-zero exit plus a machine-readable
   summary of unresolved fields, failed imports, dangling references and YAML
   errors (P5, P10).
3. A real exit-code contract and one-line parseable errors, optionally
   `--json` status on stdout (P4).
4. Consistent output-path resolution for all formats (P6).
5. Package-relative asset resolution for the highlight stylesheet and the
   version string, with a test that runs the packed tarball from a foreign
   directory (P7, P12).
6. Binary parity: bun in CI, `[binary]` e2e variants mandatory, smoke test of
   release artifacts before the Homebrew bump (P8, P24).
7. Corrected install commands in README and getting-started; `legal-md` bin
   routed through `main.js` (P9, P13).
8. `legal-md doctor`: Node version, config sources actually loaded, PDF
   backend availability, write access (P10, P15).
9. `legal-md batch <dir> --output <dir>` wrapping `processBatch`, or removal of
   the CLI claims (P10).
10. Non-interactive `init` (`--yes`, `--set`) and TTY detection (P14).
11. `config set` that targets the resolved file, key validation, config
    `version` field and legacy-file warning (P15, P20).
12. Archive default of `processed/` and a restore path, even if only
    documented as `mv` (P11).
13. `--output-name` honored by the CLI (P16); `--headers` and `--no-indent`
    honored for file input (P17).
14. Docs lint that checks every documented `legal-md` flag against the CLI
    (P10, P19).
15. Contributor hygiene: tests that do not build or touch tracked files,
    Prettier-stable generated module, working `npm run commit` (P18, P19).

## 7. What held up

- Markdown, HTML, DOCX and PDF (auto connector) generation from the packed
  tarball: correct output, exit 0, re-runs overwrite idempotently.
- `--stdin` guards: binary formats with `--stdout` and formatted output without
  a path are rejected with clear messages and exit 1; the stdin temp file in
  the OS temp dir is cleaned up.
- `--archive-source <dir>` with an explicit directory: correct dual or single
  archiving, conflict renaming on the second call (`_1`), source left in place
  when PDF generation fails first.
- `config get`, `config set` (same key twice is idempotent), global plus
  project merge, invalid enum values rejected without touching the file.
- Corrupt `.legalmdrc.yaml`: processing stops with exit 1 and an error naming
  the file, line and column; `--help` and `--llms-txt` still work.
- Missing input file: the error names the resolved path and the configured
  input directory.
- Explicitly requested but unavailable PDF backend: exit 1 with install hints.
- `legal-md-playground`: serves the bundled app, picks the port, stops cleanly
  on SIGINT with no orphaned server process.
- Interrupted PDF run: no partial PDF is left, and the next run succeeds.
- ESM and CJS entry points both load; `processBatch` is exported as documented.
- `npm ci --ignore-scripts`, `npm run build`, `typecheck`, `lint`,
  `test:settings`, `publint` all pass on the export; 3476 of 3480 executed
  tests pass.

## 8. Open questions

1. Is markdown-mode exit 0 on invalid YAML and unresolved fields a deliberate
   Ruby-compatibility choice? If so, is an opt-in `--strict` acceptable, and
   should `processing.validationMode: strict` imply it?
2. Is `paths.archive: '.'` intentional, with the docs wrong, or should the
   default be `processed`?
3. Are concurrent invocations in one directory meant to be supported? The docs
   recommend parallelism, so this audit assumed yes.
4. Do the released macOS binaries (cross-compiled on Ubuntu) hang on `--docx`
   like the local build? Not tested.
5. Is `RELEASE_TOKEN` configured, and has `upload-packages` run for 4.3.0?
6. Should the `legal-md` npm name be registered to protect `npx legal-md`?
7. Were `~/.legalmd`, `legal-markdown.config.js` and
   `~/.config/legal-markdown-js/.env` ever shipped formats that need a
   migration, or only documentation leftovers?
8. Is the consumer-side `postinstall` (which finds no nested Puppeteer and does
   nothing, while a repo checkout on macOS always downloads Chrome) still
   wanted? It was not exercised.

Assumptions taken without a user to ask (spec defaults): severity follows the
spec's scale literally, so the three findings involving irreversible loss or
silently wrong exported content are Critical even though each needs a specific
flag combination or concurrency; the locally built binary is treated as
representative of the binary distribution for P8, with the caveat stated
there.
