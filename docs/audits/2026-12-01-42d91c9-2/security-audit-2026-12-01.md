# Security and supply-chain audit - legal-markdown-js (second pass)

- Date: 2026-12-01
- Snapshot: `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52` (short `42d91c9`), branch `diegomarino/audit-dic-2026`, clean tree apart from untracked `docs/audits/`
- Package: `legal-markdown-js` 4.3.0 (MIT)
- Scope: system-level exposure (secrets, authn/authz, input-trust coverage, dependencies, CI/CD, data handling, licenses).
- Prior report: `docs/audits/2026-12-01-42d91c9/security-audit-2026-12-01.md` (S1-S12). This report supersedes it. It is the same snapshot, so every prior finding is UNRESOLVED; section 5 says what changed in each. S1-S12 keep their IDs. New findings start at S13, so the table is ordered by ID, not strictly by severity.
- What is different in this pass: all of `src/` was read in full (see section 4 for who read what), and claims were exercised against a private build. Evidence that comes from running the code says "by execution"; evidence from reading says "by reading".

**One thing went wrong during testing and the maintainer should know before reading on.** Launching the installed Google Chrome for the PDF checks caused Chrome's bundled `GoogleUpdater --install` to run and write inside the real `~/Library/Application Support/Google/GoogleUpdater/` (not the throwaway HOME). Details and what I did about it are in section 4, "Side effect outside the scratch directory". I stopped launching Chrome once I saw it, so the Chrome-rendering half of S2 is still unverified.

## 1. Summary table

| ID | Severity | Category | Issue | Evidence |
| --- | --- | --- | --- | --- |
| S1 | High | Input trust | A document can read any file, embed any file or URL in a DOCX, overwrite JSON/YAML files at a path it chooses and switch output formats on; `docs/reference/security.md` lists controls that do not exist | CONFIRMED |
| S2 | High | Input trust | Document HTML and scripts reach the output HTML unsanitized (even from fenced code blocks and metadata) and are then rendered by headless Chrome with the sandbox off | PLAUSIBLE |
| S3 | Medium | Supply chain | Release jobs expose publishing credentials to all dependency code and run third-party actions pinned to mutable tags | CONFIRMED |
| S4 | Medium | Supply chain | Release binaries and `install.sh` are distributed with no signature, checksum or provenance a user can verify | CONFIRMED |
| S5 | Medium | Supply chain | Lockfile is nine months stale: 22 advisories in the production tree, including `handlebars` and `js-yaml` on the core path and in shipped bundles | CONFIRMED |
| S6 | Medium | Data handling | Document content is written to predictable temp paths with default permissions; renderer processes have no timeout | CONFIRMED |
| S7 | Medium | Supply chain | Published `postinstall` runs `apt-get` and a browser download on consumers' machines; PDF generation can run `npx puppeteer` at run time | CONFIRMED |
| S8 | Low | Supply chain | CI security gate is ineffective and workflow token permissions are broader than the jobs need | CONFIRMED |
| S9 | Low | AuthN/AuthZ | Playground servers listen on all interfaces with no access control; one request (`GET /%00`) crashes the filesystem-mode server | CONFIRMED |
| S10 | Low | Data handling | The "self-contained" playground loads fonts from Google on every start; the default stylesheet points the logo at a third-party host | CONFIRMED |
| S11 | Low | Supply chain | Web-UI and dev-tool packages are production dependencies; the whole `scripts/` directory, including developer tools and local paths, is published | CONFIRMED |
| S12 | Low | Process | No `SECURITY.md` or private reporting channel; the security doc lists placeholder contacts | CONFIRMED |
| S13 | High | Input trust | An imported file's frontmatter can write to `Object.prototype`; in a long-lived process this makes later, unrelated documents write their metadata to a path the fragment chose | CONFIRMED |
| S14 | Medium | Data handling | Process-global tracking state: two documents processed concurrently receive each other's field names and values | CONFIRMED |
| S15 | Medium | Input trust | No resource limits: a 73-byte document keeps the processor busy for 30 s (exponential regex), and a 40-byte one allocates about 490 MB | CONFIRMED |
| S16 | Medium | Input trust | Running `legal-md` in a directory executes that directory's `legalmd.config.js`; its `.legalmdrc.yaml` redirects style and image lookups | CONFIRMED |

Counts: 3 High, 6 Medium, 7 Low. Evidence: 15 CONFIRMED, 1 PLAUSIBLE. No Critical findings. No committed secrets.

Claims from the first pass or from my own reading that did **not** survive execution (kept here so nobody re-reports them):

- Playground crash through a request target such as `__proto__`: NOT REPRODUCED (see S9).
- `force_commands --output-name` choosing the output file in the CLI: NOT REPRODUCED (see S1).
- Metadata *values* (as opposed to document body HTML) becoming live HTML: NOT REPRODUCED (see S2).
- An imported file overriding header formats through `level-1`: NOT REPRODUCED (see S13).
- The prototype-pollution write inside a single CLI run: NOT REPRODUCED; it needs a process that handles more than one document (see S13).

## 2. Threat model

### Assets

| Asset | Why it matters | Evidence |
| --- | --- | --- |
| npm publish right for `legal-markdown-js` (`NPM_TOKEN`) | Every consumer runs the published code and its `postinstall` | CONFIRMED by reading - `.github/workflows/release.yml:79` |
| `RELEASE_TOKEN` (falls back to `GITHUB_TOKEN`) with `contents: write` | Can push to `main`, create tags and releases | CONFIRMED by reading - `release.yml:30`, `:78` |
| `HOMEBREW_TAP_TOKEN` | Controls what `brew install legal-md` delivers | CONFIRMED by reading - `release.yml:193-199` |
| Release assets (`legal-md-macos-*`, `install.sh`) | Executed directly by users | CONFIRMED by reading - `release.yml:159-189`, `README.md:71` |
| GitHub Pages site (hosted playground) | Public origin on the owner's `github.io` host | CONFIRMED by reading - `.github/workflows/pages.yml` |
| Operator's filesystem and network position | The tool reads, writes and fetches with the operator's privileges | CONFIRMED by execution - S1 |
| Document content (contracts, party data) | Passes through temp files, outputs and, in library use, shared process state | CONFIRMED by execution - S13, S14 |
| Process integrity of a host application that embeds the library | `Object.prototype` and module singletons are shared by every request | CONFIRMED by execution - S13, S14 |

### Surfaces

| Surface | Entry point | Validation that exists |
| --- | --- | --- |
| Markdown body | `src/cli/service.ts:190`, `processLegalMarkdown` | None for raw HTML; the code-block renderer also emits its text unescaped (`src/extensions/generators/html-generator.ts:96-101`) |
| Markdown image syntax | `src/extensions/generators/docx/html-to-docx.ts:340-373` | None: absolute paths, relative escapes and `http(s)` URLs are read or fetched |
| YAML frontmatter of the main document | `src/core/parsers/yaml-parser.ts:186` | Size (1 MB), depth (20), alias (100) limits; safe schema |
| YAML frontmatter of imported files | `src/plugins/remark/imports.ts:470`, merged at `:575` | Reserved-field filter on whole top-level key names only (`src/core/utils/reserved-fields-filter.ts:143-150`); dotted keys pass (S13) |
| `force_commands` | `src/core/parsers/force-commands-parser.ts:114` | `css` and `outputPath` reject `..` and a leading `/` (`:330-339`) |
| `meta-yaml-output`, `meta-json-output`, `meta-output-path` | `src/core/exporters/metadata-exporter.ts:90-92` | None on the main document |
| `@import`, `@include` | `src/plugins/remark/imports.ts:445`, `src/plugins/remark/mixins.ts:323` | `@import`: depth and cycle checks, no containment. `@include`: name pattern only, confined to the base directory |
| CSS chosen by the document | `force_commands --css` -> `src/cli/service.ts:378-385` | Path check above; content is inlined raw into `<style>` and its `--logo-filename` URL is fetched |
| CLI arguments, stdin, environment | `src/cli/index.ts`, `src/config/index.ts:58-110` | Operator-controlled, trusted |
| Config files in the working directory | `src/config/index.ts:18-25`, `:151` | `legalmd.config.js` / `.ts` are executed (S16) |
| Local HTTP (playground) | `src/cli/playground/index.ts:182-184`, `scripts/web-serve.cjs:75-76` | Path containment in filesystem mode; no bind address, no auth |
| Library API | `src/index.ts` exports | Same as CLI; `force_commands` in content is honoured by `processLegalMarkdown` itself (`src/extensions/remark/legal-markdown-processor.ts:726-730`) |
| npm lifecycle scripts | `package.json:25` | None |
| CI triggers | `push`, `pull_request`, `release: created`, `workflow_dispatch` | No `pull_request_target`; no untrusted event text in `run:` blocks |

