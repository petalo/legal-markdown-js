# Security and supply-chain audit - legal-markdown-js

- Date: 2026-12-01
- Snapshot: `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52` (short `42d91c9`), branch `diegomarino/audit-dic-2026`, clean tree
- Package: `legal-markdown-js` 4.3.0 (MIT)
- Scope: system-level exposure (secrets, authn/authz, input-trust coverage, dependencies, CI/CD, data handling, licenses). Single code-level flaws are cross-referenced to the codebase audit, not re-litigated here.
- Prior reports: none. `docs/audits/` held only the empty run directory `2026-12-01-42d91c9/`, so there are no persisting (UNRESOLVED) or fixed findings to carry.

## 1. Summary table

| ID | Severity | Category | Issue | Evidence |
| --- | --- | --- | --- | --- |
| S1 | High | Input trust | Documents are declared untrusted, yet nothing limits the files they read, the files they write or the options they set; `docs/reference/security.md` lists controls that do not exist | CONFIRMED |
| S2 | High | Input trust | Document HTML and scripts are rendered unsanitized in headless Chrome with the sandbox disabled, network on and a `file://` origin | PLAUSIBLE |
| S3 | Medium | Supply chain | Release jobs expose publishing credentials to all dependency code and run third-party actions pinned to mutable tags | CONFIRMED |
| S4 | Medium | Supply chain | Release binaries and `install.sh` are distributed with no signature, checksum or provenance a user can verify | CONFIRMED |
| S5 | Medium | Supply chain | Lockfile is nine months stale: 61 advisories (22 in the production tree), including `handlebars` and `js-yaml` on the core path and in shipped bundles | CONFIRMED |
| S6 | Medium | Data handling | Document content is written to predictable temp paths with default permissions and no cleanup on abnormal exit | CONFIRMED |
| S7 | Medium | Supply chain | Published `postinstall` runs `apt-get` and a browser download on consumers' machines; PDF generation can run `npx puppeteer` at run time | CONFIRMED |
| S8 | Low | Supply chain | CI security gate is ineffective and workflow token permissions are broader than the jobs need | CONFIRMED |
| S9 | Low | AuthN/AuthZ | Both playground servers listen on all network interfaces with no access control | CONFIRMED |
| S10 | Low | Data handling | The "self-contained" playground loads fonts from Google on every start; this is not documented | CONFIRMED |
| S11 | Low | Supply chain | Web-UI and dev-tool packages are declared as production dependencies, so every consumer installs them | CONFIRMED |
| S12 | Low | Process | No `SECURITY.md` or private reporting channel; the security doc lists placeholder contacts | CONFIRMED |

Counts: 2 High, 5 Medium, 5 Low. Evidence: 11 CONFIRMED, 1 PLAUSIBLE. No Critical findings. No committed secrets found.

## 2. Threat model

### Assets

| Asset | Why it matters | Evidence |
| --- | --- | --- |
| npm publish right for `legal-markdown-js` (`NPM_TOKEN`) | Every `npm install` consumer runs the published code and its `postinstall` | CONFIRMED - `.github/workflows/release.yml:79` |
| `RELEASE_TOKEN` (PAT, falls back to `GITHUB_TOKEN`) with `contents: write` | Can push to `main`, create tags and releases | CONFIRMED - `release.yml:30`, `release.yml:78` |
| `HOMEBREW_TAP_TOKEN` | Write access to `petalo/homebrew-legal-markdown`; controls what `brew install legal-md` delivers | CONFIRMED - `release.yml:193-199` |
| GitHub release assets (`legal-md-macos-arm64`, `legal-md-macos-x64`, `install.sh`, zips) | Executed directly by users through Homebrew and `curl ... \| sh` | CONFIRMED - `release.yml:159-189`, `README.md:71` |
| GitHub Pages site (hosted playground) | Public web origin serving the browser bundle | CONFIRMED - `.github/workflows/pages.yml` |
| Operator's filesystem and network position | The CLI reads and writes files and makes network requests with the operator's privileges | CONFIRMED - see S1 |
| Document content (contracts, party data) | Confidential legal text and personal data pass through temp files and outputs | CONFIRMED - see S6 |

### Surfaces

| Surface | Entry point | Validation that exists |
| --- | --- | --- |
| Markdown body | `src/cli/service.ts:190`, `processLegalMarkdown` | None for raw HTML; passes through `marked` unchanged (`src/extensions/generators/html-generator.ts:212`) |
| YAML frontmatter | `src/core/parsers/yaml-parser.ts:186` | Size, depth and alias limits; `js-yaml` 4 safe schema (CONFIRMED, held up) |
| `force_commands` frontmatter key | `src/core/parsers/force-commands-parser.ts:114` | Partial: `css` and `outputPath` reject `..` and a leading `/`; `output` is not checked (`force-commands-parser.ts:330-339`) |
| `meta-yaml-output`, `meta-json-output`, `meta-output-path` frontmatter keys | `src/core/exporters/metadata-exporter.ts:90-92` | None on the main document; filtered only from imported files |
| `@import` directives | `src/plugins/remark/imports.ts:445` | Depth limit and cycle detection only; no path containment |
| Images and logos referenced by document or CSS | `src/extensions/generators/docx/html-to-docx.ts:340-373`, `src/extensions/generators/pdf-generator.ts:832-842`, `docx-generator.ts:150-173` | PNG magic and 500 KB limit for logos; nothing for DOCX images |
| CLI arguments and stdin | `src/cli/index.ts` | Operator-controlled, trusted |
| Environment variables | `src/config/index.ts:58-110` | Allow-listed values for enums; paths taken as-is (operator-controlled) |
| Config files in the working directory | `src/config/index.ts:18-25`, `:151` | `legalmd.config.js` and `legalmd.config.ts` are executed as code by cosmiconfig; schema validation applies afterwards |
| Local HTTP (playground) | `src/cli/playground/index.ts:182-184`, `scripts/web-serve.cjs:75-76` | Path containment in filesystem mode; no bind address, no auth |
| npm lifecycle scripts | `package.json:25` (`postinstall`) | None; runs for every consumer |
| CI triggers | `push`, `pull_request`, `release: created`, `workflow_dispatch` | No `pull_request_target`; no untrusted event text in `run:` blocks (CONFIRMED, held up) |

### Actors

