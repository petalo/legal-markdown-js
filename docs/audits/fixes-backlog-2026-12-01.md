# Fixes backlog: legal-markdown-js, 2026-12-01

## 1. Run header

- **Location:** flat in `docs/audits/` because the inputs span two run directories (mixed provenance): `docs/audits/2026-12-01-42d91c9/` (first run, five audits) and `docs/audits/2026-12-01-42d91c9-2/` (second run, two follow-up passes). This backlog supersedes `docs/audits/2026-12-01-42d91c9/fixes-backlog-2026-12-01.md`, which is left in place; F numbers here are new and do not match that file.
- **Snapshot:** `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52` (short `42d91c9`, package 4.3.0, branch `diegomarino/audit-dic-2026`), **clean** tree at preflight. Re-checked after each audit returned: same SHA, no tracked-file changes, no drift.
- **Suite status:** complete. First run: five of five selected audits passed validation. Second run, asked for by the maintainer to widen coverage at the same snapshot: a full-source, executing security pass (keeps S1 to S12, adds S13 to S16, and supersedes the first security report, which is not an input here) and a codebase pass scoped to the golden corpus and pipeline tests (adds C75 to C95 and a section of corrections to C1 to C74). Both passed validation. None failed, none quarantined.
- **Skipped:** the diff-scoped change audit. The branch is identical to `main`, so the diff is empty and the audit was not offered.
- **Unavailable:** none.
- **Dispatch:** parallel in both runs, one fresh-context worker per audit. Each second-run worker read only the first-run report of its own type.
- **Model and effort:** the maintainer asked for Fable 5.1. This harness offers only one Fable model, Fable 5.2 (`claude-fable-5-2`), so all seven workers ran on that. Effort: worker default, no override.

| Audit | Report | Findings | Critical / High / Medium / Low | Validator | Model | Effort |
| --- | --- | --- | --- | --- | --- | --- |
| codebase (pass 1, whole repo) | `docs/audits/2026-12-01-42d91c9/codebase-audit-2026-12-01.md` | 74 | 1 / 27 / 40 / 6 | ok | Fable 5.2 | default |
| codebase (pass 2, golden corpus and pipeline tests) | `docs/audits/2026-12-01-42d91c9-2/codebase-audit-2026-12-01.md` | 21 | 0 / 6 / 14 / 1 | ok | Fable 5.2 | default |
| docs | `docs/audits/2026-12-01-42d91c9/docs-audit-2026-12-01.md` | 40 | 2 / 27 / 10 / 1 | ok | Fable 5.2 | default |
| process | `docs/audits/2026-12-01-42d91c9/process-audit-2026-12-01.md` | 24 | 3 / 8 / 10 / 3 | ok | Fable 5.2 | default |
| security (pass 2, supersedes pass 1) | `docs/audits/2026-12-01-42d91c9-2/security-audit-2026-12-01.md` | 16 | 0 / 3 / 8 / 5 | ok | Fable 5.2 | default |
| ux | `docs/audits/2026-12-01-42d91c9/ux-audit-2026-12-01.md` | 25 | 1 / 3 / 20 / 1 | ok | Fable 5.2 | default |

Source findings: 200 (193 CONFIRMED, 7 PLAUSIBLE). Backlog entries: 110 (6 Critical, 46 High, 49 Medium, 9 Low). Every source finding is cited by at least one entry; S1 is cited by two because it spans both the write and the read side of the missing trust layer. The first-run security report is superseded and not counted.

**Scope instructions from the maintainer (they override the specs where they conflict):**

- First run: tests and fixtures were not read wholesale. Every worker skipped the contents of `tests/` and the sample documents under `examples/`, opening individual files only to verify a specific finding. Second run: the codebase pass read all of `tests/golden` (64 fixtures, 305 files) and about 30,000 lines of pipeline tests. Still unread: `examples/` and the tests for CLI plumbing, config, generator I/O, playground, archive, batch and e2e.
- The maintainer focus is Markdown AST parsing and the processing pipeline that follows it (substitutions and alterations). The first codebase pass produced C68 to C74 and a 17-step map of every place document text is rewritten (its section 2); the second pass mapped golden coverage against those 17 steps (its section 2) and recorded test evidence for 33 earlier findings (its section 5). Those findings are fix group C below.

**Coverage limits that carry into this backlog:**

- Security pass 2 read all 161 `src/` files, but split between the lead and two delegated readers; leads that became findings were run or line-checked by the lead. It did not re-read the workflows, `scripts/postinstall.cjs` or the lockfile, so S3, S4, S7, S8 and S12 carry first-pass evidence. The Chrome-rendering half of S2 is still unverified (testing stopped, see side effects), so S2 stays PLAUSIBLE.
- Nothing was run on Linux, Windows, Node 18/20/22, WeasyPrint, the released binaries, the published npm tarball, or the install scripts. Release behaviour that depends on repository secrets was read, not observed. The new product defects C75 to C87 were observed in Markdown and HTML only, not in PDF or DOCX.
- The playground was not rendered in a browser by the UX audit; the codebase audit did exercise it with Chrome.

**Drift events:** none.

**Repair events:** none. All seven reports passed `validate-report.mjs` on first submission.

**Side effects outside the worktree (reported by the workers):**

- The UX worker stopped its test servers with `pkill -f web-serve.cjs` and `pkill -f "http.server 78"` / `"http.server 79"`, and a codebase sub-audit ran `pkill -f "dist/bin/legal-md --docx"`. These patterns are machine-wide; a matching process from another session could have been killed.
- A codebase test run downloaded Chrome (about 330 MB) into `~/.cache/puppeteer-global` and left it there. This is finding C26 happening for real.
- First-run workers shared a scratch directory and one install was clobbered mid-run; the affected workers redid the work in private copies. Second-run workers used private scratch directories, which are left in place.
- Security pass 2 launched the installed Google Chrome seven times. Each launch made Chrome run its bundled `GoogleUpdater --install`, which wrote inside the real `~/Library/Application Support/Google/GoogleUpdater/` (a version directory touched, two log files appended); the active updater version did not change. The worker stopped launching Chrome and changed nothing there. Whether that directory needs attention is for the maintainer (open question 21).

Nothing in this backlog has been fixed. Fixing is a separate, human-started step (`fix.md`).

## 2. Summary table

| ID | Severity | Issue | Cited | Provenance |
| --- | --- | --- | --- | --- |
| F1 | Critical | Processed Markdown is written over the source document when the output path resolves to the input | P2, U1, U18 | P2 CONFIRMED; U1 CONFIRMED; U18 CONFIRMED |
| F2 | Critical | Concurrent PDF generation shares one temp HTML file in the working directory, so a PDF can contain another document | P1, C12, P23 | P1 CONFIRMED; C12 CONFIRMED; P23 CONFIRMED |
| F3 | Critical | HTML to stdout is routed through a file in the output directory that is then deleted, destroying any existing file of that name | P3, C2 | P3 CONFIRMED; C2 CONFIRMED |
| F4 | Critical | Document frontmatter alone can turn on metadata export and choose where it is written, overwriting files outside the output directory | C1, S1 | C1 CONFIRMED; S1 CONFIRMED |
| F5 | Critical | Imports read any absolute or parent path while the security reference marks path traversal, XSS and sandboxing as implemented and documents flags, variables and classes that do not exist | D1, C15, S1 | D1 CONFIRMED; C15 CONFIRMED; S1 CONFIRMED |
| F6 | Critical | The syntax documentation and the bundled llms.txt teach helper-call, ternary and fallback forms that abort the whole document in 4.x | D2, C23, D4 | D2 CONFIRMED; C23 CONFIRMED; D4 CONFIRMED |
| F7 | High | Frontmatter that fails to parse or is not detected is dropped silently and the run reports success; unresolved fields are never summarised and strict settings do not change this | C5, U3, P5, U8, C32, C70 | C5 CONFIRMED; U3 CONFIRMED; P5 CONFIRMED; U8 CONFIRMED; C32 CONFIRMED; C70 CONFIRMED |
| F8 | High | The import plugin fuses the whole document into one line whenever a paragraph is not exactly one successful directive: a failed import, text beside a directive, or the word @import in prose | C3, C75, C45 | C3 CONFIRMED; C75 CONFIRMED; C45 CONFIRMED |
| F9 | High | No warning can reach the user: the logger level is fixed at error when the module loads, and an unreadable stylesheet is ignored | U4, C50 | U4 CONFIRMED; C50 CONFIRMED |
| F10 | High | The documented exit codes 2 to 6 do not exist; every failure exits 1 | P4, D8 | P4 CONFIRMED; D8 CONFIRMED |
| F11 | High | Typed errors are rewrapped as plain Error, the documented error API does not exist, and CLI errors print twice with a stack trace | C19, D12, U12 | C19 CONFIRMED; D12 CONFIRMED; U12 CONFIRMED |
| F12 | High | Bracket optional clauses delete their text for any condition that is not a flat top-level key, even when the condition is true | C4, D15 | C4 CONFIRMED; D15 CONFIRMED |
| F13 | High | Cross-reference text is numbered by a second implementation that disagrees with the printed header | C9, D16 | C9 CONFIRMED; D16 CONFIRMED |
| F14 | High | Frontmatter merging from imported files has no effect, and its three flags change nothing | C10, D17 | C10 CONFIRMED; D17 CONFIRMED |
| F15 | High | Imported files are processed by a different template dialect from the main file: blocks and clauses are never evaluated, while syntax the main file rejects is accepted | C11, C87 | C11 CONFIRMED; C87 CONFIRMED |
| F16 | High | Values printed through a helper or a loop re-enter the pipeline as source text | C69 | C69 CONFIRMED |
| F17 | High | With Windows line endings, adjacent legal header lines are not converted | C68 | C68 CONFIRMED |
| F18 | High | The today token is replaced textually in raw YAML | C6 | C6 CONFIRMED |
| F19 | High | Unquoted YAML dates render one day early west of UTC, and the test suite fails by timezone for the same reason | C7, C94 | C7 CONFIRMED; C94 CONFIRMED |
| F20 | High | formatDate named formats print the format name instead of a date; documented loop variables and combined date arithmetic do not work | C8, D18 | C8 CONFIRMED; D18 CONFIRMED |
| F21 | High | An installed copy never embeds its default or highlight stylesheet, so highlighted output looks identical to normal output | C17, P7, U2, D24 | C17 CONFIRMED; P7 CONFIRMED; U2 CONFIRMED; D24 CONFIRMED |
| F22 | High | CLI PDFs carry the browser default header and footer | C18 | C18 CONFIRMED |
| F23 | High | Concurrent processing calls share one process-wide field tracker | C13, S14 | C13 CONFIRMED; S14 CONFIRMED |
| F24 | High | Prototype pollution from an imported file frontmatter | C14, S13 | C14 CONFIRMED; S13 CONFIRMED |
| F25 | High | Every frontmatter scalar is written unescaped into meta tags and the title | C16 | C16 CONFIRMED |
| F26 | High | Document HTML is rendered unsanitised in headless Chrome with the sandbox disabled, and PDF backend resolution installs a browser at run time with no fallback or timeout | S2, C49 | S2 PLAUSIBLE; C49 PLAUSIBLE |
| F27 | High | The built ESM entry and its type declarations re-export an empty module | C20 | C20 CONFIRMED |
| F28 | High | The require entry is a CommonJS shim over ESM files and the declared Node floor is below what the dependencies need | C21, D11 | C21 CONFIRMED; D11 CONFIRMED |
| F29 | High | Installing the package can run apt-get as root and force a browser download; PDF generation can run npx at run time | C22, S7, U23 | C22 CONFIRMED; S7 CONFIRMED; U23 PLAUSIBLE |
| F30 | High | CLI-level tests execute the build output, never the sources | C24 | C24 CONFIRMED |
| F31 | High | Running the tests or a build rewrites tracked source files and runs git checkout on one of them | C25, P18, C65 | C25 CONFIRMED; P18 CONFIRMED; C65 CONFIRMED |
| F32 | High | A unit test triggers a real browser install into the home directory | C26 | C26 CONFIRMED |
| F33 | High | The compiled standalone binary hangs on DOCX generation | P8 | P8 CONFIRMED |
| F34 | High | The README first command is an npm 404, and the ui and playground subcommands advertised in help fail on an npm install | P9, D5, C29, P13, U5 | P9 CONFIRMED; D5 CONFIRMED; C29 CONFIRMED; P13 CONFIRMED; U5 CONFIRMED |
| F35 | High | Troubleshooting, batch, best-practice, error and performance pages document roughly 100 flags, a batch subcommand, options and APIs that do not exist | P10, D3, D13, D14, D22, C59 | P10 CONFIRMED; D3 CONFIRMED; D13 CONFIRMED; D14 CONFIRMED; D22 CONFIRMED; C59 CONFIRMED |
| F36 | High | Archiving with no directory renames the source in place instead of using a processed directory | P11, D20, C35, U6 | P11 CONFIRMED; D20 CONFIRMED; C35 CONFIRMED; U6 CONFIRMED |
| F37 | High | The directory part of a relative output path is dropped for HTML, PDF and DOCX | P6, C28, U7 | P6 CONFIRMED; C28 CONFIRMED; U7 CONFIRMED |
| F38 | High | The Markdown formatter rewrites Legal Markdown samples inside code fences | D7, D6 | D7 CONFIRMED; D6 CONFIRMED |
| F39 | High | Several documented CLI flags and input formats are silent no-ops | C27, P17, U17, D9 | C27 CONFIRMED; P17 CONFIRMED; U17 CONFIRMED; D9 CONFIRMED |
| F40 | High | Configuration writes can be ineffective: config set targets a file that may be shadowed, unknown keys are accepted, several keys have no reader and legacy config files are ignored without notice | D10, P15, U9, C31, U10, P20 | D10 CONFIRMED; P15 CONFIRMED; U9 CONFIRMED; C31 CONFIRMED; U10 CONFIRMED; P20 CONFIRMED |
| F41 | High | Force commands report options as applied that nothing consumes | D19, P16, U15, C33 | D19 CONFIRMED; P16 CONFIRMED; U15 CONFIRMED; C33 CONFIRMED |
| F42 | High | Frontmatter and header documentation describes control keys, tokens and levels that do not work | D21, C44 | D21 CONFIRMED; C44 CONFIRMED |
| F43 | High | Field-report examples use a shape and API that do not exist | D23 | D23 CONFIRMED |
| F44 | High | The architecture set names a removed entry point, an unused plugin-ordering mechanism and stale diagrams, and contradicts itself on the pipeline phases | D25, D34, D38 | D25 CONFIRMED; D34 CONFIRMED; D38 CONFIRMED |
| F45 | High | Contributor documentation does not lead to a green state | D26, D27, P19 | D26 CONFIRMED; D27 CONFIRMED; P19 CONFIRMED |
| F46 | High | Three release documents disagree and none describes the real pipeline | D28 | D28 CONFIRMED |
| F47 | High | Eight of nineteen example scripts fail, run-all aborts after the first example, and the generators would overwrite the working scripts | D29 | D29 CONFIRMED |
| F48 | High | The tests assert the defects: 34 of 64 golden fixtures pin defective output as expected, and pipeline tests assert the opposite of their titles | C79, C62, C90 | C79 CONFIRMED; C62 CONFIRMED; C90 CONFIRMED |
| F49 | High | Pipe-delimited text in prose is treated as a cross-reference: a word matching a metadata key is replaced, and in HTML, PDF and DOCX any other text between two pipes is deleted | C76, C73 | C76 CONFIRMED; C73 CONFIRMED |
| F50 | High | Signature lines do not survive the HTML step: two on one line lose every underscore, and one alone becomes a horizontal rule | C77 | C77 CONFIRMED |
| F51 | High | Unquoted YAML dates inside a loop print the JavaScript Date text with clock time and timezone name | C78 | C78 CONFIRMED |
| F52 | High | Deleting the frontmatter-merge step leaves all 138 merge, import and golden tests green | C80 | C80 CONFIRMED |
| F53 | Medium | The version flag reports the version of whatever package.json is in the working directory, or 0.1.0 | C30, P12, U16, D39 | C30 CONFIRMED; P12 CONFIRMED; U16 CONFIRMED; D39 CONFIRMED |
| F54 | Medium | Metadata export failures are invisible and exports leak internal keys | C34 | C34 CONFIRMED |
| F55 | Medium | The and/or helpers are binary and ignore later operands | C36 | C36 CONFIRMED |
| F56 | Medium | Currency and number helpers produce wrong amounts on ordinary inputs, and their reference pages show outputs the code does not produce | C37, D31 | C37 CONFIRMED; D31 CONFIRMED |
| F57 | Medium | Date arithmetic concatenates string amounts, locale month names are corrupted, and documented date and conditional settings have no effect | C38, D32 | C38 CONFIRMED; D32 CONFIRMED |
| F58 | Medium | A missing operand prints NaN as a filled field while a missing date aborts the whole document | C39 | C39 CONFIRMED |
| F59 | Medium | A document with more than 10,000 template expressions is rejected as a runaway loop | C40 | C40 CONFIRMED |
| F60 | Medium | processBatch silently skips and overwrites files | C41 | C41 CONFIRMED |
| F61 | Medium | Header numbering is decided by heuristics on the rendered text: headers that look numbered are skipped, Markdown and HTML number the same document differently, and combined tokens read one counter | C42, C82 | C42 CONFIRMED; C82 CONFIRMED |
| F62 | Medium | Text sharing a paragraph with a legal header is rebuilt from a lossy string | C43 | C43 CONFIRMED |
| F63 | Medium | There is no working way to show literal template syntax | C46 | C46 CONFIRMED |
| F64 | Medium | HTML output is a nested document, fenced code is emitted unescaped, and the normal variant still carries review markup | C47 | C47 CONFIRMED |
| F65 | Medium | DOCX image handling embeds any local file and fetches any URL, and the default stylesheet makes a third-party request | C48 | C48 CONFIRMED |
| F66 | Medium | A small frontmatter with nested aliases hangs the CLI | C51 | C51 CONFIRMED |
| F67 | Medium | The header auto-population option emits invalid YAML and discards existing header configuration | C52 | C52 CONFIRMED |
| F68 | Medium | The playground preview runs document-supplied script with access to the playground origin | C53 | C53 CONFIRMED |
| F69 | Medium | The npm playground launcher needs python3, exits 0 with no server when it is absent, both playground servers listen on all interfaces, and one request crashes the filesystem-mode server | C54, U19, S9 | C54 CONFIRMED; U19 CONFIRMED; S9 CONFIRMED |
| F70 | Medium | The browser bundle fails on any import with an internal error and the shipped standalone page cannot work | C55 | C55 CONFIRMED |
| F71 | Medium | Playground option toggles and Clear leave a stale preview marked Ready | C56 | C56 CONFIRMED |
| F72 | Medium | Binary, installer and Homebrew publication depend on a second workflow that may never fire | C57, P24 | C57 CONFIRMED; P24 PLAUSIBLE |
| F73 | Medium | Library consumers install the playground UI stack and development tools as production dependencies | C58, S11 | C58 CONFIRMED; S11 CONFIRMED |
| F74 | Medium | The public generate wrappers retry every failure through an identical fallback and derive the highlight path unsafely | C60 | C60 CONFIRMED |
| F75 | Medium | Coverage thresholds and end-to-end gating overstate what is tested | C61 | C61 CONFIRMED |
| F76 | Medium | The serializer strips every underscore escape | C71 | C71 CONFIRMED |
| F77 | Medium | Fields are handled differently by node type | C72 | C72 CONFIRMED |
| F78 | Medium | Release jobs expose publishing credentials to all dependency code and run actions pinned to mutable tags | S3 | S3 CONFIRMED |
| F79 | Medium | The install script and binaries have no checksum or signature, use a fixed shared temp path, and move into a system directory with no permission handling | S4, P21, U24 | S4 CONFIRMED; P21 PLAUSIBLE; U24 PLAUSIBLE |
| F80 | Medium | The lockfile is nine months stale and carries known advisories on shipped paths | S5 | S5 CONFIRMED |
| F81 | Medium | Document content is written to predictable temp paths with default permissions, and renderer processes have no timeout | S6 | S6 CONFIRMED |
| F82 | Medium | In the interactive UI a document with force commands runs without confirmation and can write Markdown into a .pdf file, and a custom archive directory silently redirects outputs | U13, U14, C64 | U13 CONFIRMED; U14 CONFIRMED; C64 PLAUSIBLE |
| F83 | Medium | init overwrites an existing config without notice and cannot run without a terminal | U11, P14 | U11 CONFIRMED; P14 CONFIRMED |
| F84 | Medium | The playground .pdf button opens the print dialog and does nothing when the popup is blocked | U20 | U20 CONFIRMED |
| F85 | Medium | Choosing a playground example replaces the editor content with no confirmation or persistence | U21 | U21 CONFIRMED |
| F86 | Medium | The same options carry contradictory names across CLI, playground and interactive UI | U22 | U22 CONFIRMED |
| F87 | Medium | The same facts live in three to five documents that already disagree | D30 | D30 CONFIRMED |
| F88 | Medium | Output and tracking docs have wrong file lists, defaults and connector behaviour | D33 | D33 CONFIRMED |
| F89 | Medium | Fulfilled plans, a build prompt and a one-off audit sit among current docs with no status | D35 | D35 CONFIRMED |
| F90 | Medium | Navigation gaps and no vulnerability-reporting route | D36, S12 | D36 CONFIRMED; S12 CONFIRMED |
| F91 | Medium | Docstrings, script headers and the changelog advertise things that do not exist | D37 | D37 CONFIRMED |
| F92 | Medium | A heading containing two pipes gets a warning badge written into the document | C81 | C81 CONFIRMED |
| F93 | Medium | A value shaped like bracketed text is treated as missing at root level but printed through helpers and loops | C83 | C83 CONFIRMED |
| F94 | Medium | The optional-clause regex consumes ordinary Markdown and is exponential on a bracketed block of about 30 lines | C84, S15 | C84 CONFIRMED; S15 CONFIRMED |
| F95 | Medium | The same missing, empty or non-scalar value renders five different ways depending on where it is referenced | C85 | C85 CONFIRMED |
| F96 | Medium | One unsupported or stray template token anywhere, including inside code, aborts the whole document with a parser error | C86 | C86 CONFIRMED |
| F97 | Medium | Running the CLI in a directory executes the legalmd.config.js found there | S16 | S16 CONFIRMED |
| F98 | Medium | The 11 header golden fixtures are single run-on lines, so they number one heading each | C88 | C88 CONFIRMED |
| F99 | Medium | Plugin unit tests run a hand-built pipeline that production does not, and pin behaviours the real pipeline contradicts | C89 | C89 CONFIRMED |
| F100 | Medium | The golden harness cannot see date values, line endings or the HTML document structure, and 60 expected.html files are read by no test | C91, C92 | C91 CONFIRMED; C92 CONFIRMED |
| F101 | Medium | Ordinary Markdown, the template escape, clause expressions, CRLF input and most header formats have no golden fixture, and several have no test at all | C93 | C93 CONFIRMED |
| F102 | Low | CI security gate cannot fail and other CI hygiene gaps | C66, S8 | C66 CONFIRMED; S8 CONFIRMED |
| F103 | Low | Processing is not idempotent and silently normalises ordinary Markdown | C74 | C74 CONFIRMED |
| F104 | Low | About 1,600 lines of unwired plugins, three dead core modules and a plugin-order validator that validates nothing | C63 | C63 CONFIRMED |
| F105 | Low | Tautological, long-skipped and tree-polluting tests | C67 | C67 CONFIRMED |
| F106 | Low | The playground loads fonts from Google on every start | S10 | S10 CONFIRMED |
| F107 | Low | Small message defects in the CLI and interactive UI | U25 | U25 CONFIRMED |
| F108 | Low | The system-chrome connector reports failure after writing the PDF | P22 | P22 CONFIRMED |
| F109 | Low | Template leftovers: placeholder URLs and contacts, Spanish examples, an unexpanded date | D40 | D40 CONFIRMED |
| F110 | Low | Golden README and coverage table have drifted from the runner and the corpus | C95 | C95 CONFIRMED |