### Actors

| Actor | Reaches |
| --- | --- |
| Document author (counterparty, template vendor, end user of a service that wraps the library) | Body, frontmatter, images, `force_commands`. `docs/architecture/13_security.md:11` says the tool "processes untrusted markdown/YAML supplied by authors" |
| Author of an imported fragment (clause library, shared template) | Fragment body and frontmatter; the code treats this tier as less trusted than the main document (reserved-field filter) |
| Supplier of a directory the operator works in (a document bundle, a cloned repository) | Config files in the working directory (S16) |
| Operator | CLI arguments, environment, output paths |
| Another tenant of the same process, when the library is embedded in a service | Shared `Object.prototype` and singletons (S13, S14) |
| Other local user on a shared host | Shared temp directories, `/tmp/legal-md` during install |
| Network peer on the same LAN; any web page open in the operator's browser | Playground port 7891-7900 |
| Outside contributor (fork pull request) | `ci.yml` only, read-only token, no secrets |
| Maintainer or collaborator with write access | `main`, releases, workflows |
| Upstream package or action maintainer | Code executed in CI, in release jobs and on consumers' machines |

### Trust boundaries

1. Document author -> operator's process. Declared untrusted in the project's own doc, treated as trusted in code (S1, S2, S15). CONFIRMED by execution for S1 and S15.
2. Imported fragment -> main document. The code enforces this boundary and it can be bypassed (S13). CONFIRMED by execution.
3. One document -> the next document in the same process (S13, S14). CONFIRMED by execution.
4. Working directory -> operator's process (S16). CONFIRMED by execution.
5. Registry and action code -> release job with publish credentials (S3). CONFIRMED by reading.
6. Release pipeline -> end users' machines (S4). CONFIRMED by reading.
7. Published package -> consumer's host at install time (S7). CONFIRMED by reading.
8. Process -> shared temp directory (S6). CONFIRMED by reading, partly by execution.
9. Loopback service -> LAN (S9). CONFIRMED by execution for the bind address.

Assumption recorded (no user was available): I take the project's statement that documents may be untrusted at face value. If the maintainer's position is "documents are always written by the operator", S1, S2 and S15 drop to Medium and their fix is a documentation change. S13 and S14 do not depend on that assumption: they cross from one document to another.

## 3. AuthN/AuthZ matrix

The tool has no accounts, sessions or roles. The matrix covers every operation with a privilege dimension.

| Operation | Actor | Enforcement point |
| --- | --- | --- |
| Read input, write output | Operator | OS permissions only (by design) |
| Read arbitrary file through `@import` | Document author | MISSING - `src/plugins/remark/imports.ts:445-460` |
| Embed arbitrary file, or fetch arbitrary URL, as a DOCX image | Document author | MISSING - `src/extensions/generators/docx/html-to-docx.ts:355-370` |
| Write metadata export to a chosen path | Document author | MISSING - `src/core/exporters/metadata-exporter.ts:96-133` |
| Same, from an imported file | Fragment author | Enforced for plain keys (`reserved-fields-filter.ts:52-54`); bypassed through `Object.prototype` in a multi-document process (S13) |
| Turn on export, PDF, HTML, DOCX, debug; pick a CSS file | Document author | Partial - `force-commands-parser.ts:319-345` |
| Override protected flags (`stdin`, `no-imports`, ...) | Document author | Enforced - `force-commands-parser.ts:72-83`, `:324` |
| Set process-wide defaults for later documents | Fragment author | MISSING - `src/core/utils/object-flattener.ts:277-297` |
| Read another document's field values | Concurrent caller | MISSING - `src/extensions/tracking/field-tracker.ts:329` |
| Execute JS config from the working directory | Whoever supplies the directory | MISSING - `src/config/index.ts:23-24` |
| HTTP GET on the playground | Any network peer | MISSING - `src/cli/playground/index.ts:184`, `scripts/web-serve.cjs:75` |
| Path containment for playground static files | Any network peer | Enforced in filesystem mode - `src/cli/playground/index.ts:101-111` (tested) |
| Run CI on a pull request | Outside contributor | Enforced by GitHub: `pull_request`, read-only token, no secrets - `ci.yml:6` |
| Publish to npm | Push to `main` | Branch settings (not visible) plus `NPM_TOKEN`; no environment gate - `release.yml:20-80` |
| Upload release assets, push to Homebrew tap | Anyone who can create a release | Repository write access only - `release.yml:83-221` |
| Deploy Pages | Push to `main` or manual dispatch | `github-pages` environment - `pages.yml:60-62` |

## 4. Coverage accounting

- Snapshot: commit `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52`. Tree clean apart from untracked `docs/audits/`. This audit wrote two files in the worktree: this report and its sidecar. Nothing was committed, staged or stashed.
- Platform: Darwin 27.0.0 (arm64), Node v24.21.0, npm 11.19.0, Google Chrome 158.0.8127.88 (installed), python3 present, `weasyprint` and `pdftotext` absent.

### Exclusion required by the maintainer

The contents of `tests/` and the sample documents under `examples/` were not read. No file under either was opened in this pass. The other reports in `docs/audits/2026-12-01-42d91c9/` (codebase, docs, process, ux, fixes-backlog) were not read, to keep the audit types independent; only the first-pass security report and its sidecar were.

### What was read

All 161 tracked files under `src/` (about 1.15 MB) were read in full, split three ways. I am stating the split because a finding that rests on a file I did not read myself is weaker than one that rests on a file I did.

| Reader | Files |
| --- | --- |
| Lead auditor (me), in full | `src/extensions/generators/` (`pdf-generator.ts`, `html-generator.ts`, `docx-generator.ts`, `docx/html-to-docx.ts`, `pdf-templates.ts`, `index.ts`, all of `pdf-connectors/`), `src/plugins/remark/imports.ts`, `src/core/parsers/` (both), `src/core/exporters/metadata-exporter.ts`, `src/core/utils/reserved-fields-filter.ts`, `frontmatter-merger.ts`, `src/core/pipeline/format-generator.ts`, `context-builder.ts`, `src/extensions/remark/legal-markdown-processor.ts`, `src/extensions/handlebars-engine.ts`, `src/extensions/batch-processor.ts`, `src/index.ts`, `src/cli/index.ts`, `service.ts`, `main.ts`, `playground/index.ts`, `src/config/` (all three), `src/utils/file-system.ts`, `archive-manager.ts`; `scripts/web-serve.cjs`, `embed-web-assets.ts`, `install.sh`; `package.json` |
| Delegated reader 1 (a subagent with a written brief), in full | The rest of `src/plugins/remark/`, `src/extensions/ast-mixin-processor.ts`, `template-loops.ts`, `helpers/`, `tracking/`, `formatters/`, `utilities/`, `validators/`, `src/core/helpers/`, `processors/`, the rest of `pipeline/`, `core/utils/object-flattener.ts`, `template-variable-replacer.ts`, `core/yaml/`, `core/tracking/`, `src/constants/`, `src/errors/`, `src/types*` |
| Delegated reader 2, in full | All of `src/web/`, `src/browser-modern.ts`, `docx-browser.ts`, `docx/css-style-adapter.ts`, `src/cli/interactive/`, `src/cli/utils/version.ts`, the rest of `src/utils/`, `src/styles/`, `src/generated/llms-txt.ts` (code read, embedded text skimmed), `src/assets/README.md`; the other 18 files in `scripts/`; root config files, `.husky/`, `.releaserc.json`, `audit-ci.json`, `.github/dependabot.yml` |