| Actor | Reaches |
| --- | --- |
| Document or template author (may be a third party: counterparty, template vendor, end user of a service that wraps the library) | Markdown body, frontmatter, imports, image references. The project's own architecture doc says "Legal Markdown JS processes untrusted markdown/YAML supplied by authors" (`docs/architecture/13_security.md:11`) |
| Operator (runs the CLI or embeds the library) | CLI args, env, config files, output paths |
| Other local user on a shared host | Shared temp directories, `/tmp/legal-md` during install |
| Network peer on the same LAN | Playground port 7891-7900 |
| Outside contributor (fork pull request) | `ci.yml` only, read-only token, no secrets |
| Maintainer or collaborator with write access | `main`, releases, all workflows |
| Upstream package or action maintainer (or whoever compromises one) | Code executed in CI, in release jobs, and on consumers' machines |
| npm, Homebrew and `curl \| sh` consumers | Receive whatever the release pipeline publishes |

### Trust boundaries

1. Document author -> operator's process. Declared untrusted in `13_security.md`, treated as fully trusted in code. This is the main gap (S1, S2). CONFIRMED.
2. Registry and action code -> release job holding publish credentials (S3). CONFIRMED.
3. Release pipeline -> end users' machines, with no verifiable link between source and binary (S4). CONFIRMED.
4. Published package -> consumer's host at install time (S7). CONFIRMED.
5. Process -> shared temp directory (S6). CONFIRMED.
6. Loopback service -> LAN (S9). CONFIRMED.

Assumption recorded (no user was available to ask): the audit takes the project's own statement that documents may be untrusted at face value. If the maintainer's real position is "documents are always authored by the operator", S1 and S2 drop to Medium and the fix becomes a documentation change.

## 3. AuthN/AuthZ matrix

The tool has no user accounts, sessions or roles. The matrix below covers every operation that has a privilege dimension.

| Operation | Actor | Enforcement point |
| --- | --- | --- |
| Read input, write output | Operator | OS file permissions only (by design) |
| Read arbitrary file through `@import` | Document author | MISSING - `src/plugins/remark/imports.ts:445-460` |
| Read arbitrary file or URL as a DOCX image | Document author | MISSING - `src/extensions/generators/docx/html-to-docx.ts:355-370` |
| Write metadata export to a chosen path | Document author | MISSING for the main document - `src/core/exporters/metadata-exporter.ts:96-133`; enforced for imported files only - `src/core/utils/reserved-fields-filter.ts:52-54` |
| Turn on export, PDF, HTML, DOCX, debug; set output name | Document author (`force_commands`) | Partial - `src/core/parsers/force-commands-parser.ts:319-345` |
| Override protected flags (`stdin`, `no-imports`, ...) | Document author | Enforced - `force-commands-parser.ts:72-83`, `:324` |
| Override reserved fields from an imported file | Imported-file author | Enforced - `src/core/utils/reserved-fields-filter.ts:39-87` |
| Execute JS config from the working directory | Whoever controls the working directory | MISSING (conventional; see section 8) - `src/config/index.ts:23-24` |
| HTTP GET on the playground | Any network peer | MISSING - `src/cli/playground/index.ts:184`, `scripts/web-serve.cjs:75` |
| Path containment for playground static files | Any network peer | Enforced in filesystem mode - `src/cli/playground/index.ts:101-111` |
| Run CI on a pull request | Outside contributor | Enforced by GitHub: `pull_request` trigger, read-only token, no secrets - `.github/workflows/ci.yml:6` |
| Publish to npm | Push to `main` | GitHub branch settings (not visible in the repo) plus `NPM_TOKEN`; no environment gate - `release.yml:20-80` |
| Upload release assets, push to Homebrew tap | Anyone who can create a release | Repository write access only; no environment gate - `release.yml:83-221` |
| Deploy Pages | Push to `main` or manual dispatch | `github-pages` environment - `pages.yml:60-62` |

## 4. Coverage accounting

- Snapshot: commit `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52`, clean tree at start. The only files this audit created are this report and its sidecar, both left uncommitted.
- Platform and toolchain: Darwin 27.0.0, Node v24.21.0, npm 11.19.0, git 2.54.0, gitleaks 8.30.1, bun present but not used.
- `node_modules` is absent and was not installed (the audit spec forbids installs and builds). Nothing in the project was executed. All behaviour claims come from reading code; findings that depend on runtime behaviour I could not observe are labelled PLAUSIBLE.

### Exclusion required by the maintainer

By maintainer instruction, the contents of `tests/` (about 1.9 MB: `tests/golden/fixtures`, `tests/golden/html-snapshots`, `tests/fixtures`, `tests/unit`, `tests/integration`, `tests/e2e`) and the sample documents under `examples/` were **not read**. They were listed and included in the secret scans (gitleaks and pattern greps cover all tracked files and history). Test file names were grepped to check whether tests exercise specific behaviours. No test or fixture file was opened.

### What was read

| Area | Depth |
| --- | --- |
| `.github/workflows/*.yml`, `.github/dependabot.yml`, `.releaserc.json`, `audit-ci.json`, `.husky/*`, `.env.example`, `.gitignore`, `package.json` | Full |
| `package-lock.json` | Parsed programmatically (install scripts, resolved hosts, integrity, licenses, reverse dependencies) |
| `scripts/postinstall.cjs`, `scripts/install.sh`, `scripts/web-serve.cjs`, `scripts/embed-web-assets.ts` | Full |
| Other `scripts/*` | Grep for download, exec, sudo, eval and network patterns; not read line by line |
| `src/cli/playground/index.ts`, `src/cli/main.ts`, all four files in `src/extensions/generators/pdf-connectors/`, `src/config/index.ts`, `src/config/runtime.ts`, `src/utils/cosmiconfig-shim.ts` | Full |
| `src/extensions/generators/pdf-generator.ts`, `html-generator.ts`, `docx-generator.ts`, `docx/html-to-docx.ts`, `src/plugins/remark/imports.ts`, `src/core/parsers/force-commands-parser.ts`, `src/core/parsers/yaml-parser.ts`, `src/core/exporters/metadata-exporter.ts`, `src/core/utils/reserved-fields-filter.ts`, `src/cli/index.ts`, `src/cli/service.ts`, `src/utils/archive-manager.ts`, `src/utils/file-system.ts`, `src/extensions/handlebars-engine.ts`, `src/extensions/remark/legal-markdown-processor.ts`, `src/web/src/components/PreviewPanel.tsx`, `src/web/standalone.html`, `vite.config.ts` | Security-relevant sections |
| Rest of `src/` (about 1.15 MB in total) | Sink-driven grep sweep only: process spawning, `eval`/`Function`, servers, network calls, filesystem reads and writes, temp files, randomness, hashing, `process.env`, HTML injection, storage, telemetry |
| `docs/reference/security.md`, `docs/architecture/13_security.md` | Full |
| `docs/development/release-process.md` | Sections on branch protection and secrets |
| Other `docs/`, `README.md`, `CHANGELOG.md`, `llms.txt` | Grep for install commands, tokens, provenance, signing and security claims |
| `DEAD-CODE-AUDIT.md` | Not read |