## 3. Backlog

Entries are in severity order. An entry merged from findings with different severities is ranked at the highest one cited, and every cited severity is listed. Evidence labels are kept per source finding. Line numbers come from the source reports and will go stale; the behaviour line is the stable way to find the defect.

### Suggested fix order

- **A. Data-loss and wrong-content safety (do first):** F1, F2, F3
- **B. Fail-open behaviour: warnings, strict mode, exit contract:** F7, F8, F9, F10, F11
- **C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations):** F12, F13, F14, F15, F16, F17, F18, F23, F49, F50, F59, F61, F62, F63, F64, F67, F76, F77, F92, F93, F94, F95, F96, F103
- **D. Packaging and asset resolution (what an installed copy actually does):** F21, F22, F27, F28, F33, F53, F73, F108
- **E. Trust model and document-driven side effects:** F4, F5, F24, F25, F26, F65, F66, F81, F97
- **F. CLI option model and front-end parity:** F34, F36, F37, F39, F41, F54, F60, F74, F86, F107
- **G. Configuration:** F40, F83
- **H. Documentation purge and repair:** F6, F35, F38, F42, F43, F44, F45, F46, F47, F87, F88, F89, F90, F91, F109
- **I. Tests and CI:** F30, F31, F32, F48, F52, F75, F98, F99, F100, F101, F102, F104, F105, F110
- **J. Release and supply chain:** F29, F72, F78, F79, F80
- **K. Playground and interactive UI:** F68, F69, F70, F71, F82, F84, F85, F106
- **L. Helper correctness:** F19, F20, F51, F55, F56, F57, F58

Order rationale: group A stops loss of user work and wrong-content output and is small. Group B makes every later defect visible to users. Group C is the maintainer focus and has one structural decision behind most of it (see cross-audit pattern 2). Groups D and F are mostly mechanical once one asset resolver and one options model exist. Group E depends on the trust-model decision (open question 1). Group H is large but mostly deletion, and should follow the code decisions in C, D and F so pages are not rewritten twice. One ordering constraint from the second pass: 34 golden fixtures and several integration tests assert the defective output, so fixes in groups B and C turn the suite red. Rewrite the affected expectations by hand in the same change as each fix; regenerating with UPDATE_GOLDEN accepts any output.

### Critical

#### F1 (Critical): Processed Markdown is written over the source document when the output path resolves to the input

- **Cited:** P2, U1, U18
- **Behaviour:** Asking for a Markdown copy next to HTML/PDF/DOCX, accepting the interactive defaults with Markdown ticked, or passing two positionals with --stdin replaces the template with its flattened output and reports success.
- **Evidence:**
  - P2: `src/cli/service.ts:369-418`, CONFIRMED, Critical
  - U1: `src/cli/service.ts:369-418`, CONFIRMED, Critical
  - U18: `src/cli/index.ts:569-616`, CONFIRMED, Medium
- **Merge rationale:** One defect: no input-equals-output guard before any write. P2 and U1 reproduce the same --to-markdown overwrite independently; U18 is the same missing guard reached through the --stdin positional mapping.
- **Severity:** ranked Critical, the highest cited. Cited severities: P2 Critical, U1 Critical, U18 Medium.
- **Acceptance checks:**
  - P2: `cp contract.md a.md; before=$(md5 -q a.md); legal-md a.md --html --to-markdown </dev/null; test "$(md5 -q a.md)" = "$before"` fails today (checksum changes) and passes once the source is left untouched.
  - U1: In an empty directory with a template `contract.md`: `shasum contract.md; legal-md contract.md --html --to-markdown; shasum contract.md` -- the hash changes today; it must be unchanged (command either writes a differently named .md or exits non-zero naming the collision). Same for `legal-md-ui` with Markdown ticked and all defaults accepted.
- **Fix group:** A. Data-loss and wrong-content safety (do first)

#### F2 (Critical): Concurrent PDF generation shares one temp HTML file in the working directory, so a PDF can contain another document

- **Cited:** P1, C12, P23
- **Behaviour:** Two PDF renders started in the same millisecond in one directory (parallel CLI runs, Promise.all, generatePdfVersions) produce PDFs with swapped or identical content while every process exits 0; a .temp directory and, after an interrupt, full HTML copies are left behind.
- **Evidence:**
  - P1: `src/extensions/generators/pdf-generator.ts:980-982`, CONFIRMED, Critical
  - C12: `src/extensions/generators/pdf-generator.ts:764-767`, CONFIRMED, High
  - P23: `src/extensions/generators/pdf-generator.ts:764-767`, CONFIRMED, Low
- **Merge rationale:** One defect: cwd/.temp/temp-<Date.now()>.html. P1 (CLI processes and the documented Promise.all) and C12 (library API and generatePdfVersions) reproduce it separately; P23 is the leftover-artifact face of the same path.
- **Severity:** ranked Critical, the highest cited. Cited severities: P1 Critical, C12 High, P23 Low.
- **Acceptance checks:**
  - P1: In an empty dir create doc1..doc6.md with distinct content; run `for i in 1 2 3 4 5 6; do ( legal-md doc$i.md --pdf </dev/null >/dev/null 2>&1 ) & done; wait` ten times; after each round `strings doc$i.pdf | grep -ao '/Title ([^)]*)' | head -1` must equal `/Title (doc$i)` for every i. Also `await Promise.all([1,2,3,4].map(n => generatePdf(src(n), './api'+n+'.pdf', {title:'api'+n})))` must yield titles api1..api4. Today at least one doc mismatches within three rounds and all four API PDFs report api2.
  - C12: A test running two concurrent `generatePdf` calls with distinct markers asserts each PDF's text contains only its own marker.
- **Fix group:** A. Data-loss and wrong-content safety (do first)

#### F3 (Critical): HTML to stdout is routed through a file in the output directory that is then deleted, destroying any existing file of that name

- **Cited:** P3, C2
- **Behaviour:** Previewing HTML on stdout overwrites and removes a same-named .html beside the source, such as the previous render or a hand-written page, with exit 0.
- **Evidence:**
  - P3: `src/cli/service.ts:437-443`, CONFIRMED, Critical
  - C2: `src/cli/service.ts:432-443`, CONFIRMED, High
- **Merge rationale:** One defect, reproduced independently by P3 and C2 with the same command.
- **Severity:** ranked Critical, the highest cited. Cited severities: P3 Critical, C2 High.
- **Acceptance checks:**
  - P3: `cp contract.md index.md; echo '<html>HAND WRITTEN PAGE</html>' > index.html; legal-md index.md --html --stdout </dev/null >/dev/null; grep -q 'HAND WRITTEN PAGE' index.html` fails today (file deleted) and passes once fixed.
  - C2: `echo KEEP > a.html && legal-md a.md --html --stdout >/dev/null && cat a.html` prints `KEEP`.
- **Fix group:** A. Data-loss and wrong-content safety (do first)

#### F4 (Critical): Document frontmatter alone can turn on metadata export and choose where it is written, overwriting files outside the output directory

- **Cited:** C1, S1
- **Behaviour:** Processing a received template with no export flag replaces an arbitrary YAML or JSON file with author-chosen keys and values.
- **Evidence:**
  - C1: `src/core/exporters/metadata-exporter.ts:90-148`, CONFIRMED, Critical
  - S1: `src/plugins/remark/imports.ts:445-460`, CONFIRMED, High
- **Merge rationale:** One defect: meta-*-output paths are unconfined and force_commands can enable export. C1 reproduced the write end to end; S1 reproduced it again by execution in its second pass, including through the library API with content only, and frames it as the missing trust layer.
- **Severity:** ranked Critical, the highest cited. Cited severities: C1 Critical, S1 High.
- **Acceptance checks:**
  - C1: Processing a document with `force_commands: --export-yaml` and `meta-yaml-output: ../victim/existing.yaml` leaves `../victim/existing.yaml` byte-identical and creates no file outside the output directory.
  - S1: (1) for f in restrict-paths no-absolute-paths validate-imports strict-security; do grep -q -- "--$f" docs/reference/security.md && ! grep -rq -- "$f" src && echo "documented-but-missing: $f"; done -> prints nothing. (2) d=$(mktemp -d) && mkdir "$d/in" && echo CANARY-OUTSIDE > "$d/secret.md" && printf '@import ../secret.md\n' > "$d/in/doc.md" && (cd "$d/in" && legal-md doc.md --stdout) | grep -c CANARY-OUTSIDE -> prints 0. (3) d=$(mktemp -d) && mkdir "$d/in" "$d/victim" && echo '{"keep":1}' > "$d/victim/settings.json" && printf -- '---\nforce_commands: --export-json\nmeta-output-path: ../victim\nmeta-json-output: settings.json\n---\nx\n' > "$d/in/a.md" && (cd "$d/in" && legal-md a.md out.md); cat "$d/victim/settings.json" -> still prints {"keep":1}. (4) d=$(mktemp -d) && mkdir "$d/in" && echo DOCX-CANARY > "$d/secret.txt" && printf '![a](../secret.txt)\n' > "$d/in/doc.md" && (cd "$d/in" && legal-md doc.md --docx) && unzip -p "$d/in/doc.docx" 'word/media/*' | grep -c DOCX-CANARY -> prints 0.