How the delegated reads were used: their reports were treated as leads. Every lead that appears as a finding here was either run by me or checked by me against the cited lines. Of the leads I ran, four reproduced (S13, S14, S15, the `@include` read) and three did not (metadata values as live HTML, `level-1` override, and the first shape of the regex blow-up). Leads I did not run are marked "by reading, delegated" where they appear. Not re-read in this pass: `.github/workflows/*.yml`, `scripts/postinstall.cjs`, `package-lock.json`, `docs/`; S3, S4, S7, S8, S12 and the license section carry the first pass's evidence unchanged.

### What was executed

Everything ran in a private copy made with `git archive HEAD`, under `/private/tmp/claude-501/-Users-diego-orca-workspaces-legal-markdown-js-audit-dic-2026/74cf6d08-9744-48eb-ac32-f3e61eeaa561/scratchpad/security-pass2/` (`repo/`, `work/`, `home/`, `srv/`, `logs/`, `bin/`). That directory is left in place for inspection.

| Step | Command or method | Result |
| --- | --- | --- |
| Install | `npm ci --ignore-scripts` with `PUPPETEER_SKIP_DOWNLOAD=true`, throwaway `HOME` and npm cache | exit 0 |
| Build | `npm run build` (the project's script) | exit 0 |
| CLI under test | `node repo/dist/cli/index.js`, throwaway `HOME`, throwaway working directories | used for S1, S2 (HTML level), S13, S15, S16 |
| Library under test | `import ... from repo/dist/index.js` in small scripts | used for S1, S13, S14 |
| Loopback server | Node HTTP server on `127.0.0.1:48731` logging requests; stopped by PID | used for S1 (DOCX) |
| Playground handler | The exported `buildRequestHandler` behind my own server on `127.0.0.1`; `main()` was deliberately not called because it opens the default browser | used for S9 |
| `scripts/web-serve.cjs` | Run once with no Python on `PATH` (nothing listened); fallback handler extracted verbatim and run with the listen host forced to `127.0.0.1` | used for S9 |
| Chrome | Installed Chrome, launched 5 times through `--pdf-connector system-chrome` and twice directly, then stopped | see below |
| Advisory lookup | `npm audit --package-lock-only --omit=dev --json` | 22 (2 critical, 14 high, 5 moderate, 1 low) |

Never run: `scripts/postinstall.cjs`, `scripts/install.sh`, any release or publish command, any system package install, `npx puppeteer browsers install`, the Puppeteer connector, `pkill`/`killall`.

### Side effect outside the scratch directory

- What happened: each launch of `/Applications/Google Chrome.app` made Chrome start its bundled `GoogleUpdater --install`. The updater locates the home directory through the user database, not `$HOME`, so the throwaway `HOME` did not contain it. I saw this in Chrome's stderr on the seventh launch.
- What it changed, as far as a listing shows: inside `/Users/diego/Library/Application Support/Google/GoogleUpdater/`, the directory `157.0.8089.0/` (and `GoogleUpdater.app/Contents` in it) has a modification time of 13:03, and `updater.log` and `updater_history.jsonl` were appended to at 13:04. The top-level directory's own modification time is 12:05 and `Current` still points to `159.0.8140.0` (24 Nov), so my launches did not add or remove a top-level entry or change the active updater version. I listed names and times only and read no file contents.
- What I did: stopped launching Chrome. Confirmed no updater process was left running. Did not modify or delete anything in that directory, because I cannot tell which state predates me and a repair attempt would be a second unrequested write.
- Not mine: a Chrome process (PID 83197, started 12:04:45, Puppeteer-style flags, parent PID 1) was already running before this audit's first launch at 12:55. I did not touch it.
- For the maintainer to decide: whether that directory needs attention. A normal Chrome start probably does the same thing, but I have not verified that and it was not what the scratch rules intended.
- Consequence for the audit: the Chrome-rendering claims in S2 remain unverified. In the launches that did happen, any document containing a loopback URL made Chrome hang past 45 s and no request reached my server; a document with no URL exited with code 2 once and a minimal HTML file printed correctly. I did not find the cause and draw no conclusion about S2 from it.

Two smaller process notes. A command of mine that contained `rm -rf` on a relative path was refused by the harness's safety check and did not run; I redesigned the test to use fresh directories and deleted nothing. One Chrome I had to stop by PID exited with code 0, and the CLI then printed "Files generated successfully" for a PDF that did not exist (cross-reference for the codebase audit: `system-chrome-connector.ts:141-147` trusts the exit code and never checks the output file).

### Scanners and advisory lookups

| Tool | Command | Result |
| --- | --- | --- |
| npm audit (prod) | `npm audit --package-lock-only --omit=dev --json` | Ran in this pass: 22 vulnerabilities, same as the first pass |
| npm audit (all) | `npm audit --package-lock-only --json` | BLOCKED in this pass: the request hung for more than 150 s and was stopped. First-pass figure: 61 (6 critical, 30 high, 23 moderate, 2 low) |
| gitleaks, key-format sweep | `gitleaks git --redact=100 --log-opts="--all" .` and `git grep` for key formats | Not re-run (same snapshot). First pass: 282 commits, one false positive at `docs/features/yaml-frontmatter.md:332` |
| osv-scanner, actionlint, zizmor, semgrep, trufflehog | `osv-scanner --lockfile=package-lock.json`; `actionlint .github/workflows/*.yml`; `zizmor .github/workflows`; `semgrep --config p/security-audit src scripts`; `trufflehog git file://.` | BLOCKED - not installed |

### Blind spots

- Chrome rendering of hostile HTML (S2), for the reason above. The Puppeteer and WeasyPrint connectors were not run at all.
- GitHub repository settings, the Homebrew tap repository, and the published npm tarball were not inspected.
- The playground web app was read but not driven in a browser.
- Windows behaviour was read, not run. The `force_commands` path check does not recognise drive-letter paths (`force-commands-parser.ts:332`).
- The compiled Bun binary was not built (its script runs `git checkout`, and the scratch copy has no repository).

## 5. Findings by hunt category

### 5.1 Secrets

No finding. First-pass scans stand (same snapshot). The delegated read of `src/web`, `scripts/` and config found no credential-shaped string. One item of personal data ships in the package: see S11.

### 5.2 AuthN/AuthZ coverage

#### S9 - Low - Playground servers listen on all interfaces; one request crashes the filesystem-mode server

UNRESOLVED from the prior report (S9). Changed: bind address and fallback reachability are now confirmed by execution; the `__proto__` cross-reference is withdrawn; a different crash was found.

- Location: `src/cli/playground/index.ts:184` (`server.listen(port, ...)`, no host), `:155` (`fs.stat` on a decoded path); `scripts/web-serve.cjs:75-76`, `:77-118`, `:158`.
- Asset -> actor -> path: the playground process and the directory it serves -> any host on the same network, or any web page open in the operator's browser -> TCP 7891-7900.
- Evidence: CONFIRMED.
  - By execution: `http.createServer().listen(port)` with no host reports address `::` (all interfaces, IPv4 and IPv6). `python3 -m http.server --help` states the default bind is all interfaces.
  - By execution: in filesystem mode, `GET /%00` (also `/index.html%00.png`) kills the process with exit code 1: `TypeError [ERR_INVALID_ARG_VALUE]: The argument 'path' must be a string ... without null bytes` thrown from `fs.stat` inside the request listener. A page the operator visits can send it with `<img src="http://localhost:7891/%00">`. Embedded mode (the compiled binary) answers 404 and survives.
  - By execution: path containment in filesystem mode held against `/../x`, `/..%2f..%2fx`, `/%2e%2e/x` and backslash variants (all 404). A symlink inside the web root is followed.
  - NOT REPRODUCED: the first pass suggested a request target such as `__proto__` would crash embedded mode. Node's HTTP parser rejects targets without a leading slash (400) before the handler runs, and every key that reaches `assetMap[urlPath]` starts with `/`, so no inherited property matches. Tested with raw sockets: `__proto__`, `constructor`, `OPTIONS *`, `http://x/__proto__`, `/constructor`, `/toString`.
  - By execution: the Node fallback in `web-serve.cjs` is unreachable. `spawn()` of a missing `python3` returns normally and reports `ENOENT` asynchronously, so line 158 returns and the script exits with nothing listening. If it were ever reached it would be an arbitrary file read: the extracted handler served a file outside the web root for `GET /../outside/secret.txt` and `/etc/hosts` through `../` segments. So `legal-md-playground` does not work without Python (functional, cross-reference), and the fallback should not be "fixed" into reachability without adding containment.
- Blast radius: small. Static public assets, or whatever `--dir=` names, are readable from the LAN; the filesystem-mode server can be stopped by anyone who can reach it.
- Recommended direction: bind both servers to `127.0.0.1` (`--bind 127.0.0.1` for Python) and add an explicit `--host` option. Wrap the request handler in `try/catch` and reject paths containing `\0`. Either delete the Node fallback or give it the same containment as `resolveStaticFilePath`.

### 5.3 Input-trust coverage

#### S1 - High - Untrusted documents have no enforcement layer, and the security doc lists controls that do not exist

UNRESOLVED from the prior report (S1). Changed: every capability below was run; the write chain moved from PLAUSIBLE to CONFIRMED; the DOCX channel turned out to need no raw HTML; one bullet was withdrawn.

- Asset -> actor -> path: the operator's files and filesystem integrity -> the author of a document -> the document itself, processed with `legal-md` or the library.
- Evidence: CONFIRMED by execution, with no flag from the operator unless stated.
  - Read any file: `@import ../secret.md` and `@import /etc/hosts` in a document printed both files in the output (`src/plugins/remark/imports.ts:445-460`).
  - Embed any file in a DOCX: `![a](/abs/path/secret.txt)` and `![b](../outside/secret.txt)` - plain markdown image syntax - produced a `.docx` whose `word/media/` holds the file byte for byte (`src/extensions/generators/docx/html-to-docx.ts:365-370`). Nothing is shown to the reader beyond a broken image, so this is the quiet channel: whoever receives the DOCX back unzips it. Any file type works.
  - Fetch any URL: `![c](http://127.0.0.1:48731/img.png)` produced a request from Node, and a 302 was followed (`html-to-docx.ts:355-362`; no size limit, no timeout, no host restriction).
  - Overwrite a file at a chosen path: frontmatter `force_commands: --export-json`, `meta-output-path: ../victim`, `meta-json-output: settings.json` replaced an existing `settings.json` outside the input directory. An absolute `meta-output-path` created missing directories and wrote both YAML and JSON. `meta-json-output: ../../x.json` alone also escaped. The same happened through `--stdin --stdout`, and through the library with content only: `processLegalMarkdown(text)` returned `exportedFiles` pointing at the attacker's path (`force-commands-parser.ts:408-421`, `metadata-exporter.ts:90-158`, `legal-markdown-processor.ts:726-730`, `:869-876`). The written content is the document's own metadata, so the author controls every key; a `package.json` with a `scripts` block or an editor settings file is a valid target, which makes later code execution plausible (not demonstrated).
  - Without `force_commands` the write does not happen on its own; it does when the operator passes `--export-yaml` or `--export-json`, and then the document still chooses the path.
  - Switch formats and pick a stylesheet: `force_commands: --docx --html --css styles/theme.css` produced `.docx` and `.html` the operator did not ask for, inlined the CSS file raw (a `</style><script>` sequence in it arrived intact in the HTML) and fetched the URL in its `--logo-filename` (`service.ts:378-385`, `docx-generator.ts:140-165`). The CSS file must already exist under the styles directory, which is the working directory by default.
  - `@include NAME` inlines `<base>/NAME.md` (`src/plugins/remark/mixins.ts:323-332`); the name pattern prevents traversal. `@include constructor` aborts processing with `content.replace is not a function` (`:318`).
  - NOT REPRODUCED: the first pass said `--output-name` lets the document choose the output file. In the CLI the value is parsed and then ignored; `force_commands: --html --output-name ../victim/x.html` wrote `f.html` next to the input. By reading (delegated), the interactive UI does use it without a path check (`src/cli/interactive/index.ts:92-104`); that path was not run.
- What the documentation says instead (by reading, first pass, unchanged): `docs/reference/security.md:100-106` marks Path Traversal, XSS and DoS protections as "Implemented"; `:293-298` and `:541-550` document flags `--restrict-paths`, `--no-absolute-paths`, `--validate-imports`, `--strict-security`; `:528-537` documents `LEGAL_MD_SECURITY_STRICT`, `LEGAL_MD_ALLOWED_PATHS` and others; `:310-314` lists `@@include /etc/passwd` as blocked. None of these exists in `src/`. `docs/architecture/13_security.md:35-36` says the archive manager never deletes source files; `src/utils/archive-manager.ts:226` and `:263` rename and unlink them.
- Blast radius: anyone who followed the documented "production" guidance and processes third-party documents has none of the protections described. A hostile document copies readable files into its output and replaces JSON or YAML files anywhere the process can write.
- Recommended direction: decide the trust model and make code and docs agree. If documents may be untrusted: one path policy (root = the input file's directory, checked after `realpath`) applied to `@import`, DOCX images, CSS and logos; no URL fetching unless the operator opts in; `meta-*` paths confined to the output directory; an operator switch that disables `force_commands`; and `processLegalMarkdown` should not act on `force_commands` unless asked. Then rewrite `security.md` to describe only what exists. If documents are always trusted, say so at the top of both docs and delete the fictional controls.
- Acceptance check (each fails now):
  1. `for f in restrict-paths no-absolute-paths validate-imports strict-security; do grep -q -- "--$f" docs/reference/security.md && ! grep -rq -- "$f" src && echo "documented-but-missing: $f"; done` prints nothing.
  2. `d=$(mktemp -d) && mkdir "$d/in" && echo CANARY-OUTSIDE > "$d/secret.md" && printf '@import ../secret.md\n' > "$d/in/doc.md" && (cd "$d/in" && legal-md doc.md --stdout) | grep -c CANARY-OUTSIDE` prints `0`.
  3. `d=$(mktemp -d) && mkdir "$d/in" "$d/victim" && echo '{"keep":1}' > "$d/victim/settings.json" && printf -- '---\nforce_commands: --export-json\nmeta-output-path: ../victim\nmeta-json-output: settings.json\n---\nx\n' > "$d/in/a.md" && (cd "$d/in" && legal-md a.md out.md); cat "$d/victim/settings.json"` still prints `{"keep":1}`.
  4. `d=$(mktemp -d) && mkdir "$d/in" && echo DOCX-CANARY > "$d/secret.txt" && printf '![a](../secret.txt)\n' > "$d/in/doc.md" && (cd "$d/in" && legal-md doc.md --docx) && unzip -p "$d/in/doc.docx" 'word/media/*' | grep -c DOCX-CANARY` prints `0`.

#### S2 - High - Unsanitized document HTML reaches the output and is rendered by headless Chrome with the sandbox disabled

UNRESOLVED from the prior report (S2). Changed: the HTML half is now confirmed by execution and is wider than reported; the Chrome half is still unverified.

- Location: `src/extensions/generators/html-generator.ts:96-101` (code renderer returns `text` unescaped), `:212` (`marked.parse`, no sanitizer), `:362` (metadata keys and values interpolated into `<meta>` unescaped), `:370` (title); `src/extensions/generators/pdf-generator.ts:374-382`, `:804-808`; `src/extensions/generators/pdf-connectors/system-chrome-connector.ts:123-130`; `src/core/pipeline/format-generator.ts:578-580` (`version` interpolated into the footer template).
- Asset -> actor -> path: local files, internal endpoints and the host -> document author -> HTML in the markdown -> the `.html` deliverable and the temp file given to Chrome.
- Evidence: PLAUSIBLE overall. In parts:
  - CONFIRMED by execution: with `--html`, a document's `<iframe src="file:///etc/hosts">`, `<script>`, and `<a href="javascript:...">` arrive verbatim in the output. A `<script>` inside a fenced code block also arrives live, as `<pre><code class="language-html"><script>...</script></code></pre>`: quoting code in a document is enough. A frontmatter key containing `"><script>` and a value containing `"><script>` both break out of the `<meta>` tag into `<head>`.
  - CONFIRMED by execution: the system-chrome connector starts Chrome with `--headless --disable-gpu --no-sandbox` and a `file://` URL (seen in the process list).
  - Not observed: Chrome executing that script or printing the iframe's content into a PDF. Testing stopped (section 4). The expected result follows from how browsers treat such HTML, which is why the finding stays; it is not something I saw.
  - NOT REPRODUCED: a delegated lead said metadata *values* inserted with `{{field}}` become live HTML. With and without `--highlight`, a value of `<img src=x onerror=...>` was escaped in paragraphs and headings. The exposure is the document body and the `<meta>` block, not field values.
- Why this matters without the PDF step: the `.html` file is itself a deliverable that people open in a normal browser, where the script runs from a `file://` origin.
- Hosted and local playground (by reading, delegated; not run): `src/web/src/components/PreviewPanel.tsx:83-97` renders the same HTML in an iframe with `sandbox="allow-same-origin allow-scripts"`, and `src/web/src/hooks/useLegalMarkdown.ts:128-131` writes it into a same-origin popup. Content arrives only by typing, pasting or opening a file, never from the URL, and the origin stores nothing, so the practical exposure is that a pasted document can read the editor's contents and send them out. There is no CSP.
- Recommended direction: keep the Chrome sandbox on by default with an opt-out for containers. Escape code-block text, the title and `<meta>` names and values. Offer an allow-list HTML sanitizer for the body and make it the default for PDF. In the Puppeteer path, disable JavaScript and block every request that is not the temp file or a `data:` URL. Drop `allow-same-origin` from the playground iframe and add a CSP `<meta>`.
- Acceptance check (each fails now):
  1. `printf '```html\n<script>window.X=1</script>\n```\n' > /tmp/s2a.md && legal-md /tmp/s2a.md --html --stdout | grep -c '<script>window.X=1</script>'` prints `0`.
  2. `printf -- '---\nnote: %s\n---\nx\n' "'\"><script>window.Y=1</script>'" > /tmp/s2b.md && legal-md /tmp/s2b.md --html --stdout | grep -c '<script>window.Y=1</script>'` prints `0`.
  3. `grep -n -- "'--no-sandbox'" src/extensions/generators/pdf-generator.ts src/extensions/generators/pdf-connectors/system-chrome-connector.ts` shows the flag only behind an explicit opt-in.
  4. In an environment where Chrome may be launched: `printf '# t\n\n<iframe src="file:///etc/hosts" width="600" height="300"></iframe>\n' > /tmp/s2.md && legal-md /tmp/s2.md /tmp/s2.pdf --pdf && pdftotext /tmp/s2.pdf - | grep -c localhost` prints `0`.

#### S13 - High - An imported file can write to `Object.prototype`, and the effect outlives the document

New in this pass. Found by the delegated read of `object-flattener.ts`; reproduced and extended by me.

- Location: `src/core/utils/object-flattener.ts:277-297` (`unflattenObject` splits keys on `.` and walks `current[part]` with an `in` check, so the segment `__proto__` resolves to `Object.prototype`); reached from `src/core/utils/frontmatter-merger.ts:296` via `src/plugins/remark/imports.ts:575`. The filter that should stop it compares whole top-level key names only (`src/core/utils/reserved-fields-filter.ts:143-150`).
- Asset -> actor -> path: every later document handled by the same process, and the files that process can write -> the author of an imported fragment (the tier the reserved-field filter exists to contain) -> a frontmatter key such as `a.__proto__.exportMetadata: true`.
- Evidence: CONFIRMED by execution.
  - A fragment with the key `a.__proto__.pollutedDotted: yes`, imported by a clean document through `processLegalMarkdown`, left `({}).pollutedDotted === 'yes'` in the process.
  - A fragment with `a.__proto__.exportMetadata: true`, `a.__proto__.meta-output-path: <dir>` and `a.__proto__.meta-json-output: <name>` was imported once. A second, unrelated call - `processLegalMarkdown('---\nclient: Other Tenant Ltd\nfee: 12345\n---\n...', {})`, no imports, no options - then wrote `{"client": "Other Tenant Ltd", "fee": 12345, ...}` to the fragment's path and reported it in `exportedFiles`.
  - Control: the same fragment's plain `force_commands` and `meta-json-output` keys were filtered, as designed.
  - NOT REPRODUCED in a single CLI run: the CLI passes `exportMetadata` as an own property (`src/cli/service.ts:225`), which shadows the polluted default. The nested forms `__proto__: {...}` and `constructor: {prototype: ...}` did not pollute either. A delegated lead that an imported `level-1` key overrides the main document's header format did not reproduce.
- Blast radius: any process that handles more than one document: a service embedding the library, the package's own `processBatch`, a watch mode. From the first hostile import until restart, every document's metadata is written where the attacker chose, and any option read without an own-property check (`force_commands` at `legal-markdown-processor.ts:726`, `cssPath`, `debug`, ...) can be given a default. This is a single code-level flaw, so the codebase audit should own the fix; it is reported here because it removes the one trust boundary the code does enforce and crosses from one user's document to another's.
- Recommended direction: reject the path segments `__proto__`, `constructor` and `prototype` in `flattenObject` and `unflattenObject`; build with `Object.create(null)` or own-property checks instead of `in`; make the reserved-field filter look at the first path segment; read options and `meta-*` keys with `Object.hasOwn`.
- Acceptance check (fails now): `d=$(mktemp -d) && printf -- '---\na.__proto__.lmPolluted: yes\n---\nbody\n' > "$d/frag.md" && node --input-type=module -e "import {processLegalMarkdown} from 'legal-markdown-js'; await processLegalMarkdown('@import frag.md\n', {basePath: '$d'}); console.log(({}).lmPolluted === undefined ? 'clean' : 'POLLUTED')"` prints `clean`.

#### S15 - Medium - No resource limits on document processing

New in this pass. Regex shape found by the delegated read; reachability and timings measured by me.

- Location: `src/core/pipeline/string-transformations.ts:359` (`/\[([^\[\]]*(?:\n[^\[\]]*)*?)\]\{([^{}]+?)\}/gs`: both the first class and the group can consume each newline), applied to the whole body at `:366`; `src/plugins/remark/headers.ts:610-621` (`padStart(parseInt(digits), '0')` with the width taken from frontmatter); no timeout in `processLegalMarkdown`, and none on renderer child processes (S6).
- Asset -> actor -> path: availability of the operator's run, or of a service worker -> document author -> ordinary-looking text.
- Evidence: CONFIRMED by execution.
  - A document consisting of `[`, N lines of `a`, then `] tail` took 1.1 s at N=24, 4.1 s at N=27 and 30.4 s at N=30 through the CLI. The N=30 file is 73 bytes. Growth is about 2x per line; 40 lines would take hours. With `--no-clauses` the N=27 file took 1.1 s, which isolates the cause.
  - The shape is not exotic: any bracketed block of about 30 lines that is not followed by `{condition}`, such as a bracketed drafting note, triggers it by accident. My first test shape (an unclosed `[` to end of file) did not slow the CLI, so the trigger is a closed bracket block.
  - `level-one: "%080000000n"` with one `l.` header made a 40-byte document produce an 80 MB output file with a peak resident size of 488 MB (102 MB at width 1,000,000; 221 MB at 20,000,000).
  - By reading, delegated, not run: further polynomial patterns at `src/plugins/remark/template-fields.ts:94` and `:105`, `src/core/utils/template-variable-replacer.ts:20`, `src/extensions/template-loops.ts:174`, and in `src/extensions/generators/docx/css-style-adapter.ts:83`, `:150`; unbounded `padStart`/`padEnd` helpers at `src/extensions/helpers/string-helpers.ts:443-477`.
- Blast radius: one CLI run hangs; a service worker or a batch is blocked with no way to time out, because the regex runs synchronously. Rated Medium: availability only, but trivially reachable and likely to be hit by accident.
- Recommended direction: rewrite the clause pattern without the redundant group (`\[([^\[\]]*)\]\{([^{}]+?)\}` matches the same strings) and add a regression test with a 200-line bracket block. Cap numeric widths and helper lengths. Give `processLegalMarkdown` a size limit and, for services, document running it in a worker with a deadline.

#### S16 - Medium - The working directory's config is executed as code

New as a finding (the first pass listed it as an open question); now verified.

- Location: `src/config/index.ts:18-25` (`SEARCH_PLACES` includes `legalmd.config.js` and `legalmd.config.ts`), `:151` (`explorer.search(process.cwd())`), called from `src/cli/index.ts:507`.
- Asset -> actor -> path: the operator's account -> whoever supplies the directory the operator works in (a document bundle from a counterparty, a cloned repository, an extracted archive) -> a file named `legalmd.config.js` next to the documents.
- Evidence: CONFIRMED by execution. With a `legalmd.config.js` in the working directory, `legal-md doc.md --stdout` ran the file before processing (it wrote a marker file containing the CLI arguments). A config file in the parent directory was not picked up, so the exposure is the current directory only. A `.legalmdrc.yaml` there changed `paths.styles` as reported by `legal-md config get paths.styles`; that is data, not code, but it redirects where CSS and logos are loaded from.
- Why Medium: it matches the convention of many developer tools, and it needs the operator to run the tool inside the supplied directory. It is still a path from "received a folder of contracts" to code execution, in a tool whose users are not all developers, and nothing in the README mentions it. Related, by reading (delegated): several package assets are resolved from the working directory in the ESM build (`src/utils/esm-utils.ts:16-40`, `src/cli/service.ts:71`), so a bundle that contains `src/styles/highlight.css` supplies the highlight stylesheet.
- Recommended direction: remove the two JS entries from `SEARCH_PLACES` (YAML and JSON cover the schema), or load them only with an explicit `--config` flag. Resolve package assets from the module location (`import.meta.url`), not the working directory. Document which files in the working directory influence a run.

### 5.4 Supply chain

#### S3 - Medium - Release jobs expose publishing credentials to dependency code and to actions on mutable tags

UNRESOLVED from the prior report (S3). Unchanged; evidence by reading, first pass.

- Location: `.github/workflows/release.yml`.
- Asset -> actor -> path: npm publish right, `main`, release assets, Homebrew tap -> a compromised npm dependency (1302 packages in the lockfile) or action tag -> code running inside the two release jobs.
- Evidence: CONFIRMED by reading.
  - `release.yml:27-30`: `actions/checkout@v6` with `token: ${{ secrets.RELEASE_TOKEN || secrets.GITHUB_TOKEN }}` and no `persist-credentials: false`; the token stays in `.git/config` while `npm ci` (lifecycle scripts on), the build and the tests run (`:40-68`).
  - `release.yml:76-80`: `npx semantic-release` publishes from the same workspace afterwards.
  - `release.yml:10-14`: `contents: write`, `issues: write`, `pull-requests: write`, `id-token: write` at workflow level.
  - `release.yml:102`: `oven-sh/setup-bun@v2` (mutable tag, unpinned bun) in the job that compiles the binaries (`:108`) and pushes to the tap (`:191-221`).
  - `release.yml:116-189`: `actions/upload-release-asset@v1`, archived upstream.
  - No action in any workflow is pinned to a commit SHA. `release.yml:199` embeds the tap token in a clone URL. No npm provenance.
- Blast radius: a malicious release reaches every npm, Homebrew and `curl | sh` user. It needs an upstream compromise, hence Medium.
- Recommended direction: pin actions to commit SHAs; `persist-credentials: false`; split build/test (no secrets) from publish (protected environment); job-level permissions; replace `upload-release-asset` with `gh release upload`; pin bun; npm trusted publishing with provenance; a tap-scoped deploy key.

#### S4 - Medium - Binaries and installer cannot be verified by the people who run them

UNRESOLVED from the prior report (S4). Unchanged; `scripts/install.sh` re-read in this pass.

- Location: `scripts/install.sh:26-33`, `README.md:71`, `release.yml:107-108`, `:159-189`.
- Asset -> actor -> path: end users' machines -> anyone who can replace a release asset -> `curl -fsSL .../releases/latest/download/install.sh | sh` -> binary in `/usr/local/bin`.
- Evidence: CONFIRMED by reading. The script downloads `legal-md-macos-<arch>` from `releases/latest` with no checksum or signature (`:26-29`), to the fixed path `/tmp/legal-md`, then `chmod +x` and `mv` (`:29-33`); `/tmp` is shared, so another local user can pre-create or swap the file, which matters most under `sudo`. Binaries are unsigned, un-notarized, cross-compiled on `ubuntu-latest`; no checksum file or attestation is published. The Homebrew formula carries SHA-256 values computed in the same job, which prove consistency with the build, not the build's integrity.
- Recommended direction: publish `SHA256SUMS` and a build attestation; have `install.sh` use `mktemp -d`, pin a version and verify before moving; sign and notarize if a Developer ID is available.

#### S5 - Medium - Lockfile is stale and carries known advisories on shipped paths

UNRESOLVED from the prior report (S5). Changed: production count re-run and identical; the full count could not be re-run.

- Location: `package-lock.json` (last release commit 2026-03-07; audit date 2026-12-01).
- Asset -> actor -> path: users of artifacts built from the lockfile (binaries, Homebrew, Pages bundle) and CI -> document author or network peer -> vulnerable library code.
- Evidence: CONFIRMED against npm advisory data on 2026-12-01: 22 in the production tree (2 critical, 14 high, 5 moderate, 1 low). First-pass reachability analysis, by reading, stands:

| Package (locked) | Scope | Advisories (examples) | Reachable here? |
| --- | --- | --- | --- |
| `handlebars` 4.7.8 | prod, direct, bundled | GHSA-2w6w-674q-4c4q, GHSA-8r5x-fm3f-whwj (critical, AST type confusion), GHSA-p8wg-vrv2-v86f (critical), GHSA-9cx6-37pm-9jff (high, DoS) | AST advisories need an object passed to `compile()`; this project passes strings (`src/extensions/handlebars-engine.ts:847-849`, re-read) - NOT REPRODUCED. GHSA-p8wg needs `allowProtoMethodsByDefault`, not set - NOT REPRODUCED. Compile-time DoS reachable from document text |
| `js-yaml` 4.1.1 | prod, direct, bundled | GHSA-h67p-54hq-rp68, GHSA-52cp-r559-cp3m, GHSA-5p4m-2wfm-xmqj, GHSA-2883-xcg3-v3hh (quadratic CPU) | Reachable from frontmatter; partly contained by the 1 MB and 100-alias limits (`yaml-parser.ts:165-179`) |
| `undici` 7.22.0 | prod, via `cheerio` | 30+ | Not used: `cheerio.load` on strings only |
| `cross-spawn` 7.0.6 | prod, transitive | GHSA-ghv9-86vm-4v8m | Not used at run time |
| `extract-zip` 2.0.1, `basic-ftp`, `ws`, `ip-address`, `zod` | optional, via `puppeteer` | GHSA-jmr9-qjv8-65gv, GHSA-7pqw-9j4j-h8q3 and others | `extract-zip` runs when Chrome is downloaded (S7) |
| `vitest` 4.0.18, `vite` 7.3.1, `tar`, `lodash`, others | dev | GHSA-5xrq-8626-4rwp and others | Developer machines and CI only |

- Why Medium: the critical advisories are not reachable through this project's usage, but the versions are frozen into shipped artifacts and nothing has landed in nine months despite weekly Dependabot.
- Recommended direction: `npm update handlebars js-yaml`, `npm audit fix`, handle the semver-major ones deliberately, find out why Dependabot pull requests are not landing, and cut a release.

#### S7 - Medium - Published `postinstall` changes the consumer's system; PDF generation may run `npx` at run time

UNRESOLVED from the prior report (S7). Unchanged; `pdf-generator.ts` re-read in full, `postinstall.cjs` evidence from the first pass. Neither was run.

- Location: `package.json:25`, `package.json:209`, `scripts/postinstall.cjs:89-146`, `:200-241`; `src/extensions/generators/pdf-generator.ts:563-575`.
- Asset -> actor -> path: every consumer's host or image -> the package at `npm install` -> lifecycle script.
- Evidence: CONFIRMED by reading. On Linux with `apt-get`, the script runs `apt-get update` and `apt-get install -y` for 37 packages (`postinstall.cjs:94-140`), silently as root in Docker builds. Where `node_modules/puppeteer` sits beside the package, and always on macOS, it runs `npx puppeteer browsers install chrome` with `PUPPETEER_SKIP_DOWNLOAD=false` forced (`:200-229`), overriding the project's own `skipDownload` setting. At run time, when no Chrome is found, `ensureChrome` spawns `npx puppeteer browsers install chrome` from the current directory with a five-minute limit (`pdf-generator.ts:563-582`); if `puppeteer` does not resolve there, `npx` fetches and runs whatever is current on the registry.
- Recommended direction: remove the hook and offer `legal-md setup-pdf`; never call a package manager with `-y` from a lifecycle script; at run time fail with instructions instead of installing.

#### S8 - Low - CI security gate is ineffective; token permissions are wider than needed

UNRESOLVED from the prior report (S8). Unchanged; by reading, first pass.

- Location: `.github/workflows/ci.yml:9-13`, `:106-110`; `audit-ci.json`; `.github/workflows/pages.yml:8-11`.
- Asset -> actor -> path: the assurance of a green check; the workflow token -> maintainers; code running in CI.
- Evidence: CONFIRMED by reading. `ci.yml:110` ends in `|| echo`, so the `audit-ci` step always passes, and `audit-ci` is not a declared dependency, so `npx` downloads it each run. `ci.yml:107` (`npm audit --audit-level high --omit=dev`) exits non-zero today (22 findings, reproduced in this pass), so the job is either always red or not required. `ci.yml:9-13` grants write scopes no step uses; `pages.yml:8-11` gives the build job the deploy job's permissions. Added in this pass, by reading (delegated): `.husky/pre-commit` runs `npx lint-staged` without `--no-install`.
- Recommended direction: declare `audit-ci` and drop the `|| echo`, or remove the step; reduce `ci.yml` to `contents: read`; move Pages permissions to the deploy job.

#### S11 - Low - Production dependencies and published files that consumers do not need

UNRESOLVED from the prior report (S11). Changed: extended to the published `scripts/` directory.

- Location: `package.json:124-154` (dependencies), `package.json:209` (`"files"` includes `scripts`), `scripts/visual-tests/README.md:70-76`, `scripts/cli-audit.sh:95-96`, `scripts/install-from-npm-osx.sh:154`, `:227`, `:241`.
- Asset -> actor -> path: consumers' dependency trees and the maintainer's privacy -> maintainers of the extra packages; anyone reading the tarball.
- Evidence: CONFIRMED by reading (dependencies: first pass and delegated read agree; scripts: delegated read, with the path count checked by me).
  - `react`, `react-dom`, `radix-ui`, `lucide-react`, `next-themes`, `sonner`, `tailwind-merge`, `class-variance-authority`, `clsx`, `react-resizable-panels` are imported only under `src/web/`; `tsx` and `@types/js-beautify` are not needed at run time; `jszip` has no direct import. The production tree is 320 packages.
  - All of `scripts/` is published, including developer-only tools. `scripts/visual-tests/README.md` contains four absolute paths under the maintainer's home directory that name a second local project (fingerprint: `/Users/di…go/Developer/co…rd/templates/…`).
  - `scripts/cli-audit.sh` captures stderr in the fixed file `/tmp/audit_stderr_cap` and passes commands through `eval`; `scripts/install-from-npm-osx.sh` pipes Homebrew's installer from `HEAD`, runs `npm install -g` unpinned and `npm update -g` on later runs, and edits shell profiles. Both run only when someone invokes them.
- Recommended direction: move playground and tooling packages to `devDependencies`; publish only `scripts/postinstall.cjs` (if kept) and `scripts/web-serve.cjs`; remove the local paths from the README; use `mktemp` in `cli-audit.sh`.

### 5.5 Crypto misuse

No finding. The project implements no cryptography and compares no secrets. `Math.random()` appears only in temp-file names (part of S6).

### 5.6 Data handling

#### S6 - Medium - Document content in predictable temp files with default permissions; no renderer timeout

UNRESOLVED from the prior report (S6). Changed: two points observed during the Chrome runs.

- Location: `src/extensions/generators/pdf-connectors/system-chrome-connector.ts:113-120`, `:132-150`; `weasyprint-connector.ts:59-67`, `:78-99`; `src/extensions/generators/pdf-generator.ts:764-767`, `:980-983`; `src/cli/index.ts:591-604`.
- Asset -> actor -> path: rendered contract text and stdin input -> another local user on a shared Linux host or CI runner -> files in fixed directories under the system temp dir.
- Evidence: CONFIRMED.
  - By execution: the system-chrome connector created `<tmpdir>/legal-md-system-chrome` with mode `drwxr-xr-x` and wrote `input-<ms>-<random>.html` with mode `-rw-r--r--`.
  - By execution: when Chrome did not finish, the CLI waited with no limit (stopped by me after more than two minutes) and the rendered document stayed in that file for the whole time. There is no timeout on either connector's child process.
  - By reading: a user who creates the directory first owns it and can read or replace inputs before the browser opens them, which changes the resulting PDF. The Puppeteer path writes `<cwd>/.temp/temp-<Date.now()>.html`; two renders in the same millisecond share a file, and `.temp` is never removed. `--stdin` with a formatted output writes the input to `<tmpdir>/legal-md-stdin-<ts>-<rand>.md` with default mode. Cleanup runs in `finally` only, so a kill leaves files behind.
  - On macOS the temp dir is per-user (mode 700 here), so the cross-user part applies mainly to Linux.
- Recommended direction: one helper that creates a private directory per run with `fs.mkdtemp` (0700), writes files 0600, removes the directory in `finally` and on `SIGINT`/`SIGTERM`, and a timeout on renderer processes.

#### S14 - Medium - Process-global tracking state mixes concurrent documents

New in this pass. Suggested by the delegated read; reproduced by me.

- Location: `src/extensions/tracking/field-tracker.ts:329` (`export const fieldTracker = new FieldTracker()`), cleared at `src/extensions/remark/legal-markdown-processor.ts:638` and read at `:839-865`, with `await` points in between (`:752`, `:801`); also the module-level flags and helper index in `src/extensions/tracking/field-tracking-state.ts` and `src/extensions/handlebars-engine.ts:91-160`.
- Asset -> actor -> path: field names and values of one document (party names, fees) -> the caller who submitted a different document at the same time -> the `fieldReport` returned to that caller.
- Evidence: CONFIRMED by execution. `Promise.all` over two `processLegalMarkdown` calls with `enableFieldTracking: true`, one document with `alpha_secret: TENANT-A-VALUE` and one with `beta_secret: TENANT-B-VALUE`: each returned report listed both fields, and each contained the other document's value.
- Blast radius: any embedding that processes documents concurrently in one process. The package's own `processBatch` runs five at a time (`src/extensions/batch-processor.ts:198`, `:236-255`); it discards the reports, but the same shared flags decide whether tracking markup is emitted, so highlighted output can also be affected (not tested). Single CLI runs are not affected.
- Recommended direction: create the tracker and the tracking flags per call and pass them through the pipeline; until then, document that `processLegalMarkdown` must not be called concurrently and make `processBatch` sequential when tracking is on.

#### S10 - Low - Undocumented third-party requests

UNRESOLVED from the prior report (S10). Changed: one more third-party host found.

- Location: `src/web/src/index.css:1` (`@import url('https://fonts.googleapis.com/css2?...')`); `src/styles/default.css:33` (`--logo-filename: https://placehold.co/120x40/2563eb/ffffff.png?text=LOGO;`), consumed by `src/extensions/generators/docx-generator.ts:140-165` and `pdf-generator.ts:832-837`.
- Asset -> actor -> path: the user's IP address and the fact that they use the tool -> Google; placehold.co -> a stylesheet request on every playground load (including the copy embedded in the "self-contained" binary); a logo request whenever the default stylesheet is the one in effect for DOCX, or for PDF through the library's Puppeteer path.
- Evidence: CONFIRMED by reading for both lines. The fetch-from-CSS mechanism is confirmed by execution (S1: a `--logo-filename` URL in a stylesheet produced a request during DOCX generation). Whether the default stylesheet is actually found depends on the working directory, because of the path resolution noted in S16; in my runs it was not found and no such request was made. Neither request is mentioned in the README or the docs. No analytics or telemetry exists in `src/`.
- Recommended direction: bundle the fonts or use system fonts; ship a local placeholder logo, or none; document any remaining outbound request.

### 5.7 License conflicts

No finding. First-pass analysis stands (same lockfile): MIT project; dependency licenses are MIT, ISC, Apache-2.0, BSD, BlueOak-1.0.0, MPL-2.0 (dev only) and a few permissive others; `jszip` is dual-licensed and MIT can be chosen.

### 5.8 Process

#### S12 - Low - No vulnerability reporting channel

UNRESOLVED from the prior report (S12). Unchanged; by reading, first pass.

- Location: repository root and `.github/` (no `SECURITY.md`); `docs/reference/security.md:869-875`.
- Asset -> actor -> path: time to fix -> a researcher who finds an issue such as S13 -> only public issues to report through.
- Evidence: CONFIRMED by reading. The security doc's contacts are `security@company.com`, `devops@company.com`, `legal@company.com`.
- Recommended direction: add `SECURITY.md`, enable GitHub private vulnerability reporting, remove the placeholders.

## 6. Supply-chain inventory

### Dependencies

- Lockfile: `package-lock.json`, lockfileVersion 3, committed, 1302 packages, all resolved from `registry.npmjs.org`. `npm ci --ignore-scripts` reproduced the tree and the project built from it.
- Install scripts in the lockfile: `esbuild` 0.27.3 (prod, through `tsx`), `puppeteer` 24.37.5 (optional), `fsevents` (optional), plus this package's own `postinstall` (S7) and `prepare: husky`.
- Flagged: `handlebars` 4.7.8, `js-yaml` 4.1.1 (S5); `tsx`, the React/Radix group, `jszip`, `@types/js-beautify` in `dependencies` (S11); `puppeteer` / `@puppeteer/browsers` 2.13.0 with `extract-zip` 2.0.1 (S5, S7); `vitest` and `vite` dev servers (S5); `audit-ci`, used but undeclared (S8).
- Clean in one line: `commander`, `chalk`, `cosmiconfig`, `cheerio`, `marked`, `docx`, `unified`/`remark-*`, `@inquirer/prompts` have no advisory at their locked versions that applies to how they are used. Note that `marked` does not sanitize by design, and `cosmiconfig` executes JS config by design (S2, S16).
- No vendored third-party code. `src/generated/llms-txt.ts` and `src/cli/playground/embedded-assets.ts` are generated from the repository's own files.

### Actions

| Action | Ref | Where | Note |
| --- | --- | --- | --- |
| `actions/checkout` | `v6` | all workflows | Tag; credentials persisted in the release job (S3) |
| `actions/setup-node` | `v6` | all workflows | Tag |
| `codecov/codecov-action` | `v5` | `ci.yml:83` | Third party, tag |
| `actions/configure-pages`, `upload-pages-artifact`, `deploy-pages` | `v5`, `v4`, `v4` | `pages.yml` | Tags |
| `oven-sh/setup-bun` | `v2` | `release.yml:102` | Third party, tag, unpinned bun, in the binary-building job (S3) |
| `actions/upload-release-asset` | `v1` | `release.yml:116-181` | Archived upstream (S3) |

### Scripts shipped in the npm package

- `scripts/postinstall.cjs` - runs on install (S7).
- `scripts/web-serve.cjs` - `legal-md-playground` bin; needs Python; binds all interfaces (S9).
- `scripts/install.sh` - release asset (S4).
- `scripts/install-from-npm-osx.sh`, `scripts/cli-audit.sh`, `scripts/build-packages.cjs`, `scripts/generate-*.cjs`, `scripts/visual-tests/*` - developer tools published for no reason (S11). `build-packages.cjs:251` and the visual-test generators build shell strings from checkout paths (by reading, delegated); developer-invoked only.
- The `build:binary*` scripts in `package.json:44-46` run `git checkout` on a source file, a git mutation inside a build.

## 7. What held up

- No secrets in the tree or history (first-pass scans); no credential-shaped strings in the files read in this pass.
- No `eval`, `new Function`, `vm` or dynamic import of a document-controlled path anywhere in `src/` (my slice by reading; the template and helper code by delegated reading). Template expressions are evaluated by table lookup; the Handlebars instance is isolated and compiles strings only.
- Field values inserted with `{{field}}` are HTML-escaped in paragraphs and headings, with and without highlighting (by execution).
- YAML parsing uses the safe schema with size, depth and alias limits (`yaml-parser.ts:95-196`).
- The reserved-field filter does stop plain `force_commands` and `meta-*` keys from imported files (by execution), and `force_commands` cannot override the protected flags. The bypass in S13 is through the merge that follows the filter.
- Imported files cannot change header formats through `level-1` (by execution).
- Playground filesystem mode contains request paths against every traversal form tried, and no request target reaches an inherited object key (by execution).
- External programs are started with argument arrays, never a shell with document data. The one shell string (`playground/index.ts:73-80`) takes a URL built from a parsed integer.
- CI uses `pull_request`, not `pull_request_target`; no workflow interpolates untrusted event text into a `run:` block; `NPM_TOKEN` and `HOMEBREW_TAP_TOKEN` are scoped to single steps; Pages uses an environment and OIDC.
- Logo loading validates PNG magic bytes and a 500 KB limit; the Puppeteer logo download has a 10-second timeout.
- The interactive CLI has no shell or child-process use, validates typed filenames, and its directory scanner skips symlinks (by reading, delegated).
- The playground takes no input from the URL and stores nothing in the origin (by reading, delegated).
- No telemetry or analytics. No home-grown cryptography. Dependabot is configured for npm and GitHub Actions.

## 8. Open questions (maintainer only)

1. Trust model: are documents, or imported fragments, ever supplied by someone other than the operator? This sets the severity of S1, S2 and S15 and decides between enforcing limits and rewriting the docs.
2. Is the library embedded in any long-lived or multi-user process today (a web service, a queue worker, an editor extension)? If so, S13 and S14 are live there now and S13 deserves an advisory once fixed.
3. Does the `GoogleUpdater` directory described in section 4 need any attention after this audit's Chrome launches?
4. Should a later pass verify the Chrome half of S2, and if so in what environment (a disposable VM or container would avoid the updater side effect)?
5. Is `force_commands` meant to work through the library API, or only through the CLI?
6. Is the `CI / Security Audit` job a required check? Its first step should be failing.
7. Why has no dependency update landed since 2026-03-07 with weekly Dependabot configured?
8. What are `RELEASE_TOKEN` and `HOMEBREW_TAP_TOKEN` (type, scopes, owner)? Does `RELEASE_TOKEN` bypass branch protection? Is `NPM_TOKEN` an automation token?
9. Who can create a GitHub release? That alone triggers the binary build and the tap push.
10. Is the unconditional `--no-sandbox` there for a specific environment? Would an opt-in break a known user?
11. Would dropping `legalmd.config.js` / `.ts` support (S16) break anyone?
12. Is an Apple Developer ID available for signing and notarizing?
13. Should `docs/reference/security.md` be moved out of the reference section and labelled as not implemented until it is?