This is narrower than "read all of `src/`". The grep sweep is a reasonable net for system-level sinks but would miss logic flaws inside the template, clause and header processors; those belong to the codebase audit.

### Scanners and advisory lookups

| Tool | Command | Result |
| --- | --- | --- |
| npm audit (all) | `npm audit --package-lock-only --json` | Ran. 61 vulnerabilities: 6 critical, 30 high, 23 moderate, 2 low; 1302 packages |
| npm audit (prod) | `npm audit --package-lock-only --omit=dev --json` | Ran (first attempt failed with a registry network error, second succeeded). 22 vulnerabilities: 2 critical, 14 high, 5 moderate, 1 low |
| GitHub advisory text | `gh api /advisories/<id>` | Read for GHSA-p8wg-vrv2-v86f, GHSA-2w6w-674q-4c4q, GHSA-8r5x-fm3f-whwj. BLOCKED (network timeout) for GHSA-3mfm-83xf-c92r and GHSA-9cx6-37pm-9jff |
| gitleaks (history) | `gitleaks git --redact=100 --log-opts="--all" .` | Ran. 282 commits, 1 hit, false positive (below) |
| gitleaks (tree) | `gitleaks dir --redact=100 .` | Ran. Same single hit |
| Key-format sweep | `git grep` and `git log --all -p -G` for AWS, GitHub, npm, Slack, Google and PEM private-key formats | Ran. 0 hits in tree and history |
| osv-scanner | `osv-scanner --lockfile=package-lock.json` | BLOCKED - not installed |
| actionlint, zizmor | `actionlint .github/workflows/*.yml`; `zizmor .github/workflows` | BLOCKED - not installed; workflows reviewed by hand |
| semgrep, trufflehog | `semgrep --config p/security-audit src scripts`; `trufflehog git file://.` | BLOCKED - not installed |

### Blind spots

- GitHub repository settings (branch protection, required checks, environment rules, secret scopes, who can create releases) are not visible from the checkout. `docs/development/release-process.md:317-327` describes intended rules, with check names for Node 16/18/20 that no longer match `ci.yml` (Node 20 and 22).
- The Homebrew tap repository `petalo/homebrew-legal-markdown` and its formula were not inspected.
- The published npm tarball was not compared against the repository.
- No dynamic testing: the PDF, playground and import behaviours were not exercised.
- Windows paths (`shell: true` in `web-serve.cjs:126`, `start "<url>"` in `playground/index.ts:78`) were read but not analysed in depth.

## 5. Findings by hunt category

### 5.1 Secrets

No finding. gitleaks reported one hit, `generic-api-key` at `docs/features/yaml-frontmatter.md:332` (commit `a4dae11`). It is a commented documentation example of the form `sk_live_…1234` (16 characters, a literal placeholder). NOT REPRODUCED as a real secret. The only env-style file ever tracked is `.env.example`, which holds commented, non-secret settings. Debug logging of metadata is gated behind `--debug` and goes to stderr.

### 5.2 AuthN/AuthZ coverage

#### S9 - Low - Playground servers listen on all interfaces

- Location: `src/cli/playground/index.ts:184` (`server.listen(port, ...)` with no host); `scripts/web-serve.cjs:75-76` (`python3 -m http.server <port> --directory <dir>`, which binds all interfaces by default) and `scripts/web-serve.cjs:115`.
- Asset -> actor -> path: playground process and whatever directory it serves -> any host on the same network -> TCP 7891-7900.
- Evidence: CONFIRMED (code). The console message says `http://localhost:<port>`, so the operator has no hint that the port is reachable from the LAN.
- Blast radius: small today. Embedded mode serves only bundled public assets; filesystem mode has a correct containment check (`playground/index.ts:101-111`). `legal-md-playground --dir=<path>` (`web-serve.cjs:174-177`) serves any directory the operator names to the whole network.
- Cross-reference for the codebase audit (not counted here): in embedded mode the handler looks up `assetMap[urlPath]` on a plain object (`playground/index.ts:133-140`). A request target that resolves to an inherited key such as `__proto__` would reach `Buffer.from(undefined, 'base64')` and throw inside the request listener. PLAUSIBLE, not tested. Also, the Node fallback in `web-serve.cjs:77-118` joins the raw URL path without containment, but the loop returns after the first `spawn` (`:158`), so the fallback is not reached in practice.
- Recommended direction: bind to `127.0.0.1` in both servers (`server.listen(port, '127.0.0.1')`, `--bind 127.0.0.1` for Python). Add an explicit `--host` flag for people who want LAN access.

### 5.3 Input-trust coverage

#### S1 - High - Untrusted documents have no enforcement layer, and the security doc lists controls that do not exist

- Asset -> actor -> path: operator's files and filesystem integrity -> author of a document, template or imported fragment -> the document itself, processed with `legal-md` or the library API.
- Evidence: CONFIRMED for each link below by reading the code. The end-to-end write chain (third bullet) is PLAUSIBLE: every step was read, but it was not run.

What a document can do, with no flag from the operator:

- Read any file the process can read. `@import` resolves the path with `path.resolve(context.basePath, directive.filePath)` and reads it (`src/plugins/remark/imports.ts:445-460`, `:596-607`). Absolute paths and `..` are accepted. The content lands in the output.
- Read any local file or fetch any URL when DOCX is produced: `loadImageData` takes `<img src>` as an absolute path, a relative path or an `http(s)` URL, with no size limit or timeout (`src/extensions/generators/docx/html-to-docx.ts:340-373`).
- Write YAML or JSON to a path it chooses. `force_commands: --export-json` sets `exportMetadata = true` (`src/core/parsers/force-commands-parser.ts:408-421`); `exportMetadata` then takes `meta-output-path`, `meta-yaml-output` and `meta-json-output` from the same frontmatter, creates directories recursively and writes (`src/core/exporters/metadata-exporter.ts:90-133`, `:145-158`). The written content is the document's own metadata, so the author controls it. Reserved-field filtering protects these keys only when they come from an imported file (`src/core/utils/reserved-fields-filter.ts:52-54`), not from the main document.
- Choose the output file name without a path check. `validateAndFilterCommands` validates `css` and `outputPath` only (`force-commands-parser.ts:330-339`); `--output-name` maps to `output` and is not checked. The existing check also misses Windows drive paths.
- Switch output formats and debug logging on (`force-commands-parser.ts:241-298`).
- Make the process fetch a URL through `--logo-filename: http://...` in a CSS file selected by `force_commands --css` (`src/extensions/generators/pdf-generator.ts:832-842`, `:236-252`; redirects are followed without limit).

What the documentation says instead:

- `docs/reference/security.md:100-106` marks Code Injection, Path Traversal, XSS, DoS and Info Disclosure as "Implemented".
- `security.md:293-298` and `:541-550` document CLI flags `--restrict-paths`, `--no-absolute-paths`, `--validate-imports`, `--strict-security`, `--timeout`, `--max-file-size`. None exists: `grep -rn 'restrict-paths\|no-absolute-paths\|validate-imports\|strict-security' src` returns nothing.
- `security.md:528-537` and `:838-841` document `LEGAL_MD_SECURITY_STRICT`, `LEGAL_MD_ALLOWED_PATHS`, `LEGAL_MD_MAX_FILE_SIZE`, `LEGAL_MD_AUDIT_LOG`, `LEGAL_MD_SECURITY_LOCKDOWN`, `LEGAL_MD_BLOCK_ALL_IMPORTS`, `LEGAL_MD_DISABLE_HELPERS`. The only environment variables the source reads are `CI`, `NODE_ENV`, the Windows program-path variables, and the developer overrides in `src/config/index.ts:58-102`.
- `security.md:168-172` says `force_commands`, `meta-yaml-output` and `__proto__` in frontmatter are "automatically filtered". For the main document, `force_commands` is the feature and `meta-*-output` is honoured.
- `security.md:310-314` lists `@@include /etc/passwd` as a blocked pattern. The classes it shows (`SecureFileSystem`, `ImportValidator`, `FrontmatterSecurity`, `HTMLEncoder`, `PDFEncoder`, `SecurityMonitor`) do not exist in `src/`.
- `docs/architecture/13_security.md:35-36` says "Archive manager ... never deletes source files". `src/utils/archive-manager.ts:226` renames the source and `:263` unlinks it.
- `13_security.md:22-23` says HTML and PDF output "avoid injecting raw script blocks". Raw HTML passes through `marked` (see S2).