- **Fix group:** E. Trust model and document-driven side effects

#### F5 (Critical): Imports read any absolute or parent path while the security reference marks path traversal, XSS and sandboxing as implemented and documents flags, variables and classes that do not exist

- **Cited:** D1, C15, S1
- **Behaviour:** An operator who relies on the documented controls processes third-party templates with none of them in force: a template can inline any readable file into its output.
- **Evidence:**
  - D1: `docs/reference/security.md:100-106`, CONFIRMED, Critical
  - C15: `src/plugins/remark/imports.ts:445-460`, CONFIRMED, High
  - S1: `src/plugins/remark/imports.ts:445-460`, CONFIRMED, High
- **Merge rationale:** One defect seen from three sides: C15 (import path not confined), D1 (the reference promises the control), S1 (no enforcement layer plus false assurance; its second pass also embedded arbitrary files in a DOCX through plain image syntax).
- **Severity:** ranked Critical, the highest cited. Cited severities: D1 Critical, C15 High, S1 High.
- **Acceptance checks:**
  - D1: `for f in $(grep -oE -- "--[a-z-]+" docs/reference/security.md | sort -u); do legal-md --help | grep -q -- "$f" || echo FAKE $f; done` prints nothing (prints 4+ now), every `LEGAL_MD_*` named in the doc greps in `src/config`, and the doc no longer contains "Implemented" next to Path Traversal or XSS unless the `@import ../outside/secret.md` and `<script>` experiments above are blocked by code.
  - C15: A document containing `@import /etc/hosts` exits non-zero or leaves the directive with a warning, and every flag and env var named in security.md either works or is removed.
  - S1: (1) for f in restrict-paths no-absolute-paths validate-imports strict-security; do grep -q -- "--$f" docs/reference/security.md && ! grep -rq -- "$f" src && echo "documented-but-missing: $f"; done -> prints nothing. (2) d=$(mktemp -d) && mkdir "$d/in" && echo CANARY-OUTSIDE > "$d/secret.md" && printf '@import ../secret.md\n' > "$d/in/doc.md" && (cd "$d/in" && legal-md doc.md --stdout) | grep -c CANARY-OUTSIDE -> prints 0. (3) d=$(mktemp -d) && mkdir "$d/in" "$d/victim" && echo '{"keep":1}' > "$d/victim/settings.json" && printf -- '---\nforce_commands: --export-json\nmeta-output-path: ../victim\nmeta-json-output: settings.json\n---\nx\n' > "$d/in/a.md" && (cd "$d/in" && legal-md a.md out.md); cat "$d/victim/settings.json" -> still prints {"keep":1}. (4) d=$(mktemp -d) && mkdir "$d/in" && echo DOCX-CANARY > "$d/secret.txt" && printf '![a](../secret.txt)\n' > "$d/in/doc.md" && (cd "$d/in" && legal-md doc.md --docx) && unzip -p "$d/in/doc.docx" 'word/media/*' | grep -c DOCX-CANARY -> prints 0.
- **Fix group:** E. Trust model and document-driven side effects

#### F6 (Critical): The syntax documentation and the bundled llms.txt teach helper-call, ternary and fallback forms that abort the whole document in 4.x

- **Cited:** D2, C23, D4
- **Behaviour:** A reader or agent copies the first documented helper example and processing fails with exit 1; one legacy expression anywhere, even inside a code span, aborts the entire document.
- **Evidence:**
  - D2: `docs/features/mixins-variables.md:22-49`, CONFIRMED, Critical
  - C23: `src/extensions/template-loops.ts:593-600`, CONFIRMED, High
  - D4: `llms.txt:27`, CONFIRMED, High
- **Merge rationale:** One defect: v4 made legacy template syntax a hard error and the docs were not migrated. D2 covers the 18 doc files, D4 the agent-facing llms.txt, C23 the same from the code side including the detector scanning code spans.
- **Severity:** ranked Critical, the highest cited. Cited severities: D2 Critical, C23 High, D4 High.
- **Acceptance checks:**
  - D2: `grep -lE "\{\{\s*\w+\(" docs README.md llms.txt -r --include="*.md" --include="llms.txt" | grep -v -e handlebars-migration -e docs/audits` prints nothing (lists 18 files now; a few hits sit inside JavaScript snippets and need review rather than rewrite), and the sample at docs/features/mixins-variables.md:22-39 saved to a file exits 0 and prints `$5,000.00`.
  - C23: A doc-example extractor that pipes every fenced Legal Markdown example in llms.txt and docs/features through the CLI exits 0 in CI.
  - D4: `legal-md --llms-txt | grep -c "formatCurrency(amount"` prints 0 (prints 1 now), and a template built only from syntax shown in `legal-md --llms-txt` processes with exit 0.
- **Fix group:** H. Documentation purge and repair

### High

#### F7 (High): Frontmatter that fails to parse or is not detected is dropped silently and the run reports success; unresolved fields are never summarised and strict settings do not change this

- **Cited:** C5, U3, P5, U8, C32, C70
- **Behaviour:** A typo in YAML, a byte-order mark, or a body that opens with a horizontal rule yields a contract with every field left literal or body text missing, exit 0 and a success line.
- **Evidence:**
  - C5: `src/core/parsers/yaml-parser.ts:150-227`, CONFIRMED, High
  - U3: `src/core/parsers/yaml-parser.ts:210-229`, CONFIRMED, High
  - P5: `src/cli/service.ts:235-242`, CONFIRMED, High
  - U8: `src/cli/service.ts:460-518`, CONFIRMED, Medium
  - C32: `src/core/pipeline/context-builder.ts:68`, CONFIRMED, Medium
  - C70: `src/core/parsers/yaml-parser.ts:150-163`, CONFIRMED, Medium
- **Merge rationale:** One fail-open root in frontmatter handling: C5 (first --- anywhere, silent discard, double strip), U3 and P5 (silent success through the CLI), C70 (BOM hides the block), C32 (the strict flag is ignored for formatted output), U8 (the empty-field count the tool already tracks is never shown).
- **Severity:** ranked High, the highest cited. Cited severities: C5 High, U3 High, P5 High, U8 Medium, C32 Medium, C70 Medium.
- **Acceptance checks:**
  - C5: The three inputs above round-trip all body text in Markdown and HTML, and `legal-md bad.md --stdout` with unparseable frontmatter prints a YAML warning on stderr.
  - U3: `printf -- '---\ntitle: "unterminated\n---\n\nl. A {{title}}\n' > bad.md; legal-md bad.md --html; echo $?` -- prints success and 0 today; must print a message naming the YAML error and its line, and exit non-zero (or at minimum emit the warning on stderr).
  - P5: With missing.md containing {{missing_field}}, `@import nothere.md` and `|nope|`: `legal-md --strict missing.md --stdout; test $? -ne 0` must pass for the right reason (today --strict is an unknown option), and `legal-md badyaml.md out.md 2>&1 | grep -qi yaml` must match (no match today).
- **Fix group:** B. Fail-open behaviour: warnings, strict mode, exit contract

#### F8 (High): The import plugin fuses the whole document into one line whenever a paragraph is not exactly one successful directive: a failed import, text beside a directive, or the word @import in prose

- **Cited:** C3, C75, C45
- **Behaviour:** A mistyped import path, a sentence written around a directive, or a contract that merely mentions the syntax collapses headings, paragraphs and lists into one line; an unknown section name imports the whole file; all exit 0 with no message.
- **Evidence:**
  - C3: `src/plugins/remark/imports.ts:436-465`, CONFIRMED, High
  - C75: `src/plugins/remark/imports.ts:380`, CONFIRMED, High
  - C45: `src/plugins/remark/imports.ts:636-688`, CONFIRMED, Medium
- **Merge rationale:** One defect: the plugin splices inline text nodes into the document root. C3 found it on the failure path, C75 showed it needs no failure and no directive, and C45 is the adjacent unknown-section fallback in the same plugin.
- **Severity:** ranked High, the highest cited. Cited severities: C3 High, C75 High, C45 Medium.
- **Acceptance checks:**
  - C3: `legal-md mi2.md --stdout` exits non-zero naming `nope.md`, or keeps the three paragraphs on separate lines; `cat m.md | legal-md --stdin --html --stdout` contains `Included text`.
  - C75: printf 'Use the @import directive.\n\nSecond paragraph.\n' | legal-md --stdin --stdout prints two paragraphs separated by a blank line.
- **Fix group:** B. Fail-open behaviour: warnings, strict mode, exit contract

#### F9 (High): No warning can reach the user: the logger level is fixed at error when the module loads, and an unreadable stylesheet is ignored

- **Cited:** U4, C50
- **Behaviour:** Missing imports, missing CSS and about fifty other warnings are suppressed whatever log level is configured, so missing clauses and styling ship unnoticed.
- **Evidence:**
  - U4: `src/utils/logger.ts:54-145`, CONFIRMED, High
  - C50: `src/extensions/generators/html-generator.ts:310-319`, CONFIRMED, Medium
- **Merge rationale:** One defect: the log level is captured at import and never updated. U4 found it from the CLI, C50 from the generator side.
- **Severity:** ranked High, the highest cited. Cited severities: U4 High, C50 Medium.
- **Acceptance check (U4):** `printf 'l. A\n\n@import parts/zzz.md\n' > imp.md; legal-md imp.md 2>err.txt; cat err.txt` -- err.txt is empty today (also with `LOG_LEVEL=warn`); it must contain a line naming `parts/zzz.md` as not found. `legal-md x.md --html --css nope.css` must likewise report the missing stylesheet.
- **Fix group:** B. Fail-open behaviour: warnings, strict mode, exit contract

#### F10 (High): The documented exit codes 2 to 6 do not exist; every failure exits 1

- **Cited:** P4, D8
- **Behaviour:** A script or agent that branches on the documented codes can never take any branch but the general one.
- **Evidence:**
  - P4: `src/cli/index.ts:707-737`, CONFIRMED, High
  - D8: `docs/cli_reference.md:744-756`, CONFIRMED, High
- **Merge rationale:** One defect: the reference promises a contract the CLI does not implement; P4 and D8 ran the same table.
- **Acceptance checks:**
  - P4: `legal-md missing.md out.md; test $? -eq 3` and `legal-md contract.md --bogus; test $? -eq 2` fail today (both exit 1) and pass once the table is implemented, or the table is removed and a doc test asserts the two-value contract.
  - D8: For each row of the exit-code table in docs/cli_reference.md, the documented situation reproduces the documented code; today `legal-md nope.md out.md; echo $?` prints 1 where the table says 3.
- **Fix group:** B. Fail-open behaviour: warnings, strict mode, exit contract

#### F11 (High): Typed errors are rewrapped as plain Error, the documented error API does not exist, and CLI errors print twice with a stack trace

- **Cited:** C19, D12, U12
- **Behaviour:** A caller catching the documented error classes or codes never matches; a CLI user gets the message twice plus a Node stack for an ordinary mistake.
- **Evidence:**
  - C19: `src/extensions/remark/legal-markdown-processor.ts:913-928`, CONFIRMED, High
  - D12: `docs/advanced/error-handling.md:33-45`, CONFIRMED, High
  - U12: `src/cli/index.ts:707-737`, CONFIRMED, Medium
- **Merge rationale:** One defect chain: the processor rewraps every error (C19), so the documented API is unreachable (D12) and the CLI handlers that would print one clean line never match (U12).
- **Severity:** ranked High, the highest cited. Cited severities: C19 High, D12 High, U12 Medium.
- **Acceptance checks:**
  - C19: The call above rejects with `e instanceof YamlParsingError` and `e.code === 'YAML_PARSING_ERROR'`.
  - D12: Every option, error code and function named in docs/advanced/error-handling.md greps to at least one definition in `src/`; today `grep -rl "continueOnError\|YAML_PARSE_ERROR\|fallbackValues" src` returns nothing.
- **Fix group:** B. Fail-open behaviour: warnings, strict mode, exit contract

#### F12 (High): Bracket optional clauses delete their text for any condition that is not a flat top-level key, even when the condition is true

- **Cited:** C4, D15
- **Behaviour:** A clause guarded by a comparison or a dotted path is silently removed from the contract; conditional text inside code is emptied too.
- **Evidence:**
  - C4: `src/core/pipeline/string-transformations.ts:351-400`, CONFIRMED, High
  - D15: `docs/features/optional-clauses.md:21-58`, CONFIRMED, High
- **Merge rationale:** One defect: the string-phase pre-pass evaluates metadata[condition] literally while the real evaluator is unwired. C4 and D15 reproduced it independently.
- **Acceptance checks:**
  - C4: `printf -- '---\namount: 1500\nclient:\n  premium: true\n---\nA [X]{amount >= 1000} [Y]{client.premium} B\n' | legal-md --stdin --stdout` prints `A X Y B`.
  - D15: A document with frontmatter `amount: 1500` and body `X [shown]{amount >= 1000} Y` prints `X  Y` today; either the doc states exactly that limitation with this example, or the output becomes `X shown Y`.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F13 (High): Cross-reference text is numbered by a second implementation that disagrees with the printed header

- **Cited:** C9, D16
- **Behaviour:** A reference cites the wrong article whenever some heading lacks a key or a non-default format is used; a keyed header at level 7 or deeper crashes the run.
- **Evidence:**
  - C9: `src/plugins/remark/cross-references.ts:85-334`, CONFIRMED, High
  - D16: `docs/features/cross-references.md:35-63`, CONFIRMED, High
- **Merge rationale:** One defect: two numbering implementations. C9 and D16 reproduced the mismatch with different documents.
- **Acceptance checks:**
  - C9: For the first input the reference text equals the prefix printed on the Payment header (`3.`); a keyed level-7 header does not throw.
  - D16: The four-heading document above prints `Refs: Article 2. and Article 4.` (prints `Article 1. and Article 2.` now), or docs/features/cross-references.md states the keyed-headings limitation in its first screen.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F14 (High): Frontmatter merging from imported files has no effect, and its three flags change nothing

- **Cited:** C10, D17
- **Behaviour:** A component library that supplies values through imported frontmatter produces a contract with those fields left literal.
- **Evidence:**
  - C10: `src/extensions/remark/legal-markdown-processor.ts:819-826`, CONFIRMED, High
  - D17: `docs/features/partial-imports.md:79-119`, CONFIRMED, High
- **Merge rationale:** One defect: merged metadata is read from the wrong place and templating runs before imports load. C10 traced it in code; D17 showed the documented example fails.
- **Acceptance checks:**
  - C10: The docs example renders `(Manufacturing)` and `result.metadata.client.industry === 'Manufacturing'`.
  - D17: Running the example at docs/features/partial-imports.md:305-331, `legal-md main.md --stdout | grep -c "{{service_level}}"` prints 0 (prints 2 now), or the doc no longer claims the value resolves.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F15 (High): Imported files are processed by a different template dialect from the main file: blocks and clauses are never evaluated, while syntax the main file rejects is accepted

- **Cited:** C11, C87
- **Behaviour:** A clause meant to be excluded ships in the contract together with its template markers; moving a clause between the main file and a partial changes its meaning.
- **Evidence:**
  - C11: `src/plugins/remark/imports.ts:432-535`, CONFIRMED, High
  - C87: `src/plugins/remark/imports.ts:432-535`, CONFIRMED, Medium
- **Merge rationale:** One defect: main-file text goes through the string-phase template pass and imported text does not. C11 found blocks unevaluated in imports; C87 found the reverse asymmetry and that nested imports resolve only in top-level paragraphs.
- **Severity:** ranked High, the highest cited. Cited severities: C11 High, C87 Medium.
- **Acceptance check (C11):** With `active: false`, the output contains neither `Shown only when active.` nor `{{#if`.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F16 (High): Values printed through a helper or a loop re-enter the pipeline as source text