- Blast radius: anyone who followed the documented "production" guidance (the doc includes Docker, Kubernetes and rate-limit examples) and processes third-party documents has none of the protections they were told about. A hostile document can copy readable files into its output and overwrite or create YAML/JSON files anywhere the process can write.
- Recommended direction: decide the trust model and make code and docs agree. If documents may be untrusted: add an import root (default: the input file's directory; reject absolute paths and escapes after `realpath`), apply the same root to DOCX images, CSS and logos, refuse `meta-output-path` and `--output-name` values that leave the output directory, and add an explicit operator flag to disable `force_commands`. Then rewrite `security.md` to describe only what exists. If documents are always trusted: say so at the top of both security docs and delete the fictional controls. The individual path checks are codebase-audit items; this finding is about the missing layer and the false assurance.
- Acceptance check (fails now, passes once fixed):
  1. `for f in restrict-paths no-absolute-paths validate-imports strict-security; do grep -q -- "--$f" docs/reference/security.md && ! grep -rq -- "$f" src && echo "documented-but-missing: $f"; done` must print nothing.
  2. `d=$(mktemp -d) && mkdir "$d/in" && echo CANARY-OUTSIDE > "$d/secret.md" && printf '@import ../secret.md\n' > "$d/in/doc.md" && legal-md "$d/in/doc.md" | grep -c CANARY-OUTSIDE` must print `0` under the default or the documented restricted mode.

#### S2 - High - Unsanitized document HTML is rendered in headless Chrome with the sandbox disabled

- Location: `src/extensions/generators/pdf-generator.ts:374-382` (`--no-sandbox`, `--disable-setuid-sandbox`, `--no-zygote`, `--single-process`), `:804-808` (`page.goto('file://...', { waitUntil: ['load', 'networkidle0'] })`); `src/extensions/generators/pdf-connectors/system-chrome-connector.ts:123-130` (`--no-sandbox`, `file://` URL); `src/extensions/generators/html-generator.ts:212` (`marked.parse` with no sanitizer), `:362` and `:370` (metadata values and title interpolated into HTML without escaping).
- Asset -> actor -> path: local files, internal network endpoints and the host itself -> document author -> raw HTML in the markdown body -> temp HTML file -> Chrome with JavaScript on, network on, `file://` origin, no sandbox.
- Evidence: PLAUSIBLE. The flags, the missing sanitizer and the `file://` load are CONFIRMED in code. The consequences were not exercised: a document containing `<iframe src="file:///etc/hosts">` or `<iframe src="http://internal-host/">` is expected to have that content printed into the PDF, and `<img src="http://...">` to produce outbound requests from the operator's network position. With the sandbox off, any renderer bug in the installed Chrome is host code execution.
- Why the flags are there: `--no-sandbox` is the usual workaround for running Chrome as root in containers. It is applied unconditionally, including on macOS desktops.
- Blast radius: every `--pdf` run on a third-party document. The hosted and local playgrounds are less exposed: `src/web/src/components/PreviewPanel.tsx:83-96` renders into an iframe with `sandbox="allow-same-origin allow-scripts"`, which the comment itself says adds no protection; content there is pasted by the user, and the origin holds no credentials or storage.
- Recommended direction: keep the sandbox on by default and add an opt-out (`LEGAL_MD_CHROME_NO_SANDBOX=1` or a config key) for containers. Before rendering untrusted input, disable JavaScript (`page.setJavaScriptEnabled(false)`), block every request that is not the temp file or a `data:` URL (`page.setRequestInterception`), and escape `title` and metadata values. Offer an HTML sanitizing step (allow-list) for raw HTML in markdown. The system-chrome path has no interception API, so it needs the sanitizer.
- Acceptance check (fails now, passes once fixed):
  1. `grep -n -- "'--no-sandbox'" src/extensions/generators/pdf-generator.ts src/extensions/generators/pdf-connectors/system-chrome-connector.ts` shows the flag only behind an explicit opt-in.
  2. `printf '# t\n\n<iframe src="file:///etc/hosts" width="600" height="300"></iframe>\n' > /tmp/s2.md && legal-md /tmp/s2.md /tmp/s2.pdf --pdf && pdftotext /tmp/s2.pdf - | grep -c localhost` must print `0`.

### 5.4 Supply chain

#### S3 - Medium - Release jobs expose publishing credentials to dependency code and to actions on mutable tags

- Location: `.github/workflows/release.yml`.
- Asset -> actor -> path: npm publish right, `main` branch, release assets, Homebrew tap -> a compromised npm dependency (1302 packages in the lockfile) or a compromised action tag -> code that runs inside the two release jobs.
- Evidence: CONFIRMED (workflow lines).
  - `release.yml:27-30`: `actions/checkout@v6` with `token: ${{ secrets.RELEASE_TOKEN || secrets.GITHUB_TOKEN }}` and no `persist-credentials: false`. The PAT stays in `.git/config` while `npm ci` (lifecycle scripts enabled), the build and the whole test suite run (`:40-68`).
  - `release.yml:76-80`: `npx semantic-release` publishes from the same workspace, after all of that code has run. `NPM_TOKEN` is scoped to this one step, which is good, but anything that ran earlier could have altered `dist/` or `node_modules/.bin`.
  - `release.yml:10-14`: `contents: write`, `issues: write`, `pull-requests: write`, `id-token: write` are set at workflow level and apply to both jobs.
  - `release.yml:102`: `oven-sh/setup-bun@v2` (third party, mutable tag, installs the latest bun) runs in the job that compiles the macOS binaries (`:108`) and later pushes to the tap with `HOMEBREW_TAP_TOKEN` (`:191-221`).
  - `release.yml:116-189`: seven uses of `actions/upload-release-asset@v1`, an action GitHub archived in 2021 and no longer maintains.
  - All actions in all three workflows are referenced by tag, none by commit SHA (`ci.yml:25,28,83`, `pages.yml:22,25,37,55,68`, `release.yml:27,33,90,93,102,116-181`).
  - `release.yml:199`: the tap token is embedded in the clone URL and therefore stored in `tap/.git/config` for the rest of the step.
  - No npm provenance: `id-token: write` is granted but neither `.releaserc.json` nor `package.json` enables it.
- Blast radius: a malicious release reaches every npm, Homebrew and `curl | sh` user. It needs an upstream compromise, not a maintainer mistake, which is why this is Medium and not higher.
- Recommended direction: pin every action to a full commit SHA (Dependabot's `github-actions` ecosystem is already configured and will keep them updated). Set `persist-credentials: false` on checkout and pass the token only to the release step. Split the job: build and test with `contents: read` and no secrets, hand `dist/` over as an artifact, publish in a second job behind a protected environment. Move permissions to job level. Replace `upload-release-asset@v1` with `gh release upload`. Pin the bun version. Use npm trusted publishing with provenance in place of a long-lived `NPM_TOKEN`. Use a deploy key or fine-grained token limited to the tap repository, passed through a credential helper.

#### S4 - Medium - Binaries and installer cannot be verified by the people who run them

- Location: `scripts/install.sh:26-33`, `README.md:71`, `.github/workflows/release.yml:107-108`, `:159-189`, `package.json:44-47`.
- Asset -> actor -> path: end users' machines -> anyone who can replace a release asset (a compromised `RELEASE_TOKEN`, a collaborator account, or the path in S3) -> `curl -fsSL .../releases/latest/download/install.sh | sh` -> binary copied to `/usr/local/bin`.
- Evidence: CONFIRMED.
  - `install.sh` downloads `legal-md-macos-<arch>` from `releases/latest` and installs it with no checksum or signature check (`:26-33`).
  - The installer is itself fetched from the same mutable location.
  - Binaries are cross-compiled on `ubuntu-latest` with `bun build --compile` and uploaded unsigned and un-notarized. No checksum file and no build attestation is published.
  - `install.sh:29-33` downloads to the fixed path `/tmp/legal-md`, then `chmod +x` and `mv`. On macOS `/tmp` is shared by all local users; a second local user can pre-create or swap that file between download and move. This matters most when the script runs under `sudo`, which writing to `/usr/local/bin` often requires.
  - Homebrew is better: the formula carries SHA-256 values computed in the same job (`release.yml:196-197`). They prove the download matches what the job built, not that the job built the right thing.
- Recommended direction: publish `SHA256SUMS` plus a GitHub artifact attestation (`actions/attest-build-provenance`) for each binary. Make `install.sh` download to `mktemp -d`, pin the version it installs and verify the checksum before moving. Document `gh attestation verify`. Sign and notarize the macOS binaries if a Developer ID is available.

#### S5 - Medium - Lockfile is stale and carries known advisories on shipped paths

- Location: `package-lock.json` (last release commit dated 2026-03-07; audit date 2026-12-01).
- Asset -> actor -> path: users of artifacts built from the lockfile (compiled binaries, Homebrew, the Pages bundle, the release zips) and CI itself -> document author or network peer -> vulnerable library code.
- Evidence: CONFIRMED against npm advisory data on 2026-12-01. Reachability was checked for the ones that matter:

| Package (locked version) | Scope | Advisories (examples) | Reachable here? |
| --- | --- | --- | --- |
| `handlebars` 4.7.8 | prod, direct, bundled | 11, including GHSA-2w6w-674q-4c4q and GHSA-8r5x-fm3f-whwj (critical, AST type confusion), GHSA-p8wg-vrv2-v86f (critical, own-property check bypass), GHSA-9cx6-37pm-9jff (high, DoS in compilation) | The AST advisories need an object passed to `compile()`; this project passes strings only (`src/extensions/handlebars-engine.ts:847-849`) - NOT REPRODUCED. GHSA-p8wg needs `allowProtoMethodsByDefault: true`, which is not set anywhere - NOT REPRODUCED. The compile-time DoS is reachable from document text but only crashes the current run. Advisory text for GHSA-3mfm-83xf-c92r and GHSA-9cx6-37pm-9jff could not be fetched (BLOCKED), so their reachability is unverified |
| `js-yaml` 4.1.1 | prod, direct, bundled | GHSA-h67p-54hq-rp68, GHSA-52cp-r559-cp3m, GHSA-5p4m-2wfm-xmqj, GHSA-2883-xcg3-v3hh (quadratic CPU via merge keys and `!!omap`) | Reachable from frontmatter. Partly contained by the 1 MB size limit and the 100-alias limit in `src/core/parsers/yaml-parser.ts:165-179`. Impact is CPU time in one run |
| `undici` 7.22.0 | prod, via `cheerio` | 30+ advisories, mostly WebSocket, cache and cookie handling | Not used: `cheerio.load` on a string only (`html-generator.ts:218`); `fetch` calls use Node's built-in |
| `cross-spawn` 7.0.6 | prod, via `js-beautify` -> `glob` -> `foreground-child` | GHSA-ghv9-86vm-4v8m (critical, Windows batch files) | Not used at run time by this project |
| `extract-zip` 2.0.1, `basic-ftp` 5.2.0, `ws` 8.19.0, `ip-address` 9.0.5, `zod` 3.25.76 | optional, via `puppeteer` / `@puppeteer/browsers` | GHSA-jmr9-qjv8-65gv, GHSA-7pqw-9j4j-h8q3 (symlink traversal on extraction) and others | `extract-zip` runs when Chrome is downloaded (see S7); the archive comes from Google's download host |
| `nanoid` 5.1.6 (via `docx`), `brace-expansion` 5.0.4, `minimatch` 10.2.4, `js-cookie` 3.0.5, `esbuild` 0.27.3 | prod, transitive | DoS-class and environment-specific | Not on a path fed by documents |
| `vitest` 4.0.18 (GHSA-5xrq-8626-4rwp, critical when the UI server listens), `vite` 7.3.1 (dev-server file read, several), `tar` 7.5.9, `lodash`, `postcss`, `flatted`, `markdown-it` and others | dev | 39 further entries | Developer machines and CI only. `npm run test:ui` and `npm run dev:web` start the affected servers |

- Why Medium: the critical advisories are not reachable through this project's use of the libraries. The reason it is not Low: the versions are frozen into the binaries and the Pages bundle, the gap is nine months, and Dependabot is configured weekly (`.github/dependabot.yml`) yet nothing has landed since March. Library consumers who install from npm resolve `^` ranges themselves and are not bound by this lockfile.
- Recommended direction: `npm update handlebars js-yaml`, then `npm audit fix`, then handle the semver-major ones (`@puppeteer/browsers` 3, `vitest` 4.1) deliberately. Find out why Dependabot pull requests are not arriving or not merging (see section 8). Cut a release so binaries and Pages pick up the fixes.

#### S7 - Medium - Published `postinstall` changes the consumer's system; PDF generation may run `npx` at run time

- Location: `package.json:25` (`"postinstall": "node scripts/postinstall.cjs || true"`), `package.json:209` (`"files"` includes `scripts`), `scripts/postinstall.cjs:89-146`, `:200-241`; `src/extensions/generators/pdf-generator.ts:563-575`.
- Asset -> actor -> path: every consumer's host or container image -> the package itself, at `npm install` -> lifecycle script.
- Evidence: CONFIRMED (code).
  - On Linux, if `apt-get` exists, the script runs `apt-get update` and `apt-get install -y` for 37 packages (`postinstall.cjs:94-140`). As root (the default in Docker builds and many CI images) this succeeds silently and changes the system. As a normal user it fails and is swallowed.
  - If `node_modules/puppeteer` sits beside the package (a repository checkout, or a non-hoisted layout), the script runs `npx puppeteer browsers install chrome` with `PUPPETEER_SKIP_DOWNLOAD=false` forced (`:216-229`). On macOS it always does so (`:200`) and also sets `PUPPETEER_DOWNLOAD_BASE_URL` (`:205-206`). This overrides the project's own `"puppeteer": { "skipDownload": true }` (`package.json:226-229`) and contradicts `docs/architecture/13_security.md:52-53`, which says such downloads "can be skipped via environment variables in hardened environments".
  - The script runs in this repository's own CI and release jobs through `npm ci`.
  - At run time, when no Chrome is found, `ensureChrome` spawns `npx puppeteer browsers install chrome` from the current directory (`pdf-generator.ts:563-575`). If `puppeteer` does not resolve from that directory (a global install is the usual case), `npx` will fetch whatever version is current on the registry and execute it.
- Blast radius: unrequested system changes and a 150 MB download during a dependency install; consumers who use `--ignore-scripts` are unaffected. The run-time `npx` path is unpinned code execution triggered by `--pdf`.
- Recommended direction: remove the `postinstall` hook. Offer the same logic as an explicit command (`legal-md setup-pdf`). Never call a package manager with `-y` from a lifecycle script. At run time, do not auto-install: fail with instructions, or call the already-resolved `@puppeteer/browsers` API from the installed dependency. If the hook stays, honour `PUPPETEER_SKIP_DOWNLOAD` and `CI`.

#### S8 - Low - CI security gate is ineffective; token permissions are wider than needed

- Location: `.github/workflows/ci.yml:9-13`, `:106-110`; `audit-ci.json`; `.github/workflows/pages.yml:8-11`.
- Asset -> actor -> path: the assurance that a merge has no known-vulnerable dependencies; the workflow token -> maintainers relying on a green check; code running in CI.
- Evidence: CONFIRMED.
  - `ci.yml:110`: `npx audit-ci --config audit-ci.json || echo "Security check completed with warnings"`. The `|| echo` makes the step always pass. `audit-ci` is not in `package.json` or the lockfile, so `npx` downloads the current release at run time and executes it.
  - `ci.yml:107`: `npm audit --audit-level high --omit=dev` is the only real gate. With today's advisory data it exits non-zero (22 production findings, see S5), so either the job is red on every pull request or it is not a required check. Dev dependencies, which include the release toolchain, are never gated.
  - `docs/development/development-guide.md:415` states "audit-ci: Fails CI on high/critical vulnerabilities", which is not what the workflow does.
  - `ci.yml:9-13` grants `pull-requests: write`, `statuses: write`, `checks: write` to both jobs; no step uses them. `pages.yml:8-11` gives `pages: write` and `id-token: write` to the build job, which runs `npm ci` and the build; only the deploy job needs them.
  - `ci.yml:83`: `codecov/codecov-action@v5` on a mutable tag (covered by S3's pinning fix).
- Recommended direction: add `audit-ci` to `devDependencies` and drop the `|| echo`, or remove the step and rely on `npm audit` with an explicit allow-list. Reduce `ci.yml` to `contents: read`. Move Pages permissions to the deploy job.

#### S11 - Low - Web-UI and dev-tool packages are production dependencies

- Location: `package.json:124-154`.
- Asset -> actor -> path: consumers' dependency trees -> any maintainer of the extra packages -> transitive install.
- Evidence: CONFIRMED. `react`, `react-dom`, `radix-ui`, `lucide-react`, `next-themes`, `sonner`, `tailwind-merge`, `class-variance-authority`, `clsx` and `react-resizable-panels` are imported only under `src/web/src/`, which Vite bundles at build time. `tsx` is not imported anywhere in `src/` or `scripts/` and brings `esbuild`, one of the two production packages with an install script. `jszip` has no direct import. `@types/js-beautify` is a type package. The production tree is 320 packages.
- Recommended direction: move the playground packages, `tsx` and `@types/*` to `devDependencies`; drop `jszip` if nothing needs it directly. Confirm with `npm pack --dry-run` and a clean install that the CLI still starts.

### 5.5 Crypto misuse

No finding. The project implements no cryptography, has no secrets to compare and no hashes guarding anything. `Math.random()` is used only for temp-file names (`src/cli/index.ts:593`, `system-chrome-connector.ts:117`, `weasyprint-connector.ts:61`); that weakness is part of S6. The release workflow's `sha256sum` (`release.yml:196-197`) is an appropriate primitive.

### 5.6 Data handling

#### S6 - Medium - Document content in predictable temp files with default permissions

- Location: `src/extensions/generators/pdf-connectors/system-chrome-connector.ts:113-120`, `:150`; `src/extensions/generators/pdf-connectors/weasyprint-connector.ts:59-67`, `:95-99`; `src/extensions/generators/pdf-generator.ts:764-767`, `:980-983`; `src/cli/index.ts:591-604`.
- Asset -> actor -> path: full rendered contract text and stdin input -> another local user on a shared Linux host or shared CI runner -> world-readable files in fixed directories under the system temp dir.
- Evidence: CONFIRMED (code).
  - Fixed, shared directories: `<tmpdir>/legal-md-system-chrome` and `<tmpdir>/legal-md-weasyprint`, created with `mkdir -p` and default mode. Files inside are written with default mode (0644 under the usual umask) and named with `Date.now()` and `Math.random()`.
  - If another user creates the directory first, they own it. They can read each input as it appears and replace it before the browser opens it, which changes the content of the resulting PDF. For a tool that produces contracts, that is an integrity problem as well as a confidentiality one.
  - The Puppeteer path writes `<cwd>/.temp/temp-<Date.now()>.html`. The name has millisecond resolution only, so two renders started in the same millisecond share a file (cross-reference for the codebase audit: possible content mix-up in batch mode). The `.temp` directory is never removed.
  - `--stdin` with a formatted output writes the input to `<tmpdir>/legal-md-stdin-<ts>-<rand>.md` with default mode.
  - Cleanup happens in `finally` blocks. A kill signal or crash leaves the files behind; the child-process spawns have no timeout (`system-chrome-connector.ts:132-148`, `weasyprint-connector.ts:78-94`), so a hung renderer keeps the file in place indefinitely.
  - On macOS the temp dir is per-user, so the cross-user part applies mainly to Linux.
- Recommended direction: create a private directory per run with `fs.mkdtemp(path.join(os.tmpdir(), 'legal-md-'))` (mode 0700), write files with mode 0600, remove the directory in `finally` and on `SIGINT`/`SIGTERM`, and add a timeout to the renderer processes. Use the same helper for all four call sites.

#### S10 - Low - Playground contacts Google Fonts; not documented

- Location: `src/web/src/index.css:1` (`@import url('https://fonts.googleapis.com/css2?...')`).
- Asset -> actor -> path: user's IP address and the fact that they use the tool -> Google -> a stylesheet and font request each time the playground loads, including the copy embedded in the compiled binary that commit `9a88f61` describes as self-contained.
- Evidence: CONFIRMED (source line). No mention of the request in `README.md`, `docs/architecture/06_web_interface.md` or `docs/development/bundling.md`. No other telemetry, analytics or third-party call was found in `src/`.
- Recommended direction: bundle the two font families (for example through `@fontsource/*`) or fall back to system fonts, so the local playground works offline and makes no outside request. Otherwise document it.

### 5.7 License conflicts

No finding. The project is MIT. Licenses in the lockfile: MIT (999), ISC (148), Apache-2.0 (52), BSD-2-Clause (29), BlueOak-1.0.0 (23), BSD-3-Clause (16), MPL-2.0 (12, dev only), plus small numbers of 0BSD, MIT-0, CC0-1.0, CC-BY-3.0/4.0, Artistic-2.0 and Python-2.0 (`argparse`, via `js-yaml`). `jszip` is dual `(MIT OR GPL-3.0-or-later)`, so MIT can be chosen. Two bundled entries have no license field in the lockfile. Nothing conflicts with MIT distribution through npm, binaries or Pages.

### 5.8 Process

#### S12 - Low - No vulnerability reporting channel

- Location: repository root and `.github/` (no `SECURITY.md`); `docs/reference/security.md:869-875`.
- Asset -> actor -> path: time to fix -> a researcher who finds an issue -> has only public issues to report through.
- Evidence: CONFIRMED. `ls SECURITY.md .github/SECURITY.md` finds nothing. The security doc's "Security Contacts" are `security@company.com`, `devops@company.com` and `legal@company.com`, which are placeholders.
- Recommended direction: add `SECURITY.md` with supported versions and a contact, enable GitHub private vulnerability reporting, and remove the placeholder contacts.

## 6. Supply-chain inventory

### Dependencies

- Lockfile: `package-lock.json`, lockfileVersion 3, committed, 1302 packages. All `resolved` URLs point to `registry.npmjs.org`. 157 entries have no `integrity` value; all 157 are `inBundle` (shipped inside `npm` and `@tailwindcss/oxide-wasm32-wasi`), which is normal.
- Install scripts in the lockfile: `esbuild` 0.27.3 (prod, through `tsx`), `puppeteer` 24.37.5 (optional), `fsevents` 2.3.3 and 2.3.2 (optional, macOS). Plus this package's own `postinstall` (S7) and `prepare: husky` (dev only).
- Flagged: `handlebars` 4.7.8, `js-yaml` 4.1.1 (S5); `tsx`, the React/Radix group, `jszip`, `@types/js-beautify` in `dependencies` (S11); `puppeteer` and `@puppeteer/browsers` 2.13.0 with vulnerable `extract-zip` 2.0.1 (S5, S7); `vitest` 4.0.18 and `vite` 7.3.1 dev servers (S5); `audit-ci`, used but not declared (S8).
- `overrides` (`package.json:230-233`) pin `serialize-javascript` and `minimatch`; `minimatch` 10.2.4 is itself now below a fixed version (GHSA-g3hv-75wg-m249).
- Clean in one line: `commander`, `chalk`, `cosmiconfig`, `cheerio` (parser use only), `marked`, `docx`, `unified`/`remark-*`, `@inquirer/prompts` have no advisory at their locked versions that applies to how they are used here.
- No vendored third-party code found. `src/generated/llms-txt.ts` and `src/cli/playground/embedded-assets.ts` are generated from the repository's own files.

### Actions

| Action | Ref | Where | Note |
| --- | --- | --- | --- |
| `actions/checkout` | `v6` | all workflows | Tag, not SHA; credentials persisted in release job (S3) |
| `actions/setup-node` | `v6` | all workflows | Tag |
| `codecov/codecov-action` | `v5` | `ci.yml:83` | Third party, tag; no token passed |
| `actions/configure-pages` | `v5` | `pages.yml:37` | Tag |
| `actions/upload-pages-artifact` | `v4` | `pages.yml:55` | Tag |
| `actions/deploy-pages` | `v4` | `pages.yml:68` | Tag |
| `oven-sh/setup-bun` | `v2` | `release.yml:102` | Third party, tag, unpinned bun version, in the binary-building job (S3) |
| `actions/upload-release-asset` | `v1` | `release.yml:116-181` | Archived upstream (S3) |

### Scripts shipped in the npm package (`"files": ["dist", "scripts", ...]`)

- `scripts/postinstall.cjs` - runs on install (S7).
- `scripts/web-serve.cjs` - `legal-md-playground` bin (S9).
- `scripts/install.sh` - release asset (S4). `scripts/install-from-npm-osx.sh` - pipes the Homebrew installer from `raw.githubusercontent.com/Homebrew/install/HEAD` (`:154`) and runs `npm install -g`; it is a convenience script the user must choose to run.
- `scripts/cli-audit.sh` - developer tool; uses `eval` on its own variables and fixed `/tmp/audit_stderr_cap`; shipped to consumers for no reason. The remaining build scripts make no network calls.

## 7. What held up

- No secrets in the tree or in 282 commits of history (gitleaks plus key-format sweeps). `.env*` is ignored except `.env.example`.
- YAML parsing uses `js-yaml` 4 `load` with a custom schema built on safe types, plus explicit size (1 MB), depth (20) and alias (100) limits (`src/core/parsers/yaml-parser.ts:165-196`).
- Reserved-field filtering stops imported files from setting `force_commands`, `meta-*-output` and header configuration (`src/core/utils/reserved-fields-filter.ts:39-87`), and `force_commands` cannot override the protected processing flags (`force-commands-parser.ts:72-83`).
- External programs are started with `spawn`/`execFile` and argument arrays, never through a shell with document data (`system-chrome-connector.ts:133`, `weasyprint-connector.ts:79`, `pdf-generator.ts:568`). The one `exec` with a string (`playground/index.ts:73-80`) takes a URL built from a parsed integer port.
- Playground filesystem mode normalizes and contains request paths correctly (`playground/index.ts:101-111`).
- Handlebars runs in an isolated instance (`Handlebars.create()`), compiles strings only and leaves prototype access at the safe defaults, which is why the critical Handlebars advisories do not apply.
- CI uses `pull_request`, not `pull_request_target`; no workflow interpolates pull-request, issue or commit text into a `run:` block. The single interpolation, `VERSION=${{ steps.package-info.outputs.version }}` (`release.yml:195`), comes from the repository's own `package.json`.
- `NPM_TOKEN` and `HOMEBREW_TAP_TOKEN` are each scoped to one step, not to the job.
- Pages deployment uses the `github-pages` environment and OIDC.
- Logo loading validates PNG magic bytes and a 500 KB limit, for local files and downloads (`pdf-generator.ts:175-216`, `:260-306`).
- No telemetry or analytics. No home-grown cryptography.
- Dependabot is configured for both npm and GitHub Actions.

## 8. Open questions (maintainer only)

1. Trust model: are documents ever processed from people other than the operator (template marketplaces, counterparties, a hosted service)? The answer sets the severity of S1 and S2 and decides between enforcing limits and rewriting the docs.
2. Is the `CI / Security Audit` job a required check? With current advisory data its first step should fail. If pull requests are still merging, the gate is advisory only.
3. Why has no dependency update landed since 2026-03-07 with weekly Dependabot configured? Are the pull requests open and unmerged, or is Dependabot disabled in the repository settings?
4. What is `RELEASE_TOKEN`: a classic PAT (which scopes, whose account) or a fine-grained token? Does it bypass branch protection on `main`? What is the scope of `HOMEBREW_TAP_TOKEN`?
5. Is `NPM_TOKEN` an automation token that bypasses 2FA? Would npm trusted publishing be acceptable?
6. Who can create a GitHub release? That action alone triggers the binary build and the tap push.
7. Is the unconditional `--no-sandbox` there for a specific environment (Docker as root)? Would an opt-in break a known user?
8. Is executing `legalmd.config.js` / `legalmd.config.ts` from the working directory intended? It matches other tools' conventions, but it means running `legal-md` inside an untrusted checkout runs that checkout's code. Dropping the two JS entries from `SEARCH_PLACES` would remove the surface.
9. Is an Apple Developer ID available for signing and notarizing the macOS binaries?
10. Should `docs/reference/security.md` be treated as aspirational design notes? If so it should be moved out of the reference section and labelled as not implemented.