- **Cited:** C69
- **Behaviour:** A data value can trigger a file import, a second template expansion, a cross-reference or live Markdown, and the same value renders differently depending on how it is referenced.
- **Evidence:**
  - C69: `src/core/pipeline/string-transformations.ts:215-222`, CONFIRMED, High
- **Merge rationale:** Single source, from the focused pass on substitutions: values enter at two stages with two escaping rules.
- **Acceptance check (C69):** With `note: "@import inc.md"`, a line `{{trim note}}` outputs the literal text `@import inc.md`; `{{trim a}}` with `a: "{{b}}"` outputs `{{b}}`.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F17 (High): With Windows line endings, adjacent legal header lines are not converted

- **Cited:** C68
- **Behaviour:** Headings are lost and the surviving sub-heading is numbered under the wrong parent.
- **Evidence:**
  - C68: `src/plugins/remark/legal-headers-parser.ts:284-290`, CONFIRMED, High
- **Merge rationale:** Single source, from the focused pass on AST parsing.
- **Acceptance check (C68):** `printf 'l. A\r\nll. B\r\nll. C\r\n' | legal-md --stdin --stdout` prints three numbered headings and no carriage returns.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F18 (High): The today token is replaced textually in raw YAML

- **Cited:** C6
- **Behaviour:** The quoted forms the docs show destroy all metadata or leave literal quotes in the date; an e-mail address containing the token is corrupted.
- **Evidence:**
  - C6: `src/core/parsers/yaml-parser.ts:381-404`, CONFIRMED, High
- **Merge rationale:** Single source.
- **Acceptance check (C6):** `date: "@today"` and `date: '@today'` both render the unquoted ISO date and `bob@today.com` is unchanged.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F19 (High): Unquoted YAML dates render one day early west of UTC, and the test suite fails by timezone for the same reason

- **Cited:** C7, C94
- **Behaviour:** One document shows two different dates for the same field depending on whether a helper formats it; 38 tests fail in Los Angeles and 4 golden fixtures fail in Auckland.
- **Evidence:**
  - C7: `src/extensions/helpers/advanced-date-helpers.ts:30-39`, CONFIRMED, High
  - C94: `tests/unit/extensions/helpers/date-helpers.test.ts:13`, CONFIRMED, Medium
- **Merge rationale:** One defect: UTC-midnight dates read with local getters. C7 is the product face, C94 the test-suite face, and C94 corrects C7 on one point (see fact conflicts).
- **Severity:** ranked High, the highest cited. Cited severities: C7 High, C94 Medium.
- **Acceptance check (C7):** `TZ=America/Los_Angeles legal-md f5.md --stdout` prints `January 15, 2025`.
- **Fix group:** L. Helper correctness

#### F20 (High): formatDate named formats print the format name instead of a date; documented loop variables and combined date arithmetic do not work

- **Cited:** C8, D18
- **Behaviour:** A contract reads "Start Date: legal"; documented special values render empty or fail to parse.
- **Evidence:**
  - C8: `src/extensions/handlebars-engine.ts:440-449`, CONFIRMED, High
  - D18: `docs/helpers/date-helpers.md:67-77`, CONFIRMED, High
- **Merge rationale:** One defect for the named formats (C8 code, D18 docs); D18 also carries the adjacent undocumented-behaviour claims on the same pages.
- **Acceptance checks:**
  - C8: `{{formatDate d "US"}}` with `d: 2025-01-15` outputs `01/15/2025`.
  - D18: `grep -rnE "formatDate [^}]*['\"](legal|long|medium|short|US|EU)['\"]" docs --include="*.md" | grep -v docs/audits` returns nothing, and the example at docs/features/template-loops.md:113-119 exits 0.
- **Fix group:** L. Helper correctness

#### F21 (High): An installed copy never embeds its default or highlight stylesheet, so highlighted output looks identical to normal output

- **Cited:** C17, P7, U2, D24
- **Behaviour:** A reviewer running the highlight option outside the repository checkout sees an unmarked document and concludes no field is missing.
- **Evidence:**
  - C17: `src/extensions/generators/html-generator.ts:349-353`, CONFIRMED, High
  - P7: `src/cli/service.ts:63-72`, CONFIRMED, High
  - U2: `src/cli/service.ts:63-72`, CONFIRMED, High
  - D24: `docs/output/css-classes.md:38-62`, CONFIRMED, High
- **Merge rationale:** One defect: stylesheets are resolved from the working directory. Four audits reproduced it independently (C17, P7, U2, D24).
- **Acceptance checks:**
  - C17: From an empty temp cwd, `legal-md x.md --html --highlight` produces HTML containing `font-family`, and the HIGHLIGHT file contains a `.imported-value` rule.
  - P7: In a directory without src/: `legal-md contract.md --html --highlight </dev/null && sed -n '/<style>/,/<\/style>/p' contract.HIGHLIGHT.html | grep -q 'imported-value'` fails today and passes once fixed.
  - U2: From a directory outside the repo containing a template with one undefined field: `legal-md contract.md --html --highlight && grep -c "missing-value" contract.HIGHLIGHT.html` -- prints 1 today (only the span); must be >1 (CSS rule present), and `contract.HIGHLIGHT.html` must differ in size from `contract.html` by the stylesheet.
  - D24: In an empty temp directory with one `.md` file: `legal-md x.md --html --highlight && grep -c "legal-header-level-1" x.html` prints at least 1 and the `<style>` block of `x.HIGHLIGHT.html` contains a rule for `.imported-value` (both fail now), or the output docs no longer claim either.
- **Fix group:** D. Packaging and asset resolution (what an installed copy actually does)

#### F22 (High): CLI PDFs carry the browser default header and footer

- **Cited:** C18
- **Behaviour:** Every page shows a print timestamp and title, or a file:// temp path.
- **Evidence:**
  - C18: `src/core/pipeline/format-generator.ts:569-581`, CONFIRMED, High
- **Merge rationale:** Single source.
- **Acceptance check (C18):** Extracted PDF text contains no `file://` and no print timestamp for both connectors, and contains both `v2.1` and `Pg:` when a version is set.
- **Fix group:** D. Packaging and asset resolution (what an installed copy actually does)

#### F23 (High): Concurrent processing calls share one process-wide field tracker

- **Cited:** C13, S14
- **Behaviour:** One document report contains another document field names and values; the batch API triggers this by default.
- **Evidence:**
  - C13: `src/extensions/tracking/field-tracker.ts:329`, CONFIRMED, High
  - S14: `src/extensions/tracking/field-tracker.ts:329`, CONFIRMED, Medium
- **Merge rationale:** One defect, reproduced independently by the codebase audit (C13) and by security pass 2 (S14).
- **Severity:** ranked High, the highest cited. Cited severities: C13 High, S14 Medium.
- **Acceptance check (C13):** Under `Promise.all`, doc A's `fieldReport.uniqueFields` is 3.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F24 (High): Prototype pollution from an imported file frontmatter

- **Cited:** C14, S13
- **Behaviour:** After processing a document that imports a crafted partial, unrelated later calls in the same process inherit injected options and write their metadata to a path the partial chose.
- **Evidence:**
  - C14: `src/core/utils/object-flattener.ts:277-298`, CONFIRMED, High
  - S13: `src/core/utils/object-flattener.ts:277-297`, CONFIRMED, High
- **Merge rationale:** One defect, reproduced independently by the codebase audit (C14) and by security pass 2 (S13); neither reproduced it inside a single CLI run.
- **Acceptance checks:**
  - C14: After merging `{"a.__proto__.p2": 1}`, `({}).p2 === undefined`.
  - S13: d=$(mktemp -d) && printf -- '---\na.__proto__.lmPolluted: yes\n---\nbody\n' > "$d/frag.md" && node --input-type=module -e "import {processLegalMarkdown} from 'legal-markdown-js'; await processLegalMarkdown('@import frag.md\n', {basePath: '$d'}); console.log(({}).lmPolluted === undefined ? 'clean' : 'POLLUTED')" -> prints clean (prints POLLUTED now).
- **Fix group:** E. Trust model and document-driven side effects

#### F25 (High): Every frontmatter scalar is written unescaped into meta tags and the title

- **Cited:** C16
- **Behaviour:** Internal notes never referenced in the body are published in the HTML head, and a value can inject a live script element.
- **Evidence:**
  - C16: `src/extensions/generators/html-generator.ts:357-370`, CONFIRMED, High
- **Merge rationale:** Single source for the code defect; D1 and security pass 2 (under S2) each reproduced the same break-out of the meta tag.
- **Acceptance check (C16):** Generated HTML contains no `internal_note`, and a value containing `"` or `<` round-trips escaped with no `<script>` element in `<head>`.
- **Fix group:** E. Trust model and document-driven side effects

#### F26 (High): Document HTML is rendered unsanitised in headless Chrome with the sandbox disabled, and PDF backend resolution installs a browser at run time with no fallback or timeout

- **Cited:** S2, C49
- **Behaviour:** A PDF run on a third-party document can print local files or internal pages into the PDF and make outbound requests; with no browser present the run starts a download.
- **Evidence:**
  - S2: `src/extensions/generators/html-generator.ts:96-101`, PLAUSIBLE, High
  - C49: `src/extensions/generators/pdf-connectors/resolver.ts:36-46`, PLAUSIBLE, Medium
- **Merge rationale:** Two findings on the same launch path. Security pass 2 confirmed by execution that script, iframe and fenced-code HTML reach the output and that Chrome is launched without a sandbox; script execution or file content inside a PDF was not observed, so S2 and C49 both stay PLAUSIBLE.
- **Severity:** ranked High, the highest cited. Cited severities: S2 High, C49 Medium.
- **Acceptance check (S2):** (1) printf '```html\n<script>window.X=1</script>\n```\n' > /tmp/s2a.md && legal-md /tmp/s2a.md --html --stdout | grep -c '<script>window.X=1</script>' -> prints 0. (2) a document whose frontmatter has note: '"><script>window.Y=1</script>' run with --html --stdout does not contain '<script>window.Y=1</script>'. (3) grep -n -- "'--no-sandbox'" src/extensions/generators/pdf-generator.ts src/extensions/generators/pdf-connectors/system-chrome-connector.ts -> flag only behind an explicit opt-in. (4) where Chrome may be launched: printf '# t\n\n<iframe src="file:///etc/hosts" width="600" height="300"></iframe>\n' > /tmp/s2.md && legal-md /tmp/s2.md /tmp/s2.pdf --pdf && pdftotext /tmp/s2.pdf - | grep -c localhost -> prints 0.
- **Fix group:** E. Trust model and document-driven side effects

#### F27 (High): The built ESM entry and its type declarations re-export an empty module

- **Cited:** C20
- **Behaviour:** Seven runtime exports are undefined for ESM consumers and consumer typechecks fail.
- **Evidence:**
  - C20: `scripts/fix-esm-imports.js:37-76`, CONFIRMED, High
- **Merge rationale:** Single source; D33 independently hit the same missing export from a docs example.
- **Acceptance check (C20):** After `npm run build`, `node -e "import('./dist/index.js').then(m=>process.exit(typeof m.asMarkdown==='function'?0:1))"` exits 0 and a consumer file importing `LegalMarkdownOptions, YamlValue, asMarkdown` typechecks.
- **Fix group:** D. Packaging and asset resolution (what an installed copy actually does)

#### F28 (High): The require entry is a CommonJS shim over ESM files and the declared Node floor is below what the dependencies need

- **Cited:** C21, D11
- **Behaviour:** A consumer on the documented minimum Node gets engine warnings and require() fails.
- **Evidence:**
  - C21: `scripts/fix-build-extensions.js:76-98`, CONFIRMED, High
  - D11: `docs/getting_started.md:19-22`, CONFIRMED, High
- **Merge rationale:** One defect: engines says 18 while dependencies and the shim need 20+. C21 from the package, D11 from the docs.
- **Acceptance checks:**
  - C21: `node --no-experimental-require-module -e "require('./dist/index.cjs')"` exits 0 (or the `require` export is removed) and `engines.node` satisfies every production dependency.
  - D11: `grep -rnE "Node(\.js)? ?(>=|version)? ?1[68]|Node 16" docs README.md --include="*.md" | grep -v docs/audits` returns nothing, and `engines.node` in package.json is not lower than the highest floor among production dependencies.
- **Fix group:** D. Packaging and asset resolution (what an installed copy actually does)

#### F29 (High): Installing the package can run apt-get as root and force a browser download; PDF generation can run npx at run time

- **Cited:** C22, S7, U23
- **Behaviour:** A dependency install changes the system and downloads a browser without asking; failures are swallowed.
- **Evidence:**
  - C22: `scripts/postinstall.cjs:89-241`, CONFIRMED, High
  - S7: `scripts/postinstall.cjs:89-241`, CONFIRMED, Medium
  - U23: `scripts/postinstall.cjs:89-241`, PLAUSIBLE, Medium
- **Merge rationale:** One defect: system mutation in postinstall and in an implicit runtime path. C22 and S7 traced the code; U23 rates the user journey PLAUSIBLE because it was not executed; C26 observed the runtime download for real.
- **Severity:** ranked High, the highest cited. Cited severities: C22 High, S7 Medium, U23 Medium.
- **Acceptance check (C22):** `grep -c "apt-get" scripts/postinstall.cjs` is 0 and `npm i -g` on macOS with Chrome present makes no network download.
- **Fix group:** J. Release and supply chain

#### F30 (High): CLI-level tests execute the build output, never the sources

- **Cited:** C24
- **Behaviour:** The suite is red on a clean checkout and green against a stale build.
- **Evidence:**
  - C24: `tests/utils/cli-paths.ts:25-30`, CONFIRMED, High
- **Merge rationale:** Single source.
- **Acceptance check (C24):** With the exit-code mutation applied and no manual build, `npx vitest run tests/e2e` fails; `rm -rf dist && npx vitest run` passes or fails with one explicit "build first" error.
- **Fix group:** I. Tests and CI

#### F31 (High): Running the tests or a build rewrites tracked source files and runs git checkout on one of them

- **Cited:** C25, P18, C65
- **Behaviour:** With bun installed, a test run compiles a 109 MB binary, rewrites tracked sources and can discard an uncommitted edit; a normal build leaves the tree dirty.
- **Evidence:**
  - C25: `tests/e2e/cli-target-command.ts:19-52`, CONFIRMED, High
  - P18: `tests/e2e/cli-target-command.ts:20-52`, CONFIRMED, Medium
  - C65: `scripts/generate-llms-module.cjs:16`, CONFIRMED, Low
- **Merge rationale:** One defect: generated output lands in tracked paths and is restored with git checkout. C25 and P18 reproduced the test-run case; C65 is the same mechanism from the build scripts.
- **Severity:** ranked High, the highest cited. Cited severities: C25 High, P18 Medium, C65 Low.
- **Acceptance check (C25):** On a clean checkout with bun installed, `npm run build && npx vitest run tests/e2e && git status --porcelain` prints nothing.
- **Fix group:** I. Tests and CI

#### F32 (High): A unit test triggers a real browser install into the home directory

- **Cited:** C26
- **Behaviour:** The first run downloads about 330 MB and times out; the test needs network.
- **Evidence:**
  - C26: `tests/unit/extensions/generators/pdf-generator.test.ts:428-442`, CONFIRMED, High
- **Merge rationale:** Single source; observed for real during the audit.
- **Acceptance check (C26):** `rm -rf ~/.cache/puppeteer-global && npx vitest run tests/unit/extensions/generators/pdf-generator.test.ts` passes offline and does not create the directory.
- **Fix group:** I. Tests and CI

#### F33 (High): The compiled standalone binary hangs on DOCX generation

- **Cited:** P8
- **Behaviour:** The command prints one line and never returns; CI never sees it because the test job has no bun.
- **Evidence:**
  - P8: command sequence (no single file), CONFIRMED, High
- **Merge rationale:** Single source, on a local build. See the fact conflict with the codebase report (it saw erratic rather than permanent hangs).
- **Acceptance check (P8):** `npm run build:binary && ./dist/bin/legal-md contract.md out.docx --docx </dev/null && test -s out.docx` never completes today (killed after 60 s) and passes within seconds once fixed.
- **Fix group:** D. Packaging and asset resolution (what an installed copy actually does)

#### F34 (High): The README first command is an npm 404, and the ui and playground subcommands advertised in help fail on an npm install

- **Cited:** P9, D5, C29, P13, U5
- **Behaviour:** A first-time user copies the first command and gets a registry error; the next thing help advertises answers "File not found".
- **Evidence:**
  - P9: `README.md:38`, CONFIRMED, High
  - D5: `README.md:36-40`, CONFIRMED, High
  - C29: `src/cli/index.ts:758-764`, CONFIRMED, Medium
  - P13: `package.json:204-205`, CONFIRMED, Medium
  - U5: `src/cli/index.ts:758-764`, CONFIRMED, Medium
- **Merge rationale:** One defect pair on the same onboarding path: the npm bin points at the entry without the subcommand router and the docs name a package that does not exist. Five findings across four audits.
- **Severity:** ranked High, the highest cited. Cited severities: P9 High, D5 High, C29 Medium, P13 Medium, U5 Medium.
- **Acceptance checks:**
  - P9: In an empty directory containing contract.md, the exact command shown under 'Run without installing globally' exits 0 and creates output.md. Today `npm view legal-md` returns 404 and `npx --no-install legal-markdown-js --help` exits 1.
  - D5: On a machine without the package installed, the first command in README "Install" exits 0 (now: npm E404); and after `npm i -g legal-markdown-js`, every command listed under README "Playground And UI" starts instead of printing "File not found".
- **Fix group:** F. CLI option model and front-end parity

#### F35 (High): Troubleshooting, batch, best-practice, error and performance pages document roughly 100 flags, a batch subcommand, options and APIs that do not exist

- **Cited:** P10, D3, D13, D14, D22, C59
- **Behaviour:** The user who is already stuck follows the recovery steps and every one is an unknown-option error.
- **Evidence:**
  - P10: `docs/reference/troubleshooting.md:35-57`, CONFIRMED, High
  - D3: `docs/reference/troubleshooting.md:29-60`, CONFIRMED, High
  - D13: `docs/advanced/batch-processing.md:53-62`, CONFIRMED, High
  - D14: `docs/advanced/best-practices.md:311-317`, CONFIRMED, High
  - D22: `docs/processing/remark-processing.md:46-60`, CONFIRMED, High
  - C59: `docs/reference/troubleshooting.md:35-699`, CONFIRMED, Medium
- **Merge rationale:** One defect: pages written as plausible text and never executed. P10 and C59 did flag censuses; D3, D13, D14 and D22 cover the individual pages.
- **Severity:** ranked High, the highest cited. Cited severities: P10 High, D3 High, D13 High, D14 High, D22 High, C59 Medium.
- **Acceptance checks:**
  - P10: A docs lint extracting every `legal-md` invocation from docs/**/*.md, README.md and llms.txt and checking each option against the CLI option table reports zero unknown options (about 100 today); `legal-md --validate doc.md` and `legal-md batch ./contracts --output ./processed --recursive` either work or are no longer documented.
  - D3: `for f in $(grep -E "legal-md" docs/reference/troubleshooting.md | grep -oE -- "--[a-zA-Z-]+" | sort -u); do legal-md --help | grep -q -- "$f" || echo FAKE $f; done` prints nothing (prints 68 lines now).
  - D13: `grep -c "legal-md batch" docs/advanced/batch-processing.md` prints 0 (3 now), and the documented defaults table matches `src/extensions/batch-processor.ts` destructuring defaults.
  - D14: Every `legal-md` flag in docs/advanced/*.md appears in `legal-md --help` (12 do not today), and `grep -c "{{import:" docs/advanced/best-practices.md` prints 0.
  - D22: `grep -cE "processLegalMarkdownWithRemark|enableASTCache|useAST|remark-legal-headers|--profile-ast|--log-performance|streamProcessing" docs/processing/remark-processing.md docs/processing/performance.md` prints 0 for both files, and every `legal-md` line in their bash blocks exits 0 against a sample file (7 of 8 exit 1 in performance.md now).
- **Fix group:** H. Documentation purge and repair

#### F36 (High): Archiving with no directory renames the source in place instead of using a processed directory

- **Cited:** P11, D20, C35, U6
- **Behaviour:** The source file disappears from where the user keeps it and the next run fails with file not found; the documented loop empties the templates directory.
- **Evidence:**
  - P11: `src/config/schema.ts:60`, CONFIRMED, High
  - D20: `docs/features/smart-archiving.md:28-33`, CONFIRMED, High
  - C35: `src/utils/archive-manager.ts:211-263`, CONFIRMED, Medium
  - U6: `src/cli/index.ts:484`, CONFIRMED, Medium
- **Merge rationale:** One defect: the archive default is the current directory while docs promise processed/. Four audits reproduced it.
- **Severity:** ranked High, the highest cited. Cited severities: P11 High, D20 High, C35 Medium, U6 Medium.
- **Acceptance checks:**
  - P11: `cp contract.md input.md; legal-md input.md --archive-source </dev/null && test -f processed/input.ORIGINAL.md && test ! -e input.ORIGINAL.md` fails today and passes once fixed.
  - D20: The first screen of docs/features/smart-archiving.md states that the source file is moved, and the doc's Scenario 1 output listing matches `legal-md legal-notice.md --archive-source ./archive && ls archive` (today: doc says `legal-notice.md`, tool writes two suffixed files).
- **Fix group:** F. CLI option model and front-end parity

#### F37 (High): The directory part of a relative output path is dropped for HTML, PDF and DOCX

- **Cited:** P6, C28, U7
- **Behaviour:** A script writes build/contract.pdf, gets exit 0, and the file is in the working directory instead.
- **Evidence:**
  - P6: `src/cli/service.ts:162-168`, CONFIRMED, High
  - C28: `src/cli/service.ts:162-168`, CONFIRMED, Medium
  - U7: `src/cli/service.ts:162-168`, CONFIRMED, Medium
- **Merge rationale:** One defect, reproduced by three audits.
- **Severity:** ranked High, the highest cited. Cited severities: P6 High, C28 Medium, U7 Medium.
- **Acceptance check (P6):** `legal-md contract.md sub/dir/out3.html --html </dev/null && test -f sub/dir/out3.html` fails today (file is ./out3.html) and passes once fixed.
- **Fix group:** F. CLI option model and front-end parity

#### F38 (High): The Markdown formatter rewrites Legal Markdown samples inside code fences

- **Cited:** D7, D6
- **Behaviour:** The first tutorial document and dozens of examples no longer work when pasted as written.
- **Evidence:**
  - D7: `docs/features/signature-lines.md:27-46`, CONFIRMED, High
  - D6: `docs/getting_started.md:67-100`, CONFIRMED, High
- **Merge rationale:** One defect: prettier with proseWrap always runs over docs fences. D7 is the cause, D6 its most visible victim.
- **Acceptance checks:**
  - D7: `sed -n 42,46p docs/features/signature-lines.md > sg.md && legal-md sg.md --stdout | grep -c signature-line` prints 2 (now 0), and `npx prettier --check "docs/**/*.md"` still passes after the samples are restored.
  - D6: Extract the first fenced `markdown` block of docs/getting_started.md to a file and run `legal-md agreement.md --stdout | grep -c "^# 1. Services$"` -> 1 (now 0).
- **Fix group:** H. Documentation purge and repair

#### F39 (High): Several documented CLI flags and input formats are silent no-ops

- **Cited:** C27, P17, U17, D9
- **Behaviour:** The user gets success and unchanged output for --headers on a file, --no-indent, --to-markdown alone and .tex/.rst input, and cannot tell a misused flag from a bug.
- **Evidence:**
  - C27: `src/cli/service.ts:212-233`, CONFIRMED, Medium
  - P17: `src/cli/service.ts:212-233`, CONFIRMED, Medium
  - U17: `src/cli/service.ts:212-233`, CONFIRMED, Medium
  - D9: `docs/cli_reference.md:52-56`, CONFIRMED, High
- **Merge rationale:** One defect: each front end rebuilds the options object by hand and drops flags. C27, P17 and U17 reproduced the same flags; D9 is the reference that promises them.
- **Severity:** ranked High, the highest cited. Cited severities: C27 Medium, P17 Medium, U17 Medium, D9 High.
- **Acceptance check (D9):** Every option in the tables of docs/cli_reference.md appears in `legal-md --help` and vice versa; `grep -nE "input\.(tex|rst)|\-\-version`, `-v`" docs/cli_reference.md docs/getting_started.md` returns nothing.
- **Fix group:** F. CLI option model and front-end parity

#### F40 (High): Configuration writes can be ineffective: config set targets a file that may be shadowed, unknown keys are accepted, several keys have no reader and legacy config files are ignored without notice

- **Cited:** D10, P15, U9, C31, U10, P20
- **Behaviour:** A user sets a page size or log level, sees it echoed as set, and nothing changes; running from a subdirectory drops the project config.
- **Evidence:**
  - D10: `docs/getting_started.md:294-337`, CONFIRMED, High
  - P15: `src/cli/index.ts:425-437`, CONFIRMED, Medium
  - U9: `src/cli/index.ts:419-441`, CONFIRMED, Medium
  - C31: `src/cli/index.ts:419-441`, CONFIRMED, Medium
  - U10: `src/config/schema.ts:20-41`, CONFIRMED, Medium
  - P20: `src/config/schema.ts:124-200`, CONFIRMED, Medium
- **Merge rationale:** One defect family in config resolution, reproduced by four audits: wrong target file and wrong "active" label (P15, U9, C31), dead keys (U10, C31, D10), documented legacy files never read (P20, D10).
- **Severity:** ranked High, the highest cited. Cited severities: D10 High, P15 Medium, U9 Medium, C31 Medium, U10 Medium, P20 Medium.
- **Acceptance check (D10):** `grep -nE "\.legalmd\b|legal-markdown\.config\.js" docs/getting_started.md` returns nothing (2 hits now); and the sentence about search scope in docs/advanced/configuration.md matches `cd sub && legal-md config get logging.level` returning the default.
- **Fix group:** G. Configuration

#### F41 (High): Force commands report options as applied that nothing consumes

- **Cited:** D19, P16, U15, C33
- **Behaviour:** A document declares its output name; the CLI says it applied it and writes a differently named file; a page size of legal yields A4.
- **Evidence:**
  - D19: `docs/features/force-commands.md:41-56`, CONFIRMED, High
  - P16: `src/core/parsers/force-commands-parser.ts:379-381`, CONFIRMED, Medium
  - U15: `src/cli/service.ts:661`, CONFIRMED, Medium
  - C33: `src/core/parsers/force-commands-parser.ts:236-289`, CONFIRMED, Medium
- **Merge rationale:** One defect, reproduced by four audits.
- **Severity:** ranked High, the highest cited. Cited severities: D19 High, P16 Medium, U15 Medium, C33 Medium.
- **Acceptance check (D19):** With frontmatter `title: Svc` and `force_commands: --html --output-name Custom_{{title}}.html`, `legal-md h.md && ls` shows `Custom_Svc.html` (shows `h.html` now), or `grep -c "output-name" docs/features/force-commands.md docs/cli_reference.md docs/output/html-generation.md` is 0 everywhere.
- **Fix group:** F. CLI option model and front-end parity

#### F42 (High): Frontmatter and header documentation describes control keys, tokens and levels that do not work

- **Cited:** D21, C44
- **Behaviour:** An author sets documented frontmatter options or header formats and nothing changes; level 7 to 9 headers are not headings.
- **Evidence:**
  - D21: `docs/features/yaml-frontmatter.md:195-214`, CONFIRMED, High
  - C44: `src/plugins/remark/headers.ts:267-310`, CONFIRMED, Medium
- **Merge rationale:** One defect: documented header and frontmatter features with no reader. D21 from the docs, C44 from the code.
- **Severity:** ranked High, the highest cited. Cited severities: D21 High, C44 Medium.
- **Acceptance check (D21):** Each YAML header example in docs/advanced/custom-headers.md and docs/features/headers-numbering.md, processed with nested headers, reproduces its adjacent output block (Roman, alphabetic and `%o` rows fail today), and `grep -nE "enable_field_tracking|_import_tree|extends:" docs/features/yaml-frontmatter.md docs/advanced/custom-headers.md` returns nothing.
- **Fix group:** H. Documentation purge and repair

#### F43 (High): Field-report examples use a shape and API that do not exist

- **Cited:** D23
- **Behaviour:** A documented CI quality gate computes NaN and never fires.
- **Evidence:**
  - D23: `docs/output/field-highlighting.md:172-230`, CONFIRMED, High
- **Merge rationale:** Single source.
- **Acceptance check (D23):** The snippet at docs/output/README.md:159-164, run against a document with one filled and one missing field, prints a finite percentage (prints `NaN% complete` now), and `grep -rn "report.filled\|fieldReport.total\b\|result.html\|reports.fieldTracking" docs --include="*.md" | grep -v docs/audits` returns nothing.
- **Fix group:** H. Documentation purge and repair

#### F44 (High): The architecture set names a removed entry point, an unused plugin-ordering mechanism and stale diagrams, and contradicts itself on the pipeline phases

- **Cited:** D25, D34, D38
- **Behaviour:** A contributor adding a plugin reasons from a registry and ordering that the runtime does not use.
- **Evidence:**
  - D25: `docs/architecture/04_remark_integration.md:97-103`, CONFIRMED, High
  - D34: `docs/architecture/01_overview.md:22-29`, CONFIRMED, Medium
  - D38: `docs/architecture/07_cli_system.md:23-86`, CONFIRMED, Medium
- **Merge rationale:** One defect across the same document set: architecture docs not updated after the v4 pipeline change.
- **Severity:** ranked High, the highest cited. Cited severities: D25 High, D34 Medium, D38 Medium.
- **Acceptance check (D25):** `grep -rn "processLegalMarkdownWithRemark\|remarkDebugAst\|remarkCrossReferencesAst\|remarkFieldTracking" docs/architecture docs/processing docs/build-a-playground-prompt.md` returns nothing (18 matches for the first name alone now), and every flag named in docs/architecture/07_cli_system.md and 15_troubleshooting.md appears in `legal-md --help`.
- **Fix group:** H. Documentation purge and repair

#### F45 (High): Contributor documentation does not lead to a green state

- **Cited:** D26, D27, P19
- **Behaviour:** The verify-setup command starts a watcher, the commit script is missing, documented test flags are rejected, and a build dirties the tree.
- **Evidence:**
  - D26: `docs/development/contributing.md:27-163`, CONFIRMED, High
  - D27: `docs/development/development-guide.md:79-98`, CONFIRMED, High
  - P19: `scripts/generate-llms-module.cjs:12-17`, CONFIRMED, Medium
- **Merge rationale:** One defect: contributor docs describe a Jest-era setup. D26 and D27 from the docs, P19 walked the path.
- **Severity:** ranked High, the highest cited. Cited severities: D26 High, D27 High, P19 Medium.
- **Acceptance checks:**
  - D26: `test -f CONTRIBUTING.md` succeeds, every backticked `src/...` path in it resolves, and `grep -n "createDefaultPipeline\|registerStep\|pipeline-logger\|src/processors" CONTRIBUTING.md docs/development/*.md` is empty.
  - D27: In an interactive terminal `npm run validate; echo $?` returns without a keypress; `npm run commit` either does not exist or works after a plain `npm ci`; and `grep -rniE "jest|eslintrc|ts-node|setup-config" docs/development` returns only clearly historical mentions.
- **Fix group:** H. Documentation purge and repair

#### F46 (High): Three release documents disagree and none describes the real pipeline

- **Cited:** D28
- **Behaviour:** A maintainer other than the author cannot debug a release where npm published but binaries and Homebrew did not.
- **Evidence:**
  - D28: `docs/development/release-process.md:264-349`, CONFIRMED, High
- **Merge rationale:** Single source.
- **Acceptance check (D28):** `grep -c "HOMEBREW_TAP_TOKEN\|RELEASE_TOKEN\|build:binary:all\|install.sh" docs/development/releasing.md` is at least 4, and `grep -rn "Release-As" docs --include="*.md" | grep -v docs/audits` is empty.
- **Fix group:** H. Documentation purge and repair

#### F47 (High): Eight of nineteen example scripts fail, run-all aborts after the first example, and the generators would overwrite the working scripts

- **Cited:** D29
- **Behaviour:** A newcomer following the examples path hits failures that print only "Processing...".
- **Evidence:**
  - D29: `examples/README.md:90-99`, CONFIRMED, High
- **Merge rationale:** Single source.
- **Acceptance check (D29):** `npm run build && cd examples && ./run-all.sh` exits 0 with "Failed: 0" on macOS and Linux (exits 1 after the first example now).
- **Fix group:** H. Documentation purge and repair

#### F48 (High): The tests assert the defects: 34 of 64 golden fixtures pin defective output as expected, and pipeline tests assert the opposite of their titles

- **Cited:** C79, C62, C90
- **Behaviour:** Fixing a known defect turns the suite red, and the documented remedy, regenerating expectations, accepts any output; the suite cannot tell a fix from a regression.
- **Evidence:**
  - C79: `tests/golden/runner.test.ts:250-262`, CONFIRMED, High
  - C62: `tests/integration/frontmatter-merge.integration.test.ts:214-235`, CONFIRMED, Medium
  - C90: `tests/integration/legal-markdown.integration.test.ts:188-202`, CONFIRMED, Medium
- **Merge rationale:** One defect: expectations are recorded from the code without review. C62 found the first instances, C79 measured the golden corpus, C90 lists the pipeline tests.
- **Severity:** ranked High, the highest cited. Cited severities: C79 High, C62 Medium, C90 Medium.
- **Acceptance check (C79):** grep -rlE '\{\{[A-Za-z_.-]+\}\}|@import |cross-ref not extracted| l{2,3}\. ' tests/golden/fixtures/*/expected.md prints nothing (25 files today) and the golden project is green.
- **Fix group:** I. Tests and CI

#### F49 (High): Pipe-delimited text in prose is treated as a cross-reference: a word matching a metadata key is replaced, and in HTML, PDF and DOCX any other text between two pipes is deleted

- **Cited:** C76, C73
- **Behaviour:** A sentence listing options between pipes loses a word in the delivered PDF while the Markdown output keeps it.
- **Evidence:**
  - C76: `src/plugins/remark/cross-references.ts:465-474`, CONFIRMED, High
  - C73: `src/plugins/remark/cross-references.ts:417-462`, CONFIRMED, Medium
- **Merge rationale:** One defect: one regex over every text node with a metadata fallback. C73 found the replacement, C76 found the deletion once field tracking is on, which HTML and PDF generation force.
- **Severity:** ranked High, the highest cited. Cited severities: C76 High, C73 Medium.
- **Acceptance check (C76):** generateHtml('l. Payment |pay|\n\nPer |pay|, choose one of: wire | cheque | cash.\n') contains 'wire | cheque | cash'.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F50 (High): Signature lines do not survive the HTML step: two on one line lose every underscore, and one alone becomes a horizontal rule

- **Cited:** C77
- **Behaviour:** The signature block of the delivered document prints as empty.
- **Evidence:**
  - C77: `src/plugins/remark/signature-lines.ts:113-150`, CONFIRMED, High
- **Merge rationale:** Single source, from the second pass; a sharper form of the signature part of C74.
- **Acceptance check (C77):** generateHtml('By: ____________________ Title: ____________________\n') contains two signature-line spans and no <strong>; generateHtml('Signed:\n\n____________________\n\nName\n') contains a signature-line span and no <hr>.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F51 (High): Unquoted YAML dates inside a loop print the JavaScript Date text with clock time and timezone name

- **Cited:** C78
- **Behaviour:** A payment schedule shows "Sat Mar 01 2025 01:00:00 GMT+0100" instead of a date.
- **Evidence:**
  - C78: `src/extensions/template-loops.ts:488-520`, CONFIRMED, High
- **Merge rationale:** Single source, from the second pass; same parsed-date root as the day-early entry.
- **Acceptance check (C78):** ms: [{d: 2025-03-01}] with {{#each ms}}Loop {{d}}{{/each}} prints 'Loop 2025-03-01' under TZ=UTC and TZ=America/Los_Angeles.
- **Fix group:** L. Helper correctness

#### F52 (High): Deleting the frontmatter-merge step leaves all 138 merge, import and golden tests green

- **Cited:** C80
- **Behaviour:** A repair of the merge feature has no test to confirm it and five tests that fail when it works.
- **Evidence:**
  - C80: `tests/integration/frontmatter-merge.integration.test.ts:214-235`, CONFIRMED, High
- **Merge rationale:** Single source; the test-side counterpart of the dead merge feature (C10).
- **Acceptance check (C80):** With the condition at src/plugins/remark/imports.ts:289 replaced by false, npx vitest run tests/integration/frontmatter-merge.integration.test.ts tests/integration/frontmatter-import-merge.integration.test.ts tests/golden fails.
- **Fix group:** I. Tests and CI

### Medium

#### F53 (Medium): The version flag reports the version of whatever package.json is in the working directory, or 0.1.0

- **Cited:** C30, P12, U16, D39
- **Behaviour:** Bug reports and upgrade checks read a wrong number; in a directory whose package.json has no version every command crashes.
- **Evidence:**
  - C30: `src/cli/utils/version.ts:31-47`, CONFIRMED, Medium
  - P12: `src/cli/utils/version.ts:31-46`, CONFIRMED, Medium
  - U16: `src/cli/utils/version.ts:31-46`, CONFIRMED, Medium
  - D39: `docs/cli_reference.md:42-46`, CONFIRMED, Medium
- **Merge rationale:** One defect, reproduced by four audits.
- **Acceptance check:** none given by the source finding.
- **Fix group:** D. Packaging and asset resolution (what an installed copy actually does)

#### F54 (Medium): Metadata export failures are invisible and exports leak internal keys

- **Cited:** C34
- **Behaviour:** A requested export that cannot be written exits 0 with no file and no message.
- **Evidence:**
  - C34: `src/extensions/remark/legal-markdown-processor.ts:867-891`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** F. CLI option model and front-end parity

#### F55 (Medium): The and/or helpers are binary and ignore later operands

- **Cited:** C36
- **Behaviour:** Two spellings of one condition disagree, so a clause is included or excluded wrongly.
- **Evidence:**
  - C36: `src/extensions/handlebars-engine.ts:400-407`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** L. Helper correctness

#### F56 (Medium): Currency and number helpers produce wrong amounts on ordinary inputs, and their reference pages show outputs the code does not produce

- **Cited:** C37, D31
- **Behaviour:** European-formatted number strings are misread by a factor of 10 to 1000; decimals arguments are ignored.
- **Evidence:**
  - C37: `src/extensions/helpers/number-helpers.ts:34-402`, CONFIRMED, Medium
  - D31: `docs/helpers/number-helpers.md:48-148`, CONFIRMED, Medium
- **Merge rationale:** One defect area seen from code (C37) and docs (D31).
- **Acceptance check:** none given by the source finding.
- **Fix group:** L. Helper correctness

#### F57 (Medium): Date arithmetic concatenates string amounts, locale month names are corrupted, and documented date and conditional settings have no effect

- **Cited:** C38, D32
- **Behaviour:** A term of "5" years yields the year 20255; a German date prints a corrupted month name; a date-format setting is ignored.
- **Evidence:**
  - C38: `src/extensions/helpers/advanced-date-helpers.ts:77-274`, CONFIRMED, Medium
  - D32: `docs/features/conditionals.md:209-219`, CONFIRMED, Medium
- **Merge rationale:** C38 and D32 overlap on the date settings that nothing reads; the remaining sub-claims are adjacent defects in the same helpers and pages.
- **Acceptance check:** none given by the source finding.
- **Fix group:** L. Helper correctness

#### F58 (Medium): A missing operand prints NaN as a filled field while a missing date aborts the whole document

- **Cited:** C39
- **Behaviour:** The review highlighting marks NaN as a filled value.
- **Evidence:**
  - C39: `src/extensions/helpers/math-helpers.ts:37-173`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** L. Helper correctness

#### F59 (Medium): A document with more than 10,000 template expressions is rejected as a runaway loop

- **Cited:** C40
- **Behaviour:** A large schedule fails with a loop-limit error although it contains no loop.
- **Evidence:**
  - C40: `src/extensions/template-loops.ts:525-535`, CONFIRMED, Medium
- **Merge rationale:** Single source. See the fact note against D18.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F60 (Medium): processBatch silently skips and overwrites files

- **Cited:** C41
- **Behaviour:** Files matching a substring are dropped from both result lists; same-named files from different directories overwrite each other and both report success.
- **Evidence:**
  - C41: `src/extensions/batch-processor.ts:304-415`, CONFIRMED, Medium
- **Merge rationale:** Single source for the code; the docs side is in the fictional-pages entry (D13).
- **Acceptance check:** none given by the source finding.
- **Fix group:** F. CLI option model and front-end parity

#### F61 (Medium): Header numbering is decided by heuristics on the rendered text: headers that look numbered are skipped, Markdown and HTML number the same document differently, and combined tokens read one counter

- **Cited:** C42, C82
- **Behaviour:** A heading starting with an initial or "Section 2" is skipped and numbering jumps; the same document is numbered one way in Markdown and another in HTML and PDF.
- **Evidence:**
  - C42: `src/plugins/remark/headers.ts:258-262`, CONFIRMED, Medium
  - C82: `src/plugins/remark/headers.ts:258-262`, CONFIRMED, Medium
- **Merge rationale:** One defect area in the same function: C42 found the skip heuristic, C82 found that field tracking defeats it and adds the token, hard-break and pipe-title cases.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F62 (Medium): Text sharing a paragraph with a legal header is rebuilt from a lossy string

- **Cited:** C43
- **Behaviour:** Links and emphasis on the line after a header are destroyed or escaped.
- **Evidence:**
  - C43: `src/plugins/remark/legal-headers-parser.ts:360-473`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F63 (Medium): There is no working way to show literal template syntax

- **Cited:** C46
- **Behaviour:** Fields are substituted inside code spans and fences, and the documented escape leaks a placeholder.
- **Evidence:**
  - C46: `src/extensions/remark/legal-markdown-processor.ts:804-813`, CONFIRMED, Medium
- **Merge rationale:** Single source; D33 independently found the docs claim that code is skipped.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F64 (Medium): HTML output is a nested document, fenced code is emitted unescaped, and the normal variant still carries review markup

- **Cited:** C47
- **Behaviour:** A code sample containing a script tag becomes live markup; the clean deliverable exposes field names.
- **Evidence:**
  - C47: `src/extensions/generators/html-generator.ts:95-102`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F65 (Medium): DOCX image handling embeds any local file and fetches any URL, and the default stylesheet makes a third-party request

- **Cited:** C48
- **Behaviour:** A document image reference copies a local file into the DOCX or makes the process call an arbitrary URL.
- **Evidence:**
  - C48: `src/extensions/generators/docx/html-to-docx.ts:340-374`, CONFIRMED, Medium
- **Merge rationale:** Single source for the code; S1 lists the same sink.
- **Acceptance check:** none given by the source finding.
- **Fix group:** E. Trust model and document-driven side effects

#### F66 (Medium): A small frontmatter with nested aliases hangs the CLI

- **Cited:** C51
- **Behaviour:** A 556-byte document never finishes.
- **Evidence:**
  - C51: `src/core/parsers/yaml-parser.ts:237-258`, CONFIRMED, Medium
- **Merge rationale:** Single source; the hang is reproduced, the mechanism is the source own PLAUSIBLE reading.
- **Acceptance check:** none given by the source finding.
- **Fix group:** E. Trust model and document-driven side effects

#### F67 (Medium): The header auto-population option emits invalid YAML and discards existing header configuration

- **Cited:** C52
- **Behaviour:** The output cannot be re-parsed and custom header formats are replaced by defaults.
- **Evidence:**
  - C52: `src/core/yaml/yaml-auto-population.ts:293-323`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F68 (Medium): The playground preview runs document-supplied script with access to the playground origin

- **Cited:** C53
- **Behaviour:** Pasted Markdown can read the page storage and change the parent page.
- **Evidence:**
  - C53: `src/web/src/components/PreviewPanel.tsx:83-96`, CONFIRMED, Medium
- **Merge rationale:** Single source; S2 notes the same sandbox attribute.
- **Acceptance check:** none given by the source finding.
- **Fix group:** K. Playground and interactive UI

#### F69 (Medium): The npm playground launcher needs python3, exits 0 with no server when it is absent, both playground servers listen on all interfaces, and one request crashes the filesystem-mode server

- **Cited:** C54, U19, S9
- **Behaviour:** The terminal prints a URL and says it is trying another option while nothing listens; when it does start, the port is reachable from the local network.
- **Evidence:**
  - C54: `scripts/web-serve.cjs:122-164`, CONFIRMED, Medium
  - U19: `scripts/web-serve.cjs:67-158`, CONFIRMED, Medium
  - S9: `src/cli/playground/index.ts:155-184`, CONFIRMED, Low
- **Merge rationale:** One defect area in the same launcher: C54 and U19 reproduced the dead fallback; S9 and C54 both found the missing bind address.
- **Severity:** ranked Medium, the highest cited. Cited severities: C54 Medium, U19 Medium, S9 Low.
- **Acceptance check:** none given by the source finding.
- **Fix group:** K. Playground and interactive UI

#### F70 (Medium): The browser bundle fails on any import with an internal error and the shipped standalone page cannot work

- **Cited:** C55
- **Behaviour:** An import directive in the playground gives an internal error message.
- **Evidence:**
  - C55: `vite.config.ts:83`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** K. Playground and interactive UI

#### F71 (Medium): Playground option toggles and Clear leave a stale preview marked Ready

- **Cited:** C56
- **Behaviour:** Download and Copy export output that no longer matches the editor.
- **Evidence:**
  - C56: `src/web/src/hooks/useLegalMarkdown.ts:49-54`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** K. Playground and interactive UI

#### F72 (Medium): Binary, installer and Homebrew publication depend on a second workflow that may never fire

- **Cited:** C57, P24
- **Behaviour:** npm publishes while binaries and the Homebrew formula silently stay on the old version.
- **Evidence:**
  - C57: `.github/workflows/release.yml:78-221`, CONFIRMED, Medium
  - P24: `.github/workflows/release.yml:7-86`, PLAUSIBLE, Low
- **Merge rationale:** One defect: the upload job is triggered by a release event the fallback token cannot emit. Read from the workflow by C57 and P24 (P24 rates it PLAUSIBLE because run history is not visible).
- **Severity:** ranked Medium, the highest cited. Cited severities: C57 Medium, P24 Low.
- **Acceptance check:** none given by the source finding.
- **Fix group:** J. Release and supply chain

#### F73 (Medium): Library consumers install the playground UI stack and development tools as production dependencies

- **Cited:** C58, S11
- **Behaviour:** Every consumer installs React and related packages that only the pre-bundled playground uses.
- **Evidence:**
  - C58: `package.json:126-156`, CONFIRMED, Medium
  - S11: `package.json:124-209`, CONFIRMED, Low
- **Merge rationale:** One defect, found by C58 and S11.
- **Severity:** ranked Medium, the highest cited. Cited severities: C58 Medium, S11 Low.
- **Acceptance check:** none given by the source finding.
- **Fix group:** D. Packaging and asset resolution (what an installed copy actually does)

#### F74 (Medium): The public generate wrappers retry every failure through an identical fallback and derive the highlight path unsafely

- **Cited:** C60
- **Behaviour:** Every failure is processed and reported twice; with an upper-case extension both variants are written to the same file.
- **Evidence:**
  - C60: `src/index.ts:131-134`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** F. CLI option model and front-end parity

#### F75 (Medium): Coverage thresholds and end-to-end gating overstate what is tested

- **Cited:** C61
- **Behaviour:** Forty-seven source files, including the CLI entry, are absent from coverage; the binary target aliases to the Node CLI in CI.
- **Evidence:**
  - C61: `vitest.config.ts:16-33`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** I. Tests and CI

#### F76 (Medium): The serializer strips every underscore escape

- **Cited:** C71
- **Behaviour:** Literal underscores become emphasis in HTML, PDF and DOCX.
- **Evidence:**
  - C71: `src/extensions/remark/legal-markdown-processor.ts:539-549`, CONFIRMED, Medium
- **Merge rationale:** Single source, from the focused pass: the AST is not the hand-off format, so escapes do not survive re-parsing.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F77 (Medium): Fields are handled differently by node type

- **Cited:** C72
- **Behaviour:** A field in a link destination is left literal, an image in a legal header is dropped, and tracking spans break URLs and table cells.
- **Evidence:**
  - C72: `src/plugins/remark/template-fields.ts:1018-1029`, CONFIRMED, Medium
- **Merge rationale:** Single source, from the focused pass.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F78 (Medium): Release jobs expose publishing credentials to all dependency code and run actions pinned to mutable tags

- **Cited:** S3
- **Behaviour:** A compromised dependency or action tag can alter what is published to npm, the release assets and the Homebrew tap.
- **Evidence:**
  - S3: `.github/workflows/release.yml:27-80`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** J. Release and supply chain

#### F79 (Medium): The install script and binaries have no checksum or signature, use a fixed shared temp path, and move into a system directory with no permission handling

- **Cited:** S4, P21, U24
- **Behaviour:** The documented curl-pipe install fails with a raw mv error on a default macOS, and nothing lets a user verify what was installed.
- **Evidence:**
  - S4: `scripts/install.sh:26-33`, CONFIRMED, Medium
  - P21: `scripts/install.sh:29-33`, PLAUSIBLE, Medium
  - U24: `scripts/install.sh:28-36`, PLAUSIBLE, Medium
- **Merge rationale:** One defect area in the same script: S4 confirmed the missing integrity checks by reading; P21 and U24 rate the permission failure PLAUSIBLE because the script was not run.
- **Acceptance check:** none given by the source finding.
- **Fix group:** J. Release and supply chain

#### F80 (Medium): The lockfile is nine months stale and carries known advisories on shipped paths

- **Cited:** S5
- **Behaviour:** Binaries and the hosted bundle freeze vulnerable versions of core-path libraries.
- **Evidence:**
  - S5: `package-lock.json:1`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** J. Release and supply chain

#### F81 (Medium): Document content is written to predictable temp paths with default permissions, and renderer processes have no timeout

- **Cited:** S6
- **Behaviour:** On a shared host another local user can read rendered contracts or replace the input before the browser opens it.
- **Evidence:**
  - S6: `src/extensions/generators/pdf-connectors/system-chrome-connector.ts:113-150`, CONFIRMED, Medium
- **Merge rationale:** Single source; overlaps the shared PDF temp file entry on the cwd path.
- **Acceptance check:** none given by the source finding.
- **Fix group:** E. Trust model and document-driven side effects

#### F82 (Medium): In the interactive UI a document with force commands runs without confirmation and can write Markdown into a .pdf file, and a custom archive directory silently redirects outputs

- **Cited:** U13, U14, C64
- **Behaviour:** The user is shown success above an empty file list, or finds outputs and source moved where the summary never said.
- **Evidence:**
  - U13: `src/cli/interactive/service.ts:126-161`, CONFIRMED, Medium
  - U14: `src/cli/interactive/index.ts:57-146`, CONFIRMED, Medium
  - C64: `src/cli/interactive/index.ts:57-140`, PLAUSIBLE, Low
- **Merge rationale:** One defect area: U13 and U14 drove the UI and confirmed both paths; C64 read the same code and rated it PLAUSIBLE.
- **Severity:** ranked Medium, the highest cited. Cited severities: U13 Medium, U14 Medium, C64 Low.
- **Acceptance check:** none given by the source finding.
- **Fix group:** K. Playground and interactive UI

#### F83 (Medium): init overwrites an existing config without notice and cannot run without a terminal

- **Cited:** U11, P14
- **Behaviour:** A teammate running init replaces a hand-written config; in CI it prints a stack trace and exits 0 with nothing written.
- **Evidence:**
  - U11: `src/cli/index.ts:255-331`, CONFIRMED, Medium
  - P14: `src/cli/index.ts:241-332`, CONFIRMED, Medium
- **Merge rationale:** Two defects in the same command.
- **Acceptance check:** none given by the source finding.
- **Fix group:** G. Configuration

#### F84 (Medium): The playground .pdf button opens the print dialog and does nothing when the popup is blocked

- **Cited:** U20
- **Behaviour:** With a popup blocker the button appears dead.
- **Evidence:**
  - U20: `src/web/src/hooks/useLegalMarkdown.ts:112-132`, CONFIRMED, Medium
- **Merge rationale:** Single source (code reading, not rendered).
- **Acceptance check:** none given by the source finding.
- **Fix group:** K. Playground and interactive UI

#### F85 (Medium): Choosing a playground example replaces the editor content with no confirmation or persistence

- **Cited:** U21
- **Behaviour:** An edited document is gone and must be re-entered.
- **Evidence:**
  - U21: `src/web/src/App.tsx:141-147`, CONFIRMED, Medium
- **Merge rationale:** Single source (code reading, not rendered).
- **Acceptance check:** none given by the source finding.
- **Fix group:** K. Playground and interactive UI

#### F86 (Medium): The same options carry contradictory names across CLI, playground and interactive UI

- **Cited:** U22
- **Behaviour:** A user cannot map a setting from one surface to another without experimenting.
- **Evidence:**
  - U22: `src/web/src/components/OptionsPopover.tsx:91-168`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** F. CLI option model and front-end parity

#### F87 (Medium): The same facts live in three to five documents that already disagree

- **Cited:** D30
- **Behaviour:** A user gets different answers for a helper name or output depending on the page.
- **Evidence:**
  - D30: `docs/reference/troubleshooting.md:1-20`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** H. Documentation purge and repair

#### F88 (Medium): Output and tracking docs have wrong file lists, defaults and connector behaviour

- **Cited:** D33
- **Behaviour:** A user relies on fields in code blocks being skipped, or on headers and logos that only one PDF connector produces.
- **Evidence:**
  - D33: `docs/output/README.md:107-114`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** H. Documentation purge and repair

#### F89 (Medium): Fulfilled plans, a build prompt and a one-off audit sit among current docs with no status

- **Cited:** D35
- **Behaviour:** An agent told to follow the docs can re-execute an already-shipped plan including its commit steps.
- **Evidence:**
  - D35: `docs/plans/2026-03-06-export-formats-playground.md:1-10`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** H. Documentation purge and repair

#### F90 (Medium): Navigation gaps and no vulnerability-reporting route

- **Cited:** D36, S12
- **Behaviour:** Ten documents have no inbound link, the API reference is published nowhere, and a researcher has only public issues and placeholder contacts.
- **Evidence:**
  - D36: `docs/README.md:13-84`, CONFIRMED, Medium
  - S12: `docs/reference/security.md:869-875`, CONFIRMED, Low
- **Merge rationale:** D36 and S12 both found the missing SECURITY.md and placeholder contacts; D36 adds the navigation gaps.
- **Severity:** ranked Medium, the highest cited. Cited severities: D36 Medium, S12 Low.
- **Acceptance check:** none given by the source finding.
- **Fix group:** H. Documentation purge and repair

#### F91 (Medium): Docstrings, script headers and the changelog advertise things that do not exist

- **Cited:** D37
- **Behaviour:** The generated API landing text promises RST and LaTeX support.
- **Evidence:**
  - D37: `src/index.ts:1-41`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** H. Documentation purge and repair

#### F92 (Medium): A heading containing two pipes gets a warning badge written into the document

- **Cited:** C81
- **Behaviour:** A diagnostic meant for the author appears in the heading of the contract sent to a counterparty.
- **Evidence:**
  - C81: `src/plugins/remark/cross-references.ts:265-270`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F93 (Medium): A value shaped like bracketed text is treated as missing at root level but printed through helpers and loops

- **Cited:** C83
- **Behaviour:** A value such as [REDACTED] renders as an unresolved placeholder.
- **Evidence:**
  - C83: `src/plugins/remark/template-fields.ts:194-196`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F94 (Medium): The optional-clause regex consumes ordinary Markdown and is exponential on a bracketed block of about 30 lines

- **Cited:** C84, S15
- **Behaviour:** Reference links, footnotes and task boxes followed by braces are eaten; a 73-byte document keeps the processor busy for 30 seconds, and a bracketed drafting note can trigger it by accident.
- **Evidence:**
  - C84: `src/core/pipeline/string-transformations.ts:351-400`, CONFIRMED, Medium
  - S15: `src/core/pipeline/string-transformations.ts:359-366`, CONFIRMED, Medium
- **Merge rationale:** One defect: the same regex at the same line. C84 found the false matches; S15 measured the blow-up and adds an unbounded padding width in header formats.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F95 (Medium): The same missing, empty or non-scalar value renders five different ways depending on where it is referenced

- **Cited:** C85
- **Behaviour:** A party with no name inside a loop silently gets the document-level name; a missing value through a helper prints the word undefined.
- **Evidence:**
  - C85: `src/extensions/template-loops.ts:488-520`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F96 (Medium): One unsupported or stray template token anywhere, including inside code, aborts the whole document with a parser error

- **Cited:** C86
- **Behaviour:** An unclosed brace inside a code span stops the contract from rendering, with no hint about the cause.
- **Evidence:**
  - C86: `src/extensions/template-loops.ts:179`, CONFIRMED, Medium
- **Merge rationale:** Single source; adjacent to the legacy-syntax and missing-date aborts.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F97 (Medium): Running the CLI in a directory executes the legalmd.config.js found there

- **Cited:** S16
- **Behaviour:** Processing a received folder of contracts runs code supplied with the folder.
- **Evidence:**
  - S16: `src/config/index.ts:18-25`, CONFIRMED, Medium
- **Merge rationale:** Single source, confirmed by execution.
- **Acceptance check:** none given by the source finding.
- **Fix group:** E. Trust model and document-driven side effects

#### F98 (Medium): The 11 header golden fixtures are single run-on lines, so they number one heading each

- **Cited:** C88
- **Behaviour:** Removing the no-reset or no-indent behaviour leaves every golden test green.
- **Evidence:**
  - C88: `tests/golden/fixtures/20-headers-basic/input.md:7-8`, CONFIRMED, Medium
- **Merge rationale:** Single source. The input shape matches what the docs formatter does to header samples (D7), which the source notes but did not prove.
- **Acceptance check:** none given by the source finding.
- **Fix group:** I. Tests and CI

#### F99 (Medium): Plugin unit tests run a hand-built pipeline that production does not, and pin behaviours the real pipeline contradicts

- **Cited:** C89
- **Behaviour:** Tests show helper-call syntax and ternaries working that abort a real document.
- **Evidence:**
  - C89: `tests/unit/plugins/remark/template-fields.test.ts:229-607`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** I. Tests and CI

#### F100 (Medium): The golden harness cannot see date values, line endings or the HTML document structure, and 60 expected.html files are read by no test

- **Cited:** C91, C92
- **Behaviour:** Any date equals any other in the metadata comparison; the stale HTML files already contradict the Markdown beside them.
- **Evidence:**
  - C91: `tests/golden/runner.test.ts:64-97`, CONFIRMED, Medium
  - C92: `tests/golden/fixtures/54-frontmatter-arrays-atomic/expected.html:7`, CONFIRMED, Medium
- **Merge rationale:** Two findings on the same harness: what it normalises away (C91) and the baseline it never reads (C92).
- **Acceptance check:** none given by the source finding.
- **Fix group:** I. Tests and CI

#### F101 (Medium): Ordinary Markdown, the template escape, clause expressions, CRLF input and most header formats have no golden fixture, and several have no test at all

- **Cited:** C93
- **Behaviour:** The defects found by hand in the parsing and substitution pipeline sit exactly where no test looks.
- **Evidence:**
  - C93: `tests/golden/COVERAGE.md:1-31`, CONFIRMED, Medium
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** I. Tests and CI

### Low

#### F102 (Low): CI security gate cannot fail and other CI hygiene gaps

- **Cited:** C66, S8
- **Behaviour:** The audit step always passes, token permissions are broader than needed, and several checks do not cover what they appear to.
- **Evidence:**
  - C66: `.github/workflows/ci.yml:106-110`, CONFIRMED, Low
  - S8: `.github/workflows/ci.yml:106-110`, CONFIRMED, Low
- **Merge rationale:** One defect in the same workflow line, found by C66 and S8.
- **Acceptance check:** none given by the source finding.
- **Fix group:** I. Tests and CI

#### F103 (Low): Processing is not idempotent and silently normalises ordinary Markdown

- **Cited:** C74
- **Behaviour:** Feeding output back in wraps signature lines again; bare e-mail addresses become autolinks.
- **Evidence:**
  - C74: `src/plugins/remark/signature-lines.ts:113-150`, CONFIRMED, Low
- **Merge rationale:** Single source, from the focused pass.
- **Acceptance check:** none given by the source finding.
- **Fix group:** C. Parsing and substitution pipeline (maintainer focus: AST parse, substitutions, alterations)

#### F104 (Low): About 1,600 lines of unwired plugins, three dead core modules and a plugin-order validator that validates nothing

- **Cited:** C63
- **Behaviour:** The documented single source of truth for plugin order is not used by the runtime.
- **Evidence:**
  - C63: `src/plugins/remark/plugin-order-validator.ts:1-400`, CONFIRMED, Low
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** I. Tests and CI

#### F105 (Low): Tautological, long-skipped and tree-polluting tests

- **Cited:** C67
- **Behaviour:** Six tests assert only that true is true; a test run leaves files in the repository root.
- **Evidence:**
  - C67: `tests/integration/cross-platform.integration.test.ts:255-283`, CONFIRMED, Low
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** I. Tests and CI

#### F106 (Low): The playground loads fonts from Google on every start

- **Cited:** S10
- **Behaviour:** The self-contained playground makes an undocumented outside request and stalls when that host is filtered.
- **Evidence:**
  - S10: `src/web/src/index.css:1`, CONFIRMED, Low
- **Merge rationale:** Single source; C56 observed the stall.
- **Acceptance check:** none given by the source finding.
- **Fix group:** K. Playground and interactive UI

#### F107 (Low): Small message defects in the CLI and interactive UI

- **Cited:** U25
- **Behaviour:** A tip suggests a command that changes nothing; a prompt prints a literal backslash-n.
- **Evidence:**
  - U25: `src/cli/index.ts:714-725`, CONFIRMED, Low
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** F. CLI option model and front-end parity

#### F108 (Low): The system-chrome connector reports failure after writing the PDF

- **Cited:** P22
- **Behaviour:** The run exits 1 with a stack trace although the PDF was written.
- **Evidence:**
  - P22: `src/extensions/generators/pdf-connectors/system-chrome-connector.ts:141-147`, CONFIRMED, Low
- **Merge rationale:** Single source, on one machine.
- **Acceptance check:** none given by the source finding.
- **Fix group:** D. Packaging and asset resolution (what an installed copy actually does)

#### F109 (Low): Template leftovers: placeholder URLs and contacts, Spanish examples, an unexpanded date

- **Cited:** D40
- **Behaviour:** A contributor copies a clone URL that does not exist.
- **Evidence:**
  - D40: `docs/development/README.md:141-276`, CONFIRMED, Low
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** H. Documentation purge and repair

#### F110 (Low): Golden README and coverage table have drifted from the runner and the corpus

- **Cited:** C95
- **Behaviour:** The README names a function the runner does not use and the coverage table omits 14 fixtures.
- **Evidence:**
  - C95: `tests/golden/README.md:3-4`, CONFIRMED, Low
- **Merge rationale:** Single source.
- **Acceptance check:** none given by the source finding.
- **Fix group:** I. Tests and CI

## 4. Conflicts

### 4.1 Judgment conflicts (both views kept, with a recommendation)

1. **Behaviour gaps: fix the code or fix the docs?** (F12, F13, F14, F21, F41)
   - Docs audit (D15, D16, D17, D24, D19): until the code changes, state the limitation in the docs.
   - Codebase audit (C4, C9, C10, C17, C33): the documented behaviour is the reasonable one; fix the code.
   - Recommendation: fix the code for bracket-clause conditions, cross-reference numbering and stylesheet lookup, because each one silently produces a wrong legal document. Import frontmatter merging and `--output-name` need a maintainer decision first (open questions 3 and 9). Do not rewrite those doc pages until the decision is made.
2. **Exit codes: implement the table or delete it?** (F10)
   - Process audit (P4): either is acceptable, but print one stable error line.
   - Docs audit (D8): replace the table with the real 0/1 contract now; distinct codes are a code change to make first.
   - Recommendation: document 0/1 now and add the list of situations that exit 0 but are wrong. Decide on distinct codes together with strict mode.
3. **Invalid frontmatter: fatal by default or opt-in strictness?** (F7)
   - UX audit (U3): exit non-zero by default, with an opt-out.
   - Process audit (P5): add an opt-in `--strict` and honour the existing strict setting.
   - Codebase audit (C5): always warn; exit non-zero for file-producing runs.
   - Recommendation: always print the warning on stderr now; that part is not in dispute. Whether the default becomes fatal is a compatibility decision for the maintainer (open question 4).
4. **Trust model: enforce limits or rewrite the security docs?** (F4, F5)
   - Security audit (S1) and codebase audit (C1, C15): confine document-supplied paths and make document-driven side effects opt-in.
   - Docs audit (D1): replace the reference with an honest statement that documents are trusted input.
   - Recommendation: do both in the cheap direction. Confine `meta-*` output paths and import paths by default, since both are small changes, and rewrite `security.md` to list only real controls. Sandboxing and HTML sanitising wait for open question 1.
5. **`ui` and `playground` on npm: route them or document per channel?** (F34)
   - Codebase, process and UX audits (C29, P13, U5): point the npm bin at the router.
   - Docs audit (D5): either that, or state per install method which commands exist.
   - Recommendation: point the bin at the router; then help and README become true for every channel.
6. **Archive default: change the code or the docs?** (F36)
   - Process and codebase audits (P11, C35): default to `processed/` and refuse when the archive directory equals the source directory.
   - Docs audit (D9, D20): state that the default is the current directory and that the source is moved.
   - Recommendation: change the default and add the refusal. Both doc pages should lead with "the source file is moved" either way.
7. **Fictional pages: delete or build the promised commands?** (F35)
   - Docs audit (D3, D13, D14, D22): delete and shrink.
   - Process audit (P10): delete, then decide which promised commands are worth building (`doctor`, `validate`, `batch`).
   - Recommendation: delete first. Anything on a roadmap belongs on a labelled roadmap page, not in reference docs.

### 4.2 Fact conflicts

1. **Does the compiled binary always hang on DOCX?** (F33)
   - P8 (CONFIRMED): the local binary hung on `--docx` and was killed after 60 s; the two `[binary]` DOCX tests timed out, giving 4 failed tests.
   - C61 (finding CONFIRMED, this sub-claim labelled PLAUSIBLE by its author): the same kind of local build was "erratic (1 s to more than 45 s)", and the codebase run of the suite reported only 2 failures (WeasyPrint), which means the binary DOCX tests passed there.
   - Resolution: CONFIRMED against PLAUSIBLE, so the hang stands as reproduced. The two suite results are both observed, though, which makes this a nondeterministic hang, not a permanent one. Treat F33 as intermittent when writing its regression test, and see open question 13 for the released binary.
2. **Does the 10,000 limit ever fire?** (F59, F20)
   - D18 (CONFIRMED): the documented loop safety limit never runs; a 10,050-item loop completes.
   - C40 (CONFIRMED): a document with 10,001 template expressions is rejected with "Maximum template preprocessing iterations exceeded (10000)".
   - Resolution: not a contradiction once the triggers are separated. The counter counts expressions in one pass, not loop iterations. Both observations hold; the docs describe the limit wrongly and the code applies it to the wrong thing.
3. **Was the document-driven file write reproduced?** (F4)
   - The first security pass labelled its write chain PLAUSIBLE (read, not run) while C1 reproduced it. The second security pass ran it: an existing file outside the input directory was replaced, also through the library with content only.
   - Resolution: closed. C1 and S1 are both CONFIRMED by execution.
4. **Is the install-time system mutation real?** (F29)
   - U23 is PLAUSIBLE (not executed). C22 and S7 are CONFIRMED by tracing the script, also without executing it. C26 observed the runtime browser download for real.
   - Resolution: the runtime download is observed. The `apt-get` path is confirmed by reading only; nobody ran it. A fix should be verified in a disposable Linux container.

5. **Can the test suite see the day-early date defect?** (F19)
   - C7 (first codebase pass, CONFIRMED): the suite cannot see it because CI runs in UTC.
   - C94 (second codebase pass, CONFIRMED): 38 scoped tests fail under a Los Angeles timezone and 4 golden fixtures fail under Auckland.
   - Resolution: C94 measured it, so it stands. The product defect in C7 is unchanged; only the claim about the suite is corrected. CI stays green because it runs in UTC.
6. **Claims withdrawn by the second security pass** (F69, F41)
   - The first security pass suggested a request target such as `__proto__` would crash the embedded playground server, and that `--output-name` lets a document choose the CLI output file. Both were run and NOT REPRODUCED. A different crash was found instead (`GET /%00` kills the filesystem-mode server), and `--output-name` is ignored by the CLI, which agrees with the docs, process, UX and codebase audits.
   - Resolution: closed; neither claim is carried into this backlog.
7. **Do metadata values become live HTML?** (F25)
   - C16 and D1 (CONFIRMED): a frontmatter value breaks out of the `<meta>` tag into a live script element in `<head>`. The second security pass lists "metadata values becoming live HTML" as NOT REPRODUCED.
   - Resolution: not a contradiction. The security pass tested values inserted into the body through a field reference, which are escaped (C16 says the same), and it separately confirmed the `<meta>` break-out by execution.

No CONFIRMED-against-CONFIRMED contradiction about the same behaviour remains open.

## 5. Cross-audit patterns

These themes were hit independently by several audits. Each one matters more than the severity of its individual entries suggests.

1. **The tool fails open.** Invalid YAML, missing imports, unknown conditions, unreadable CSS, failed exports and unknown options all produce a plausible document, exit 0 and a success line. Codebase, process, UX and docs audits each reached this on their own (F7, F8, F9, F12, F54, F10). For a generator of legal documents this is the dangerous direction.
2. **Text is rewritten as strings before and after the AST exists** (maintainer focus). Six of the seventeen alteration steps are regex or template passes with no knowledge of Markdown structure, four of them before the parser runs; imports load in the middle; and output formats are produced by re-parsing serialized Markdown with a second parser. This one design explains F12, F14, F15, F16, F18, F63, F76, F49, F62, F77 and the header-class half of F21. The second pass adds that each regex-found directive has a class of false positives in ordinary prose (F8, F49, F92, F94) and that value rendering has no single owner (F51, F93, F95). The codebase reports (first pass section 2 map and design tension 1; second pass design tensions 4 and 5) propose: resolve imports and merge metadata first, run one template pass over the assembled document, then use remark for structure only, and generate HTML from the AST.
3. **Paths and assets are resolved from the working directory.** Stylesheets, the version string, the PDF temp file, config search, the archive default and output directories each use the cwd by a different rule (F21, F53, F2, F40, F36, F37, F1). The tests pass because they run from the repository root.
4. **The documentation describes a different product.** About half of `docs/` names flags, options, error codes, security controls and APIs with no match in `src/`. Docs, process, codebase, security and UX audits all hit it (F6, F35, F5, F10, F42, F43, F44).
5. **The document is both data and control plane.** Frontmatter can choose output formats, export paths and CSS, imports read any path, metadata is published into output, and the interactive UI runs document commands without confirmation (F4, F5, F25, F65, F24, F82). The security docs describe the opposite.
6. **One document per process is assumed, but the API is async.** The field tracker singleton, the PDF temp filename and global parser options all break under the library's own concurrent helpers (F2, F23, F81). The security second pass adds that state also leaks from one document to the next through `Object.prototype` (F24).
7. **Three front ends re-implement option mapping.** The CLI's two branches, the interactive UI and the binary router each build options by hand and drop different flags (F39, F34, F41, F86, F74).
8. **The tests do not test what ships.** CLI tests run the previous build, the binary target aliases to the Node CLI in CI, no test sets a timezone or runs outside the repo root, and tests pin broken behaviour (F30, F31, F75, F48, F33, F19). The second codebase pass measured it: 34 of 64 golden fixtures expect defective output, the merge feature can be deleted with 138 tests green, and plugin tests run a pipeline production never builds (F52, F99, F101).
9. **Side effects happen without consent.** Install runs a package manager and a browser download, tests rewrite tracked files, archiving moves the source (F29, F31, F32, F36).
10. **The Markdown output and the delivered formats are different documents.** Field tracking is forced on for HTML, PDF and DOCX, and HTML is produced by re-parsing serialized Markdown with a second parser. Header numbering, pipe text, signature lines and underscores all differ between what the tests assert on (Markdown) and what a user sends (F61, F49, F50, F76, F64).
11. **The formatter damages Legal Markdown samples wherever it runs.** The docs audit found it in the documentation (F38); the second codebase pass found header fixtures with the same run-on shape (F98).

## 6. What held up

- **YAML parsing safety:** safe schema, no code-execution tags; size, depth and alias limits fire (codebase, security).
- **Handlebars isolation:** private instance, prototype access blocked, body values HTML-escaped; the critical Handlebars advisories do not apply to this usage (codebase, security).
- **Child processes:** all spawns use argument arrays; no shell-injection path found (codebase, security).
- **Force-command guards:** `--css` and `--output-path` reject absolute and parent paths; protected flags cannot be set from a document (codebase, security, UX, docs).
- **Reserved-field filtering** for imported frontmatter and **circular-import detection** work (codebase, security).
- **Playground static file serving** contains request paths; traversal attempts return 404 (codebase, security).
- **No secrets** in the tree or in 282 commits of history; no telemetry; license set is compatible with MIT (security).
- **CI trigger hygiene:** `pull_request` only, no untrusted text in `run:` blocks, publish tokens scoped to single steps, Pages uses an environment and OIDC (security).
- **Header numbering** in `headers.ts` matches configured formats for levels 1 to 6; the format-token tables in the docs are right (codebase, docs).
- **Core template behaviour:** `#if` with infix operators, `#each`, `#with`, `lookup`, loop data variables, string helpers, token date formats (codebase, docs).
- **Standard Markdown survives the round trip:** tables, nested and task lists, blockquotes, hard breaks, reference links, footnotes, strikethrough, HTML blocks, and directives inside fenced code (codebase focus pass).
- **Golden runner mechanics** (discovery, explicit update flag, fixed clock, option allow-list) work, and all 13 mutants of wired code were killed; what is unsound is how expectations are produced (codebase, both passes).
- **Header numbering on well-formed input** and **imports that are a whole paragraph and succeed** produce the documented output (codebase pass 2).
- **No `eval`, `new Function` or dynamic import** of a document-controlled path anywhere in `src/`; body field values are HTML-escaped; an imported file cannot change header formats (security pass 2, by execution where stated).
- **Typecheck, lint, format check and build** are green on a clean checkout (codebase, process, docs).
- **Generation from the packed tarball** works for Markdown, HTML, DOCX and PDF; re-runs are idempotent (process).
- **`--stdin` and binary-format guards** reject impossible combinations with clear messages (process, UX).
- **Explicit archive directory:** correct naming, conflict suffix, source left in place when generation fails first (process, codebase).
- **`--help`** is grouped, accurate to the option definitions, and suggests corrections for mistyped flags (UX, docs).
- **Missing-input error** names the resolved path and the configured input directory (UX, process).
- **Corrupt config file** stops with the file, line and column (process).
- **PDF backend auto-detection** needed no input and the dependency message lists every route (UX, process).
- **Interactive UI basics:** sensible defaults, validation, summary then confirm, clean exit on Ctrl+C (UX).
- **Docs that are close to the code:** README structure and API example, `configuration.md` defaults, `pdf-generation.md`, `docx-generation.md`, `html-generation.md`, `field-tracking.md` types, `03_processing_pipeline.md` and `string-transformations.md`, the migration mapping tables, CHANGELOG 4.0.0 to 4.3.0 (docs).

## 7. Open questions (maintainer only)

1. **Is processing third-party or untrusted templates a supported use?** This sets the severity of F4, F5, F26 and the other group E entries, and decides whether `security.md` is a description or a roadmap. If templates are always self-authored, C1 drops to High and the boundary findings to Medium. (codebase, security, docs)
2. **Are bracket clauses meant to support expressions, or flat keys only?** (codebase, docs)
3. **Is frontmatter merging from imports still a supported feature?** It is dead end to end yet has three flags and a docs page; the golden fixtures suggest the current behaviour is at least known. (codebase, docs)
4. **Should invalid frontmatter, a missing import or unreadable CSS be fatal by default?** Is exit 0 on invalid YAML a deliberate compatibility choice inherited from the Ruby tool? Should the existing strict setting imply a strict exit? (codebase, process, UX)
5. **Are YAML dates calendar dates (timezone-free)?** What is the frontmatter `timezone` key meant to control? (codebase)
6. **Which cross-reference implementation survives,** and are the `Article` / `Section` reference defaults deliberate while header defaults are `%n.`? (codebase)
7. **Is concurrent use supported,** both in-process and as parallel CLI runs in one directory? The docs recommend it. (codebase, process)
8. **What is the supported Node floor, and is CommonJS `require` support intended?** `engines` says 18, dependencies need 20.18+, CI tests 20 and 22, releasing needs 22.14. (codebase, docs)
9. **Which half-implemented surfaces are supported or abandoned:** `--output-name`, `--to-markdown` as a file output and its name, `--no-mixins` and `@include`, header levels 7 to 9, custom `fieldPatterns`, RST/LaTeX input, the dead config keys, `paths.input` / `paths.output` overriding shell-relative paths? (codebase, UX, docs)
10. **Is `paths.archive: '.'` intentional,** or should the default be `processed`? (process)
11. **Should `legal-md ui` and `legal-md playground` work from npm?** Should the `legal-md` npm name be registered to protect `npx legal-md`? (codebase, process, UX, docs)
12. **Is the installed package meant to ship styled output by default,** and is the placehold.co logo in `default.css` intentional? (codebase)
13. **Release state that the repository cannot show:** is `RELEASE_TOKEN` set and what kind of token is it; did the upload job run for 4.3.0; do the released macOS binaries hang on `--docx`; does the published 4.3.0 tarball show the ESM export loss; is `NPM_TOKEN` an automation token and would trusted publishing be acceptable; who can create a release; is an Apple Developer ID available for signing? (codebase, process, security, docs)
14. **CI and dependency gates:** is the security-audit job a required check, and why has no dependency update landed since 2026-03-07 with weekly Dependabot configured? (security)
15. **Is the unconditional `--no-sandbox` there for a specific environment,** and would an opt-in break a known user? (security)
16. **Is executing `legalmd.config.js` / `.ts` from the working directory intended?** (security)
17. **Is the `postinstall` step still wanted,** given the system-chrome and WeasyPrint connectors? Does any supported environment need the `apt-get` part? (process, UX)
18. **Which install and distribution extras are still supported:** `scripts/install-from-npm-osx.sh`, the Spanish zip packages, `standalone.html`? Were `~/.legalmd`, `legal-markdown.config.js` and `~/.config/legal-markdown-js/.env` ever shipped formats that need a migration? (codebase, process, UX)
19. **Docs decisions:** is the wide deletion acceptable; keep or archive the historical plans and prompt; publish the generated API reference or drop it from the build; are the example generators still the source of truth; turn off embedded-code formatting for docs; should `llms.txt` keep linking raw `main` URLs? (docs)
20. **Is the library embedded in any long-lived or multi-user process today** (a web service, a queue worker, an editor extension)? If so, the prototype-pollution and shared-tracker defects (F24, F23) are live there now. Is `force_commands` meant to work through the library API, or only the CLI? (security)
21. **Does the `GoogleUpdater` directory need attention** after the second security pass launched Chrome? Should a later pass verify the Chrome half of S2 in a disposable VM or container? (security)
22. **Which pinned behaviours are intended?** The in-document warning badge for a misplaced cross-reference key, the rule that a bracketed value means "missing", headers written on one line staying unsplit, and text beside an import directive on the same line. Which of the 34 golden fixtures record behaviour you consider correct? (codebase pass 2)
23. **Should empty-string and null fields print nothing, a visible marker, or the placeholder?** Tests pin all three in different contexts. (codebase pass 2)
24. **Which timezone should the test suite and CI run in,** and should "today" be the local or the UTC date? Were the `expected.html` files meant for a runner that was never written? (codebase pass 2)
