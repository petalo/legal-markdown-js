# Codebase audit, supplementary pass: golden corpus and pipeline tests. legal-markdown-js, 2026-12-01

Snapshot `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52` (short `42d91c9`, v4.3.0), clean tree apart from untracked audit reports. This is a second pass at the same snapshot with a scope narrowed by the maintainer: the golden test corpus and the tests of the processing pipeline, read as evidence about Markdown-to-AST parsing and the substitution pipeline. The first pass (`docs/audits/2026-12-01-42d91c9/codebase-audit-2026-12-01.md`, findings C1-C74) read all of `src/` but no tests or fixtures. IDs here start at C75.

21 new findings: 0 Critical, 6 High, 14 Medium, 1 Low. Evidence: 21 CONFIRMED. For 33 of the 74 prior findings this pass adds test evidence, and for two of them (C7, C68) it corrects the stated scope (section 5); none is fixed, because the snapshot is the same.

The short version: the tests are green because they describe what the code does, not what the product promises. 34 of the 64 golden fixtures have an expected output that contains a known defect, and the coverage table marks them all as passing features. The frontmatter-merge feature can be deleted and all 138 tests around it stay green. Reading the fixtures also surfaced four High product defects the first pass missed.

## 1. Summary table

| ID | Severity | Area | Issue | Location | Evidence |
|---|---|---|---|---|---|
| C75 | High | Correctness | The word `@import` anywhere in a paragraph, or any text beside an import directive, fuses every block of the document into one line, even when the import succeeds | `src/plugins/remark/imports.ts:380` | CONFIRMED |
| C76 | High | Correctness | In HTML, PDF and DOCX output, any text between two pipes that is not a known key is deleted (`wire \| cheque \| cash` loses "cheque") | `src/plugins/remark/cross-references.ts:465-474` | CONFIRMED |
| C77 | High | Correctness | Two signature lines on one line lose every underscore in HTML; a signature line on its own becomes a horizontal rule | `src/plugins/remark/signature-lines.ts:113-150` | CONFIRMED |
| C78 | High | Correctness | Unquoted YAML dates inside `{{#each}}` print the JavaScript `Date.toString()` text, with clock time and timezone name | `src/extensions/template-loops.ts:488-520` | CONFIRMED |
| C79 | High | Test-suite confidence | 34 of 64 golden fixtures pin defective output as the expected result, and `COVERAGE.md` marks them all as covered | `tests/golden/runner.test.ts:250-262` | CONFIRMED |
| C80 | High | Test-suite confidence | Deleting the frontmatter-merge step leaves all 138 merge, import and golden tests green; 5 of them fail if merging is made to work | `tests/integration/frontmatter-merge.integration.test.ts:214-235` | CONFIRMED |
| C81 | Medium | Correctness | A heading containing two pipes gets the text `⚠️*(cross-ref not extracted)*` written into the document | `src/plugins/remark/cross-references.ts:265-270` | CONFIRMED |
| C82 | Medium | Correctness | Header numbering changes with field tracking, combined tokens read one counter, a hard break fuses two headers, and a header that is only a pipe field loses its number | `src/plugins/remark/headers.ts:258-262` | CONFIRMED |
| C83 | Medium | Affordance mismatches | A value shaped like `[text]` is treated as missing at root level but printed through helpers and loops; the rule is undocumented | `src/plugins/remark/template-fields.ts:194-196` | CONFIRMED |
| C84 | Medium | Correctness | The optional-clause regex consumes ordinary Markdown (reference links, footnotes, task boxes, `a[0]{x}`) and leaves raw wrappers, dangling header markers and empty bullets | `src/core/pipeline/string-transformations.ts:351-400` | CONFIRMED |
| C85 | Medium | Incoherences | The same missing, empty or non-scalar value renders five different ways depending on where it is referenced | `src/extensions/template-loops.ts:488-520` | CONFIRMED |
| C86 | Medium | Missing functionality | One unsupported or stray template token anywhere, including inside code, aborts the whole document with a parser error | `src/extensions/template-loops.ts:179` | CONFIRMED |
| C87 | Medium | Incoherences | Imported files are processed by a different template dialect from the main file, and nested imports resolve only in top-level paragraphs | `src/plugins/remark/imports.ts:432-535` | CONFIRMED |
| C88 | Medium | Test-suite confidence | The 11 header golden fixtures are single run-on lines, so they number one heading each; `noReset` and `noIndent` can be removed without any golden failure | `tests/golden/fixtures/20-headers-basic/input.md:7-8` | CONFIRMED |
| C89 | Medium | Test-suite confidence | Plugin unit tests run a hand-built pipeline that production does not, and pin nine behaviours the real pipeline contradicts; one cross-reference file tests functions defined inside the test | `tests/unit/plugins/remark/template-fields.test.ts:229-607` | CONFIRMED |
| C90 | Medium | Test-suite confidence | Pipeline tests assert the opposite of their titles or compare the pipeline with itself | `tests/integration/legal-markdown.integration.test.ts:188-202` | CONFIRMED |
| C91 | Medium | Test-suite confidence | The golden harness cannot see date values, line endings, trailing whitespace or the HTML document structure | `tests/golden/runner.test.ts:64-97` | CONFIRMED |
| C92 | Medium | Test-suite confidence | 60 `expected.html` files are read by no test and already contradict the `expected.md` beside them | `tests/golden/fixtures/54-frontmatter-arrays-atomic/expected.html:7` | CONFIRMED |
| C93 | Medium | Test-suite confidence | Ordinary Markdown, the `\{{ }}` escape, clause expressions, CRLF input and most header formats have no golden fixture, and several have no test at all | `tests/golden/COVERAGE.md:1-31` | CONFIRMED |
| C94 | Medium | Test-suite confidence | The suite depends on the machine timezone: 38 tests fail in Los Angeles and 4 golden fixtures fail in Auckland | `tests/unit/extensions/helpers/date-helpers.test.ts:13` | CONFIRMED |
| C95 | Low | Documentation | Golden README and coverage table have drifted from the runner and the corpus | `tests/golden/README.md:3-4` | CONFIRMED |

## 2. System map: test and fixture architecture for the scoped area

Evidence labels apply to each statement. CONFIRMED means read in code and observed in a run.

**Golden runner.** `tests/golden/runner.test.ts` discovers every directory under `tests/golden/fixtures/`, reads `input.md`, calls `processLegalMarkdown(input, {...config.options, basePath: fixtureDir})` from `src/index`, and compares the result with `expected.md` after normalising both sides (CRLF to LF, trailing whitespace stripped per line, trailing newlines stripped). CONFIRMED. If `expected-metadata.yaml` exists, `result.metadata` is compared after `normalizeForYaml`. CONFIRMED. The clock is faked to `2026-03-04T12:00:00Z`. CONFIRMED.

**How expected files come to exist.** `UPDATE_GOLDEN=1` writes the current output to `expected.md` and the current metadata to `expected-metadata.yaml`, then compares the output with what it just wrote. The README's "adding a new fixture" procedure is: write `input.md`, run update mode, confirm green. No step asks a person to check the generated output. CONFIRMED (`README.md:68-75`, `runner.test.ts:250-262`). This is the mechanism behind C79.

**Corpus.** 64 fixtures, 305 files: 64 `input.md`, 64 `expected.md`, 63 `expected-metadata.yaml`, 60 `expected.html`, 9 `config.yaml`, 45 import files. CONFIRMED. Only six option keys are ever set: `enableFieldTracking` (6 fixtures), `noIndent`, `noReset`, `throwOnYamlError`, plus `expectedError`. The runner's allow-list has 25 keys. CONFIRMED. `expected.html` is read by nothing in the repository. CONFIRMED by grep over the whole tree.

**HTML golden.** `tests/golden/html.test.ts` holds five inline Markdown snippets (lists, table, blockquote, code, paragraphs) with no legal-markdown syntax, passes them to `generateHtml`, extracts `<body>` with cheerio, and compares with five files in `html-snapshots/`. CONFIRMED. No test sends a golden fixture through the HTML path. CONFIRMED.

**Unit and integration layers for the pipeline.** Three shapes exist:

- Whole-pipeline tests through `processLegalMarkdown` (most of `tests/integration`, `tests/unit/extensions/remark`). CONFIRMED.
- Single-plugin tests using `unified().use(remarkParse).use(<plugin>).use(remarkStringify)`. This pipeline lacks remark-gfm, the Phase 2 Handlebars pass, the custom serializer and the other plugins, so for main-document text much of what it exercises is unreachable in production. CONFIRMED (see C89).
- Tests of modules production never loads: `clauses.ts`, `cross-references-ast.ts`, `field-tracking.ts`, `debug-ast.ts`, most of `ast-mixin-processor.ts`. CONFIRMED by grep in `src`.

**Invariants the tests assume.**

- "Golden green means the documented feature works": false for 34 fixtures. CONFIRMED.
- "Tests run in UTC or east of it": assumed, never set. CONFIRMED (no `TZ` in config, setup or workflows).
- "One document at a time": assumed by every test that reads the global `fieldTracker` after a call. PLAUSIBLE (about 25 assertions by reading; no concurrent test exists).

**Golden coverage against the first report's 17-step alteration map.** Each row says what a fixture exercises and whether its expected output is sound. All CONFIRMED by reading every fixture and by the greps in section 3.

| # | Stage | Golden fixtures that reach it | What is pinned |
|---|---|---|---|
| 1 | Frontmatter parse | all with YAML; 84 (strict error) | 63 pins total metadata loss from quoted `@today` (C6); 83 pins the BOM defect (C70). No fixture for lenient invalid YAML, a body starting with `---`, or `---` inside a value |
| 2 | Underscore escaping in `{{ }}` | many (`snake_case` names) | sound |
| 3 | `\{{ }}` escape | none | nothing; no test anywhere in `tests/` |
| 4 | Custom `fieldPatterns` | none | nothing |
| 5 | Bracket clauses | 12, 13, 14, 42, 66, 67, 90, 99 | flat keys only. 13 pins a raw `\[...]{show_outer}` wrapper; 67 pins `{true}` deleting the clause (C4); 42 pins a dangling `lll.` |
| 6 | Handlebars | 64, 92-98, 99-locale, 100-107 | helpers broadly covered. 93 pins a doubled space in `numberToWords`; 103 pins `1.1576250000000001`. No `#with`, `lookup`, `@index`, nested loops or `../` |
| 7 | Markdown parse | 00 (three paragraphs), tables in 93 and 102, bullet lists, bold in 92 and 97 | no fence, blockquote, link, image, `_` emphasis, ordered list, raw HTML, footnote, hard break or backslash escape in any input |
| 8 | Imports | 01, 02, 50-56, 61, 66, 70-72, 91, 99, 104, 105 | 51, 70, 71, 72 pin fused output (C3); 50-56, 61, 99 pin unresolved imported fields (C10). No conditional or loop inside an import; `#section` only on a circular case |
| 9 | Legal header parser | 37, 38, 65-67, 83, 86, 87, 90, 91, 104 | plain text only. No link, emphasis or image beside a header; no CRLF |
| 10 | `@include` | none | nothing |
| 11 | Dates, signature lines | 104, 63, 66, 67; 62, 90, 97 | 63 pins `date-format: US` being ignored. Signature lines always follow a label, one per line |
| 12 | Root template fields | most | 101 pins tracking spans inside code spans (C46). None in link destinations or raw HTML |
| 13 | Cross-references | 91, 105; 36, 65, 66, 99 | 91 and 105 pin the header/reference disagreement (C9); 36, 99, 105 pin the warning badge (C81); 65 and 66 pin unresolved `\|Name\|` |
| 14 | Header numbering | 37, 38, 67, 83, 86, 87, 90, 91, 104 | 87 and 91 pin levels 7-9 as `#######` text (C44). Only `%n`, `%s`, `%t`, `%f` appear; no `%c`, `%r`, `%R`, `%l1`, `%02n` |
| 15 | Serializer | all | no user-written `\_` in any input (C71) |
| 16 | Escape restore | none | nothing |
| 17 | HTML generator | five plain snippets | nested document hidden by the body extraction (C91); orphaned `expected.html` (C92) |

## 3. Coverage accounting

- **Snapshot:** `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52`, tree clean apart from untracked `docs/audits/`. The only files written in the worktree are this report and its sidecar.
- **Toolchain:** macOS (Darwin 27.0.0, arm64), Node v24.21.0, vitest 4.0.18. Machine timezone is Central European Time; other zones were set with `TZ`.
- **Narrowed scope (maintainer instruction, overrides the spec's whole-repo read).** The golden corpus and the pipeline-level tests, judged against the parsing and substitution pipeline. The system map is limited to that area.
- **Prior reports.** Read in full: `docs/audits/2026-12-01-42d91c9/codebase-audit-2026-12-01.md`. Not read, to keep audit types independent: the docs, process, security, ux and fixes-backlog reports in that directory.
- **Read fully by the main session:** `tests/golden/README.md`, `COVERAGE.md`, `runner.test.ts`, `html.test.ts`, the five `html-snapshots`, and all 305 fixture files (every input, config, import, expected Markdown, expected metadata and expected HTML).
- **Read fully by four reader agents, one slice each** (about 30,000 lines of tests):
  - Headers and cross-references: 22 test files (`tests/unit/plugins/remark/headers*`, `header-indentation`, `custom-formats`, `css-classes`, `legal-headers-parser*`, `cross-references*`; `tests/integration/handlebars-headers`, `mixins-in-headers`, `imports-with-headers`, `cross-references-table-regression`; `tests/unit/playground/mixed-headers`; `tests/unit/cli/noindent-integration`), plus `headers.ts`, `legal-headers-parser.ts`, `cross-references.ts`, `docs/features/headers-numbering.md`.
  - Imports, merge, fields, dates, signatures: `imports*`, `mixins-internals`, `template-fields*`, `nested-helpers`, `dates*`, `signature-lines`, `escaped-underscores`, `special-characters`, `html-comments` unit tests; `frontmatter-import-merge`, `frontmatter-merge`, `frontmatter-type-mismatch`, `imports-with-html` integration tests; `tests/unit/core/utils/` merger, flattener, reserved-fields and timeout tests; `imports.ts`.
  - String phase: `string-transformations*`, `template-loops*`, `handlebars-engine*`, `bracket-values`, the eight helper test files, `yaml-parser*`, `frontmatter-comments`; ten `handlebars-*`, `template-loops`, `conditionals-after-variables`, `migration-equivalence`, `async-date-token` integration tests; `string-transformations.ts`, `template-loops.ts`, `handlebars-engine.ts`, `yaml-parser.ts`, the date and number helpers.
  - Whole pipeline: `tests/unit/extensions/remark/*` (4 files), `underscore-fix`, `italic-formatting`, `playground-integration`, `advanced-features`, `file-formats`; `legal-markdown.integration`, `core-functionality`, `legacy-remark-parity`, `pipeline-3-phase`, `no-reprocessing`, `field-tracking-highlighting`, `tracking-modes-matrix`, `plugin-order-validation`, `playground-cli-parity`, `force-commands-pipeline`; `tests/setup.ts`; `legal-markdown-processor.ts` in full.
- **Skimmed (titles or excerpts):** tests of unwired modules (`clauses*.ts` tests, `cross-references-ast*` tests were read in full by the header reader; `field-tracking*`, `debug-ast`, `ast-mixin-processor*` tests by titles), `signature-lines.ts`, `dates.ts`, `mixins.ts`, `template-fields.ts` from line 56.
- **Excluded:** `examples/`; tests for CLI plumbing, config, generator I/O, PDF and DOCX, playground UI, archive, batch and `tests/e2e`; `tests/fixtures/` outside what a scoped test loads; everything in `src/` not exercised by the scoped tests (the first pass covered it).
- **Method.** Each reader agent worked in its own copy, ran only targeted test files, probed `processLegalMarkdown` with roughly 130-170 inputs each, and applied source mutations to see which tests notice (about 45 mutations in total, each restored). The main session re-ran every defect that became a finding here, and every headline number, in its own copy before writing it down.
- **Commands run** (all in private copies made with `git archive HEAD` under `.../scratchpad/codebase-pass2/`, never in the worktree): `npm ci --ignore-scripts` with `PUPPETEER_SKIP_DOWNLOAD=true`; `npx vitest run tests/golden` under the local zone, `TZ=America/Los_Angeles` and `TZ=Pacific/Auckland`; targeted `npx vitest run <file>` for the scoped files; scratch vitest probe files calling `processLegalMarkdown` and `generateHtml` from `src/index`; a script that re-ran all 63 non-error fixtures with CRLF line endings and with a BOM prefix; source mutations of `headers.ts`, `imports.ts`, `legal-markdown-processor.ts` and others. In the worktree: `git rev-parse`, `git archive`, `git log` on three paths.
- **Not run, by instruction:** the full suite, `tests/e2e`, the PDF generator unit tests. Four scoped integration files that generate PDFs (`pipeline-3-phase`, `no-reprocessing`, `force-commands-pipeline`, `field-tracking-highlighting`) and `template-loops.integration` were read but not executed; statements about them rest on reading plus probes of the same inputs.
- **Golden result on the clean snapshot:** 71 passed (66 runner, 5 HTML) in the local zone and in Los Angeles; 4 failed in Auckland.
- **Assumptions taken in place of asking** (no user available): "defective output" in C79 means output that contradicts the documented behaviour or a first-pass finding, not output the maintainer may have accepted knowingly; if some of these behaviours are intended (for example the in-document warning badge), the count drops but the mechanism stands. Severity of the new product defects assumes HTML/PDF/DOCX are the deliverables people send out.
- **Blind spots.** DOCX and PDF rendering of the new product defects (only Markdown and HTML were observed); the five test files read but not run; whether the fixture inputs were reflowed by Prettier (the shape matches `proseWrap: always` at 80 columns and the directory is now in `.prettierignore`, but history was not used as evidence).

## 4. Findings by hunt category

### Correctness

#### C75 (High, CONFIRMED): The word `@import` anywhere in a paragraph, or any text beside an import directive, fuses every block of the document into one line, even when the import succeeds

- **Location:** `src/plugins/remark/imports.ts:380` (directive regex), `:285` (splice at root), `:436-465`
- **Scenario:** The regex `/@import\s+(?:"([^"]+)"|([^\s#]+))(?:#([^\s]+))?/g` matches inside any paragraph text. When the paragraph is not exactly one directive, the plugin splices phrasing nodes (text) into the root, and the serializer then writes the whole root as inline content. Reproduced:
  - Prose only, no import intended: `Use the @import directive.\n\nSecond paragraph.\n\nThird.` outputs `Use the @import directive.Second paragraph.Third.`
  - Successful import with text on the line: `# H\n\nPara one.\n\nBefore @import leaf.md after\n\n- a\n- b\n\nPara2` outputs `# HPara one.Before LEAF text. after* a\n* bPara2`. The heading, both paragraphs and the list are gone as structure.
  - Adjacent lines: `Before\n@import leaf.md\nAfter\n\nNext para` outputs `Before\nLEAF text.\nAfterNext para`.
  - An existing but empty file is reported as missing (`if (!fileContent)`): `A\n\n@import empty.md\n\nB` outputs `A@import empty.mdB`.
  - A section name with a space: `@import a.md#Sec Two` imports the whole file, fused, with a stray ` Two`.
  - Trailing punctuation joins the path: `See @import leaf.md.` looks for `leaf.md.`.
  Exit is 0 and `result.warnings` is empty in every case. The first report's C3 covers the failed-import path; this finding is that the same collapse needs no failure and no directive. A data value that contains `@import` and is printed through a helper triggers it too (see C69).
- **Reachability:** Public: CLI and API. A contract that mentions the syntax, or an author who writes a sentence around the directive, is enough.
- **Why the tests miss it:** `tests/unit/plugins/remark/imports.unit.test.ts:200-219`, `:239-263` and `:342-353` assert `toContain('# Before')` and `toContain('# After')`, which the fused string `# Before@import empty.md# After` satisfies. No test asserts block separation after an import.
- **Recommended direction:** Treat `@import` as a directive only when it is the whole paragraph; otherwise leave the text alone. Always splice block nodes (wrap residual text in a `paragraph`). Distinguish an empty file from a missing one.
- **Acceptance check:** `printf 'Use the @import directive.\n\nSecond paragraph.\n' | legal-md --stdin --stdout` prints two paragraphs separated by a blank line; a test asserts exact output for a document with text before and after an import.

#### C76 (High, CONFIRMED): In HTML, PDF and DOCX output, any text between two pipes that is not a known key is deleted

- **Location:** `src/plugins/remark/cross-references.ts:465-474`
- **Scenario:** When a text node contains at least one resolvable reference, every other `|...|` match in that node is treated as a missing reference. With field tracking on, the replacement is an empty span. `src/index.ts:117,152,271,293` force tracking on for HTML and PDF generation. Reproduced with `l. Payment |pay|` then `Per |pay|, choose one of: wire | cheque | cash.`:
  - Markdown output: `...choose one of: wire | cheque | cash.` (intact).
  - `generateHtml`: `choose one of: wire <span class="legal-field missing-value" data-field="crossref.cheque"></span> cash.` The word "cheque" and both pipes are gone.
  The Markdown preview and the delivered HTML/PDF therefore differ in content, and the loss is silent. A paragraph with no resolvable reference is left intact, so the behaviour depends on what else is in the paragraph.
- **Reachability:** Public: every `--html`, `--pdf`, `--docx` run and `generateHtml`.
- **Why the tests miss it:** No test in the header and cross-reference slice sets `enableFieldTracking: true` on the wired plugin; forcing `formatCrossRefValue` to return the plain value leaves all 356 tests in that slice green.
- **Recommended direction:** For an unknown key, always return the original text. Resolve `|key|` only for keys declared on a header (see also C73).
- **Acceptance check:** `generateHtml('l. Payment |pay|\n\nPer |pay|, choose one of: wire | cheque | cash.\n')` contains `wire | cheque | cash`.

#### C77 (High, CONFIRMED): Two signature lines on one line lose every underscore in HTML; a signature line on its own becomes a horizontal rule

- **Location:** `src/plugins/remark/signature-lines.ts:113-150`
- **Scenario:** Reproduced.
  - `By: ____________________ Title: ____________________` gives correct-looking Markdown with two `<span class="signature-line">` wrappers, but `generateHtml` renders `By: <span class="signature-line"><strong>...ten nested...</strong></span> Title: <span class="signature-line"></span>` with no underscore left. The HTML generator re-parses the Markdown with `marked`, and the two underscore runs pair up as strong emphasis across the spans. The signature block of the document prints as empty.
  - `Signed:\n\n____________________\n\nName` outputs `---` in Markdown and `<hr>` in HTML, because a line of underscores alone is a CommonMark thematic break and is parsed before the plugin runs.
  The single-line, label-first shape used by every golden fixture (62, 67, 90, 97) is the only one that works.
- **Reachability:** Public: default CLI path for any contract with a two-column signature row or a bare signature line.
- **Why the tests miss it:** `tests/unit/plugins/remark/signature-lines.unit.test.ts:58-72` checks only the Markdown string, and every test puts a label before the line. Disabling the signature plugin entirely leaves `frontmatter-merge.integration` and `escaped-underscores` green although both contain signature lines.
- **Recommended direction:** Emit signature lines in a form that survives a second Markdown parse (for example a span with no underscore content, drawn by CSS), and recognise a paragraph-level underscore run before it is parsed as a thematic break.
- **Acceptance check:** `generateHtml('By: ____________________ Title: ____________________\n')` contains two `signature-line` spans and no `<strong>`; `generateHtml('Signed:\n\n____________________\n\nName\n')` contains a `signature-line` span and no `<hr>`.

#### C78 (High, CONFIRMED): Unquoted YAML dates inside `{{#each}}` print the JavaScript `Date.toString()` text

- **Location:** `src/extensions/template-loops.ts:488-520`
- **Scenario:** js-yaml turns an unquoted `2025-03-01` into a `Date`. At root level `{{c.d}}` prints `2025-03-01`. Inside a loop the value is returned as the raw object and Handlebars stringifies it. Reproduced with `ms: [{d: 2025-03-01}]` and `{{#each ms}}Loop {{d}}{{/each}}`: output `Loop Sat Mar 01 2025 01:00:00 GMT+0100 (Central European Standard Time)`. The text changes with the machine's timezone, and west of UTC it shows the previous day (same cause as C7). A payment schedule or milestone list written the way the docs write dates produces this.
- **Reachability:** Public: any loop over items with unquoted dates.
- **Why the tests miss it:** No fixture or test has a date inside a loop item. Golden fixtures quote every date that goes through a helper.
- **Recommended direction:** Convert date-only YAML values to a calendar-date string (or a date-only type) once, at parse time, so every context sees the same value.
- **Acceptance check:** The input above prints `Loop 2025-03-01` under `TZ=UTC` and `TZ=America/Los_Angeles`.

#### C81 (Medium, CONFIRMED): A heading containing two pipes gets the text `⚠️*(cross-ref not extracted)*` written into the document

- **Location:** `src/plugins/remark/cross-references.ts:265-270` (called at `:345`)
- **Scenario:** Any heading, legal or plain ATX, whose text has `|...|` followed by more text gets a warning appended to the output itself. Reproduced:
  - `l. Fees | Costs | Taxes` outputs `# 1. Fees | Costs | Taxes ⚠️*(cross-ref not extracted)*`, and `generateHtml` puts it inside the `<h1>`.
  - `## Rates | Fees | Other` outputs the same badge with escaped asterisks.
  - `l. Payment |pay| Terms` outputs the badge and leaves `See |pay|` unresolved.
  Exit is 0 and nothing is printed on stderr. A diagnostic meant for the author ends up in the document sent to a counterparty. Golden fixtures 36, 99 and 105 and `tests/unit/plugins/remark/cross-references.unit.test.ts:470-482` pin the badge as correct.
- **Recommended direction:** Report a misplaced key on stderr or in `result.warnings` (and make the CLI print warnings); never write diagnostics into content. Do not treat spaced pipes as a key.

#### C82 (Medium, CONFIRMED): Header numbering changes with field tracking, combined tokens read one counter, a hard break fuses two headers, and a header that is only a pipe field loses its number

- **Location:** `src/plugins/remark/headers.ts:258-262`, `:606-650`; `src/plugins/remark/legal-headers-parser.ts:284-290`
- **Scenario:** All reproduced.
  - **Markdown and HTML number the same document differently.** `l. Intro`, `l. {{t}}` with `t: Section 2 Summary`, `l. End`: without tracking the output is `# 1. Intro`, `# Section 2 Summary`, `# 3. End` (the C42 heuristic); with tracking, which HTML/PDF always use, it is `# 2. <span ...>Section 2 Summary</span>`, because the heuristic does not look inside the span.
  - **Combined tokens.** With `level-four: '(%n%a)'` and `level-five: '(%n%a%r)'`, two level-4 headers and two level-5 headers print `(1a)`, `(2b)`, `(1ai)`, `(2bii)`. Every token reads the current level's counter. `docs/features/headers-numbering.md:384-393` shows `(2a)`, `(2b)`, `(2bi)`, `(2bii)` for this format. Tests only check the first item of each level, where all counters are 1.
  - **Hard break.** `l. Title␠␠\nll. Sub` (two trailing spaces) outputs `# 1. Titlell. Sub`.
  - **Pipe field as title.** `l. |co|` with `level-one: 'Article %n.'` outputs `# |co|` with no number and the field unresolved, while the counter still advances (`# Article 2. Next`). `tests/integration/legal-markdown.integration.test.ts:188-190` pins this under "Verify complex header numbering".
  - **A heading ending in a reference redefines the key.** `l. Payment |pay|`, `ll. Exceptions to |pay|`, `See |pay|.` prints `See Section 1..` and strips the reference from the sub-heading.
- **Recommended direction:** Decide numbering from the source text before substitution, give each token its own level, split header lines on break nodes as well as newlines, and treat a `|key|` at the end of a heading as a definition only when the key is new.

#### C84 (Medium, CONFIRMED): The optional-clause regex consumes ordinary Markdown and leaves raw wrappers, dangling header markers and empty bullets

- **Location:** `src/core/pipeline/string-transformations.ts:351-400`
- **Scenario:** The pre-pass matches any `[...]{...}` in raw text. The first report's C4 covers conditions that are not flat keys; these are different failures of the same regex. Reproduced:
  - Reference link followed by braces: `See [the docs][ref]{x}` outputs `See \[the docs]ref`.
  - `Array [1, 2]{3} end` outputs `Array  end`; `a[0]{show}` outputs `a`; `note[^1]{show}` loses the footnote reference; `- [ ]{done} task` outputs `- task`.
  - Nested clauses: `[Outer starts [inner removed]{b} and continues.]{a}` with `a: true` outputs the literal `\[Outer starts  and continues.]{a}`. Golden fixture 13 pins this.
  - A clause that is a whole header: `lll. [Hidden.]{nope}` leaves a paragraph containing `lll.`. Golden fixture 42 pins `months. lll.`.
  - A removed whole list item leaves an empty bullet; a removed inline clause leaves a double space.
- **Recommended direction:** Parse clauses with a small tokenizer that handles nesting and skips code, links and footnotes; remove the enclosing block when a clause was its only content.

### Incoherences

#### C85 (Medium, CONFIRMED): The same missing, empty or non-scalar value renders five different ways depending on where it is referenced

- **Location:** `src/extensions/template-loops.ts:488-520`
- **Scenario:** All reproduced.
  - **Empty string or null at root:** `e: ''`, `n: ~` print the raw placeholders `{{e}}`, `{{n}}`; `0` and `false` print. `tests/unit/plugins/remark/template-fields.test.ts:126-148` and `tests/integration/handlebars-edge-cases-extended.integration.test.ts:222-235` pin the placeholder.
  - **Empty string in a loop:** prints nothing; with tracking it is the visible text `[[items[0]]]` in a span whose `data-field` is `.` (golden fixture 106).
  - **Missing value through a helper:** `{{formatCurrency missing "USD"}}` prints the word `undefined`, tracked as a filled field.
  - **Missing property in a loop falls back to the root key of the same name:** root `name: ROOTNAME`, item without `name`, `{{#each ps}}{{role}}: {{name}}{{/each}}` prints `A: ROOTNAME`. In a list of parties, a party with no name silently gets the document-level name.
  - **Objects and prototype members:** `{{obj}}` prints `[object Object]`, `{{tags}}` prints `t0,t1`, `{{constructor}}` prints `function Object() { [native code] }`. Null loop items print `[object Object]`.
  - **Unresolved names with underscores are mangled:** `{{_missing_}}` is output as `{{*missing*}}` and `{{__missing__}}` as `{{**missing**}}`; `tests/unit/plugins/remark/special-characters.unit.test.ts:254` pins `{{*special*}}`.
  - **String truthiness:** `f: "false"` makes `{{#if f}}` include the clause.
- **Recommended direction:** One resolver with one rule for missing, empty and non-scalar values, used by root fields, loops and helpers; no implicit fallback to the root scope; never print internal placeholder text.

#### C87 (Medium, CONFIRMED): Imported files are processed by a different template dialect from the main file, and nested imports resolve only in top-level paragraphs

- **Location:** `src/plugins/remark/imports.ts:432-535`
- **Scenario:** Main-file text goes through Handlebars in Phase 2; imported text reaches only the AST plugins. The first report's C11 covers blocks not being evaluated in imports. The reverse also holds: imports accept syntax the main file rejects. Reproduced with a main file that has `date-format: legal` and an import containing `{{@today}} | {{@today[bogus]}} | {{tags[1]}} | {{upper(x)}} | {{a ? "y" : "n"}}`: the import renders `December 1st, 2026 | 2026-12-01 | b | HI | y`, while in the main file `{{@today}}` ignores `date-format`, `{{@today[bogus]}}` prints `bogus`, and each of the last three aborts the document. Moving a clause between the main file and a partial changes its meaning. Separately, inside an imported file `@import` is resolved only in top-level paragraphs: `- @import leaf.md` in a partial is left as text, while the same line in the main file is resolved.
- **Recommended direction:** Assemble the document first, then run one template pass over it (the first report's design tension 1).

### Missing functionality

#### C86 (Medium, CONFIRMED): One unsupported or stray template token anywhere, including inside code, aborts the whole document with a parser error

- **Location:** `src/extensions/template-loops.ts:179`
- **Scenario:** Each of these alone throws `Legal Markdown processing failed: Parse error on line 1 ... Expecting 'ID', 'STRING' ...` with no hint about the cause: `` Text `{{name` here `` (an unclosed brace inside a code span), `{{tags[1]}}` (`tags.1` works), `{{#if (a || b) && b}}` (conditions starting with a parenthesis skip the infix rewrite), `{{nohelper x}}`, `{{> footer}}`, `{{}}`. The first report's C39 covers a missing date and C23 the legacy detector; these are further ways one token stops a contract from rendering, and `tests/integration/handlebars-edge-cases.integration.test.ts:88-101` pins "throws" as the contract. The single-plugin tests assert the opposite for the same inputs (C89).
- **Recommended direction:** Skip code spans and fences before templating, support `a[1]`, and turn parser errors into a message that names the expression and line.

### Affordance mismatches

#### C83 (Medium, CONFIRMED): A value shaped like `[text]` is treated as missing at root level but printed through helpers and loops

- **Location:** `src/plugins/remark/template-fields.ts:194-196`, `:368`; `src/extensions/ast-mixin-processor.ts:379-405`
- **Scenario:** `detectBracketValues` marks every string matching `^\[.*\]$` as a placeholder. Reproduced with `other: '[Other Party]'`, `red: '[REDACTED]'`, `n: '[1]'`: `A {{other}} B {{red}} C {{n}}` outputs the three placeholders unresolved, while `{{upper other}}` on the same line outputs `[OTHER PARTY]`, and a loop prints the value. `c: '[a] and [b]'` is also "missing". The only escape is writing `'\[Acme\]'` in YAML. The rule appears in no user documentation (one line in `docs/development/contributing.md:266`). Golden fixture 106 and `tests/unit/extensions/bracket-values.unit.test.ts:171-285` pin it; most of that test file drives `processMixins`, which production does not call.
- **Recommended direction:** Remove the heuristic, or document it and apply it on every path; never treat `[a] and [b]` as a placeholder.

### Test-suite confidence

#### C79 (High, CONFIRMED): 34 of 64 golden fixtures pin defective output as the expected result, and `COVERAGE.md` marks them all as covered

- **Location:** `tests/golden/runner.test.ts:250-262`; `tests/golden/README.md:68-75`; `tests/golden/COVERAGE.md:1-31`
- **Scenario:** Expected files are produced by `UPDATE_GOLDEN=1` from whatever the code outputs, and the documented procedure has no review step. The corpus therefore records defects as the baseline. Fixtures by what their `expected.md` contains:

  | Defect in the expected output | Fixtures | Prior or new ID |
  |---|---|---|
  | Blocks fused around a failed import (`# Deep Import ChainLevel 1Level 2...@import level-11.md`) | 51, 70, 71, 72 | C3 |
  | Imported frontmatter never usable (`Jurisdiction: {{jurisdiction}}`) | 50, 51, 52, 53, 54, 55, 56, 61, 99 | C10 |
  | All metadata lost from `effective_date: "@today"`; `date-format: US` ignored | 63 | C6, C38 |
  | BOM: YAML printed into the body, fields unresolved | 83 | C70 |
  | Levels 7-9 as `####### 1. ...` text | 87, 91 | C44 |
  | Header says `# 1.` / `# 2.`, reference says `Article 1.` / `Article 2.`; `Article 1..` | 91, 105 | C9 |
  | Clause with `{true}` deleted; nested clause leaves `\[...]{show_outer}`; dangling `lll.` | 67, 13, 42 | C4, C84 |
  | Tracking spans inside code spans | 101 | C46 |
  | Warning badge in a heading | 36, 99, 105 | C81 |
  | Run-on heading with literal `ll.` / `lll.` | 20, 21, 25, 30, 36, 40, 42, 80, 81, 82, 99 | C88 |
  | Literal `## l. Term` headings in the "combined NDA" | 97 | fixture error |
  | Bracket value rendered as missing; `data-field="."` | 106 | C83, C85 |
  | `|Definitions|`, `|Services|` left unresolved in "cross-references in body text" | 65, 66 | fixture error |

  That is 34 distinct fixtures. `COVERAGE.md` lists "UTF-8 BOM at start of document ✅", "Frontmatter import merge (single/nested/conflicts/types) ✅", "Circular imports and deep import chains ✅", "All nine header levels ✅". Fixture 51 ("nested merge") contains an authoring mistake as well: `imports/layer-one.md` imports `imports/layer-two.md`, which resolves to `imports/imports/layer-two.md` and does not exist, so the fixture tests the missing-file path by accident; with the path corrected the output is `Layer two body.` / `Layer one body.` and the fields are still unresolved.

  Consequence for a fixer: correcting C3, C6, C9, C10, C44, C46 or C70 turns golden fixtures red, and the documented remedy is to regenerate, which accepts any output. Stripping the BOM turns exactly fixture 83 red (verified by mutation). The suite resists fixes and cannot tell a fix from a regression.
- **Reachability:** Developer and CI workflow.
- **Recommended direction:** Write `expected.md` by hand for the fixtures above (or mark them `skip` with the finding ID until fixed); add a review step to the README; add a CI check that no `expected.md` contains `{{`, `@import `, `cross-ref not extracted` or a mid-line ` ll. `.
- **Acceptance check:** `grep -rlE '\{\{[A-Za-z_.-]+\}\}|@import |cross-ref not extracted| l{2,3}\. ' tests/golden/fixtures/*/expected.md` prints nothing (today it prints 25 files), and the golden project is green.

#### C80 (High, CONFIRMED): Deleting the frontmatter-merge step leaves all 138 merge, import and golden tests green; 5 of them fail if merging is made to work

- **Location:** `tests/integration/frontmatter-merge.integration.test.ts:214-235`; `tests/integration/frontmatter-import-merge.integration.test.ts:94-100`; `tests/integration/frontmatter-type-mismatch.integration.test.ts`
- **Scenario:** Mutation: replace the condition at `src/plugins/remark/imports.ts:289` with `if (false && ...)`, so imported metadata is never merged. Result: `tests/golden/runner.test.ts` (66), `frontmatter-import-merge` (23), `frontmatter-merge` (9), `frontmatter-type-mismatch` (6), `imports.unit` (14), `imports-internals` (20) all pass, 138 of 138. In the other direction, a mutation that delivers imported metadata to `result.metadata` turns 5 tests in `frontmatter-merge.integration` red, because they `toEqual` main-only metadata.
  How the tests manage this:
  - `frontmatter-import-merge.integration.test.ts:94-100` asserts `toContain('**Author (should be from import):** {{author}}')`; `:128-131` says "Variables should be substituted in content" and asserts the unresolved placeholder. The same at `:179-190`, `:385-386`, `:420-421`, `:524-526`, `:562-564`.
  - `frontmatter-merge.integration.test.ts:226-228` "Verify frontmatter merging" is `toMatchObject({_cross_references: []})`; `:439` asserts the console spy was not called for a type conflict with `validateImportTypes` and `logImportOperations` on, pinning the options as inert; `:588-645` "Reserved Fields Security" passes because nothing merges, and requires the legitimate imported fields to be absent too.
  - All six tests in `frontmatter-type-mismatch.integration.test.ts` pass an `importResolver` option that does not exist in `src`, so the import is never found and each test asserts the main file's own metadata.
  - Every "main wins on conflict" assertion is vacuous, as are golden fixtures 52, 54, 55, 56 and 61: the imported value never arrives to lose.
  The merge utilities themselves (`frontmatter-merger.unit.test.ts`) are tested in isolation; what has no test is any observable effect of the feature. This goes well beyond the single assertion the first report cited under C62, and it means a repair of C10 has no test to confirm it and several to fight.
- **Reachability:** Developer and CI workflow.
- **Recommended direction:** Replace these files with a handful of end-to-end tests that assert a merged value appears in output and in `result.metadata`, that the main file wins a conflict where both values are visible, and that each of the three options changes something; delete the `importResolver` file.
- **Acceptance check:** With the `imports.ts:289` mutation applied, `npx vitest run tests/integration/frontmatter-merge.integration.test.ts tests/integration/frontmatter-import-merge.integration.test.ts tests/golden` fails.

#### C88 (Medium, CONFIRMED): The 11 header golden fixtures are single run-on lines, so they number one heading each

- **Location:** `tests/golden/fixtures/20-headers-basic/input.md:7-8` and fixtures 21, 25, 30, 36, 40, 42, 80, 81, 82, 99
- **Scenario:** The inputs read `l. Main Article ll. Section One lll. Clause A lll. Clause B ll. Section Two lll.` on one wrapped line, the shape Prettier's `proseWrap: always` gives a list of header lines. The parser sees one header whose title contains the rest, and the expected output is `# Article 1. Main Article ll. Section One lll. Clause A ...`. The four fixtures the coverage table lists for "Header numbering (basic/no-indent/no-reset/leader types)" therefore test none of those. Verified by mutation: forcing `noReset` to false in `headers.ts`, or removing the `noIndent` branch, leaves 66 of 66 golden tests green. With the same content on separate lines the pipeline does produce `Article 1.`, `Section 1.`, `(1)`, `(2)`, `Section 2.`, and `noReset` gives `Section 3.`, so the feature works and the fixtures simply do not exercise it. "Leader types" (30) contains no `%c`, `%r` or `%R`. Fixture 38 ("parent refs deep") has one header per level, so every counter is 1 and swapping `%s` with `%t` in the code leaves it green; fixture 37 shows the documented `%s` semantics produce `Section 2.1` before `Section 1.2`, which reads as a mistake in the fixture's format string.
- **Recommended direction:** Rewrite these inputs with one header per line and at least two items per level; keep one deliberate "headers on one line" fixture if that behaviour is intended.

#### C89 (Medium, CONFIRMED): Plugin unit tests run a hand-built pipeline that production does not, and pin behaviours the real pipeline contradicts

- **Location:** `tests/unit/plugins/remark/template-fields.test.ts:229-607`; `tests/unit/plugins/remark/dates.unit.test.ts:124-146`; `tests/unit/plugins/remark/cross-references-basic.unit.test.ts:25-291`; `tests/unit/plugins/remark/css-classes.unit.test.ts`
- **Scenario:** The single-plugin tests build `remarkParse -> plugin -> remarkStringify`. In production, main-file fields are resolved by Handlebars before remark runs, so these plugin paths are reached only by imported text. Behaviours the tests pin and the real pipeline contradicts for main-file input (each reproduced):

  | Plugin test expects | Real pipeline, main file |
  |---|---|
  | `{{parties[0].name}}` gives `Alice` (`template-fields.test.ts:229`) | parse error, document aborted |
  | `{{upper(text)}}` and nested calls work (`:505-553`; all 20 tests of `nested-helpers`) | "Legacy template syntax detected", aborted |
  | ternary `{{a ? "x" : "y"}}` works (`:561-607`) | aborted |
  | unknown helper preserved (`:472-483`) | `Missing helper`, aborted |
  | unknown date format falls back to ISO (`dates.unit.test.ts:124-128`) | `{{@today[bogus]}}` prints `bogus` |
  | `date-format` metadata is the default (`dates.unit.test.ts:133-146`) | ignored |
  | nine underscores serialise escaped (`signature-lines.unit.test.ts:55`) | unescaped |
  | header classes reach HTML (`css-classes.unit.test.ts`, via remark-rehype) | no class; production uses `marked` |
  | level 7+ "capped at h6" (`headers-undefined-fallback.test.ts:138-140`, with `noIndent: true`) | default path prints `#######` text |

  Further: `cross-references-basic.unit.test.ts` defines its own `updateSectionCounters`, `generateSectionNumber` and `replaceCrossReferences` inside the test file and stays green with the real plugin reduced to a no-op. Every test of the wired cross-reference plugin uses ATX headings and the `level1:` key spelling that the header plugin never reads, so the two numbering implementations are never compared; three mutations of the reference numbering (key spelling, counting unkeyed headings, capping levels) leave all 356 tests in the slice green. `imports-internals`, `template-fields-internals`, `mixins-internals` and `dates-internals` mock `fs`, the YAML parser, the merger or the helpers wholesale.
- **Recommended direction:** Move behavioural assertions to `processLegalMarkdown`; keep plugin-level tests only for logic production can reach; delete tests of code defined in the test file.

#### C90 (Medium, CONFIRMED): Pipeline tests assert the opposite of their titles or compare the pipeline with itself

- **Location:** `tests/integration/legal-markdown.integration.test.ts:188-202`; `tests/unit/extensions/remark/edge-cases.unit.test.ts:213-239`; `tests/integration/playground-cli-parity.test.ts:70-230`; `tests/unit/core/yaml-parser.unit.test.ts:528-560`
- **Scenario:** Selected cases, each checked against the real output:
  - `legal-markdown.integration.test.ts:201` "Verify complex conditions" has `conditions.premium: true` and asserts `not.toContain('Premium support is included')`: a true clause must be absent (pins C4).
  - `edge-cases.unit.test.ts:213-239` "should not break HTML attributes when highlighting" asserts only `toContain('<a href=')`; the real output is `<a href="<span class="legal-field imported-value" data-field="u">https://example.com</span>">`.
  - `tests/unit/core/file-formats.unit.test.ts:97` "should preserve Markdown links and images" asserts the header text without its link.
  - `tests/unit/plugins/remark/template-fields.test.ts:1361-1371` "should not process fields inside code blocks" asserts the substituted value.
  - `yaml-parser.unit.test.ts:528-560` and three more blocks (`:739-780`, `:811-883`, `:885-934`) use `if (parsed) {...} else { expect(typeof result.metadata).toBe('object') }`; quoted `@today` destroys the metadata, so only the else branch ever runs.
  - `tests/integration/handlebars-edge-cases.integration.test.ts:112-121` accepts `/179[0-9]-12-31|1800-01-01/` with the comment "timezone differences": the one-day shift of C7 is written into the expectation. Fourteen tests in that file assert only `toBeDefined()` on outputs that contain `undefined`, `NaN` or `null`.
  - `tests/unit/extensions/helpers/number-helpers-audit.test.ts:17-19` "parses European formatted strings correctly" asserts `round('1 234,56', 2)` is `123456`.
  - `playground-cli-parity.test.ts`: every test calls `processLegalMarkdown` twice with the same options and compares the two results; no CLI or playground code runs. `legacy-remark-parity` has no legacy side.
  - `tests/integration/pipeline-3-phase.integration.test.ts:105,151,182` assert `ast` is defined "Critical: AST is cached"; `result.ast` is the output string. `no-reprocessing.integration.test.ts:226` compares a property with itself.
  - `tests/integration/handlebars-headers.integration.test.ts:214-227` "should handle undefined variables in headers" asserts `toBeDefined()`.
  - `tests/integration/core-functionality.test.ts:60-81` "should process cross-references" asserts `toContain('Section A')` while the output keeps `{#section-a}` and `{{section-a}}` verbatim.
  - Tautologies beyond those in the first report's C67: `tests/unit/plugins/remark/headers.unit.test.ts:521` and `:633-656` (assertion inside a branch that never runs), `tests/unit/cli/noindent-integration.unit.test.ts:218-268`.
- **Recommended direction:** For each test, make the assertion state the title; delete the self-comparison files or point one side at the real CLI.

#### C91 (Medium, CONFIRMED): The golden harness cannot see date values, line endings, trailing whitespace or the HTML document structure

- **Location:** `tests/golden/runner.test.ts:64-97`; `tests/golden/html.test.ts:34-37`
- **Scenario:**
  - `normalizeForYaml` maps any object through `Object.entries`; a `Date` has no entries, so it becomes `{}` on both sides. `expected-metadata.yaml` for fixtures 52 and 60 literally says `date: {}` and `effective_date: {}`, and any date equals any other. Verified: `Object.entries(metadata.d)` is `[]` for a parsed YAML date.
  - `normalizeWhitespace` converts CRLF to LF and strips trailing whitespace on both sides, so a carriage return leaking into output (C68) could not fail a fixture even if a CRLF fixture existed.
  - `extractBody` passes the HTML through `cheerio.load` and takes `body`, which flattens the nested `<body><html><head></head><body>` the generator emits (C47; `generateHtml('# T\n\nPara.')` still produces it). The snapshots start at the content.
  - Running every non-error fixture input with CRLF line endings changes the output of 14 of 63; with a BOM prefix, 54 of 63 change and 4 abort. None of this is visible to the suite (see C68 and C70 in section 5).
- **Recommended direction:** Serialise dates explicitly in the metadata comparison; compare bytes for at least one CRLF fixture; snapshot the full HTML document for one case; add a parametrised run of the corpus with CRLF input.

#### C92 (Medium, CONFIRMED): 60 `expected.html` files are read by no test and already contradict the `expected.md` beside them

- **Location:** `tests/golden/fixtures/*/expected.html` (60 files); example `tests/golden/fixtures/54-frontmatter-arrays-atomic/expected.html:7`
- **Scenario:** A search of the whole tree finds no reference to `expected.html` outside the fixture directories; the runner never opens them and the README's layout does not mention them. They are stale: fixture 54's HTML shows `Tags: {{tags.0}} / {{tags.1}}` where `expected.md` shows `Tags: main / agreement`; fixture 60 likewise; fixtures 63, 66, 67 and 104 show `2026-03-03` where the Markdown shows `2026-03-04`. A reader takes them for an HTML baseline; they assert nothing, and they would be the natural seam for the HTML-path defects (C71, C76, C77, C81) that no test covers.
- **Recommended direction:** Either wire them into the runner (process, `generateHtml`, compare) and regenerate under review, or delete them.

#### C93 (Medium, CONFIRMED): Ordinary Markdown, the `\{{ }}` escape, clause expressions, CRLF input and most header formats have no golden fixture, and several have no test at all

- **Location:** `tests/golden/COVERAGE.md:1-31`
- **Scenario:** Greps over all golden inputs and import files find no fenced code, blockquote, link, image, `_` emphasis, ordered list, raw HTML, footnote, hard break, backslash escape, `\{{`, clause condition other than a flat key, `%c`/`%r`/`%R`/`%l1`/`%02n` format, `@include`, `#with`/`lookup`/`@index`/`../`, conditional or loop inside an import, or carriage return. In the wider scoped tests:
  - **No test anywhere:** the `\{{...}}` escape (no hit for `LMESC`, `escapedTemplates` or `\{{` under `tests/`); processing output twice (idempotence); concurrent `processLegalMarkdown` calls with tracking; import path confinement; `__proto__` keys in merge or flatten; the 10,000-expression limit; `throwOnYamlError` outside golden 84; a body starting with `---`; a BOM other than the pinned fixture; the three-flag early return (replacing its condition with `false` leaves 307 tests green).
  - **No assertion that the construct is preserved through the pipeline:** setext headings, ordered and task lists, blockquotes, hard breaks, reference links, autolinks, footnotes, strikethrough, backslash escapes, indented code, entities, tabs. Probes show most survive; the semantic changes found are the ones already in C71 and C74, plus ordered-list delimiters `1)` becoming `1.` and bare `www.x` becoming an explicit link.
  - **CRLF:** `tests/integration/cross-platform.integration.test.ts:42-46` asserts only `Hello John`; `:55-70` "should normalize line endings in output" has no carriage return in its input.
  The first report found C68, C70, C71, C74 and C46 by hand for exactly this reason: nothing in the suite looks there.
- **Recommended direction:** Add one "Markdown constructs round-trip" fixture, one escape fixture, one CRLF fixture and one clause-expression fixture, each with hand-written expected output; add an idempotence check over the corpus.

#### C94 (Medium, CONFIRMED): The suite depends on the machine timezone

- **Location:** `tests/unit/extensions/helpers/date-helpers.test.ts:13`; `tests/integration/handlebars-syntax.integration.test.ts`; `tests/golden/runner.test.ts:35`
- **Scenario:** `TZ=America/Los_Angeles npx vitest run` on six scoped files (`date-helpers.test`, `handlebars-engine.test`, `handlebars-syntax`, `handlebars-edge-cases`, `handlebars-clauses`, `handlebars-missing-helpers`) gives 38 failed of 298; all pass in Central European Time. The cause is C7 (UTC-midnight dates read with local getters) meeting fixtures that build `new Date('2024-01-15')`. The first report said the suite "cannot see" C7 because CI runs in UTC; more exactly, the suite sees it as a red run for every contributor in the Americas, and no test names the cause. In the other direction, `TZ=Pacific/Auckland npx vitest run tests/golden` fails 4 fixtures (63, 66, 67, 104) because the fixed clock of 12:00 UTC is already the next day at UTC+13. No config, setup file or workflow sets `TZ`.
- **Recommended direction:** Set `TZ` explicitly in the vitest config and add a second CI job in a western zone; fix C7 rather than widening regexes.

### Documentation

#### C95 (Low, CONFIRMED): Golden README and coverage table have drifted from the runner and the corpus

- **Location:** `tests/golden/README.md:3-4`, `:37-58`; `tests/golden/COVERAGE.md`
- **Scenario:** The README says fixtures baseline `processLegalMarkdownAsync` and that the runner "always uses" it; the runner imports `processLegalMarkdown`. The documented `async` key is read by nothing; `metadata` and `skip` are implemented but used by no fixture. The layout omits `expected.html`. `COVERAGE.md` omits 14 fixtures (37, 38, 98, 99-locale-spanish, 100-107 and the two 104/105 pairs). Three numeric prefixes are used twice (99, 104, 105), against the naming convention.
- **Recommended direction:** Regenerate the table from the fixture directories and correct the README.

## 5. Prior findings: what the tests and fixtures add

Evidence observed in this pass for findings C1-C74 of the first report. "Pinned" means a test or fixture asserts the defective output and goes red when the defect is fixed; "undetected" means no scoped test notices either the defect or a fix. All statements were reproduced or measured by mutation unless marked.

| Prior ID | Observed in this pass | Resulting label |
|---|---|---|
| C3 | Pinned by golden 51, 70, 71, 72 and by `frontmatter-merge.integration.test.ts:543-545` ("Should contain error comments" asserts the raw directive). Three unit tests pass on the fused string. Scope is wider than stated: see C75. | CONFIRMED, strengthened |
| C4 | Pinned by `legal-markdown.integration.test.ts:201` and golden 67 (`{true}`). Simulated fix: 0 scoped tests go red. The roughly 110 tests that claim expressions work exercise the unwired `clauses.ts`. Also: `[obj]{o}` and `[arr]{arr}` with `{}` / `[]` include the clause while `{{#if arr}}` is false. | CONFIRMED, strengthened |
| C5 | Undetected for the delimiter (no test has `---` in a value or at the start of the body). New trigger: a YAML comment, `name: Bob # see --- note`, ends the frontmatter and prints `## note`. Silent discard of invalid YAML is pinned by five tests in `yaml-parser.unit.test.ts` and `frontmatter-comments.test.ts:85-93`. | CONFIRMED, strengthened |
| C6 | Pinned by golden 63 (metadata file is empty). `yaml-parser.unit.test.ts:528-560` hides it behind an else branch. Wider than stated: `@today` inside any string value (`note: "see @today for"`) or list drops all metadata. `frontmatter-merge.integration.test.ts:152` triggers it in its own fixture and asserts nothing affected. | CONFIRMED, strengthened |
| C7 | Correction: the suite is not blind to it, it is red west of UTC (38 tests, C94). One test tolerates the shift by regex. | CONFIRMED, corrected |
| C8 | Pinned by `migration-equivalence.integration.test.ts:17-19` only. All ten named formats print their name. | CONFIRMED |
| C9 | Pinned by golden 91 and 105 and by 12 unit tests of the `Article`/`Section` defaults. The key-spelling, unkeyed-heading and level 7-9 parts are undetected. Further disagreements: `%n.%s` formats (header `1.2`, reference `2.1`), `noReset` (header `Section 2.`, reference `Section 1.`), and an empty format (reference `Level 1.`). The unwired `cross-references-ast.ts` is the implementation that agrees with headers. | CONFIRMED, strengthened |
| C10 | See C80. Removing the merge: 138 tests green. | CONFIRMED, strengthened |
| C11 | Undetected: no test or fixture puts a block or clause in an imported file. See C87 for the reverse asymmetry. | CONFIRMED |
| C13 | Undetected: no concurrent test. Reproduced again with `Promise.all` (both reports list both documents' fields). About 25 assertions read the global tracker after a call (by reading). | CONFIRMED |
| C14, C15 | Undetected: no `__proto__` test in merger, flattener or filter suites; `fs` is mocked where path logic would run. Both reproduced again. | CONFIRMED |
| C23 | The legacy detector also rejects `{{price * quantity}}` inside a fence. | CONFIRMED |
| C27 | The three-flag early return and `yamlOnly` return text with the internal escape applied: `Hi {{legal_name}}` comes back as `Hi {{legal\_name}}`. Undetected. | CONFIRMED, strengthened |
| C36 | Undetected: only the infix rewrite is tested, never the helpers with three operands. | CONFIRMED |
| C37 | `number-helpers-audit.test.ts:17-19` pins `'1 234,56'` as 123456. Golden 93 pins a doubled space in `numberToWords`; golden 103 and probes show unrounded floats (`0.1 + 0.2` prints `0.30000000000000004`). | CONFIRMED, strengthened |
| C38 | `date-format` being ignored is pinned by golden 63 and `async-date-token.integration.test.ts:13-23`. String amounts and locale corruption are undetected. | CONFIRMED |
| C39 | `NaN` output and "missing date throws" are pinned (`handlebars-engine.test.ts:440-460`, `handlebars-edge-cases.integration.test.ts:88-101`). | CONFIRMED |
| C40 | Undetected. Boundary reproduced: 10,000 pass, 10,001 fail. | CONFIRMED |
| C42 | One unit test pins the skip; the counter advancing is undetected. More false positives: `2024. Annual report`, `3.5 percent cap`, `(a) list`, `I. Roman`. See C82 for the tracking interaction. | CONFIRMED, strengthened |
| C43 | Undetected in body lines; in header lines the loss is pinned by `file-formats.unit.test.ts:97` and three header tests. Dropped, not just reformatted: strikethrough text, images, footnote references, nested emphasis; inline code is escaped; inline HTML is escaped. | CONFIRMED, strengthened |
| C44 | Pinned by golden 87 and 91. Every unit test of levels 7-9 sets `noIndent: true`, the one path where they render as `######`. | CONFIRMED |
| C45 | Whole-file fallback pinned by `imports-internals.unit.test.ts:192-195`. `@include` processes each text node twice and a self-including file yields ten copies. | CONFIRMED |
| C46 | Substitution in code is pinned by golden 101 and by test titles; the `\{{ }}` escape has no test at all. `\{{{n}}}` leaks the internal helper name `__lmVar`. | CONFIRMED, strengthened |
| C47 | The HTML snapshots cannot see the nested document (C91). | CONFIRMED |
| C62 | Wider than stated. Unwired-module tests also include `cross-references-basic` (tests its own functions) and most of `ast-mixin-processor*` (865 lines). The pinned-broken list is in C79, C80 and C90. | CONFIRMED, strengthened |
| C68 | Correction of scope: not only adjacent header lines. Any header followed by a body line in the same paragraph fails under CRLF: `l. Title\r\nBody text.` is left as literal text. The "real NDA" golden input with CRLF loses every heading; 14 of 63 golden inputs change. Undetected by every test. | CONFIRMED, corrected (wider) |
| C69 | Undetected. Additional forms: a loop value `l. Header` becomes a numbered heading; `{{{upper v}}}` emits raw HTML while root `{{{v}}}` is escaped. | CONFIRMED |
| C70 | Pinned by golden 83 as a covered feature. With a BOM, 54 of 63 golden inputs change and 4 abort with `Invalid date: undefined`, so the defect can also stop processing. | CONFIRMED, strengthened |
| C71 | Undetected: no test contains a user-written `\_`. A naive fix (stop stripping) turns 10 golden fixtures and one integration test red on `snake_case` output, so the fix needs care. Also affects data: a value `_Draft_` becomes emphasis in HTML. | CONFIRMED |
| C72 | Link destinations are pinned unresolved (`escaped-underscores.unit.test.ts:163-187`). Tracking spans also land inside raw HTML attributes (`href="<span ...>"`), under a test titled "should not break HTML attributes". | CONFIRMED, strengthened |
| C73 | Pinned by five unit tests (metadata fallback and currency rule). Also prints `[object Object]` for object keys and the word `null` for null keys. With tracking it deletes text: C76. | CONFIRMED, strengthened |
| C74 | Undetected. Sharper form of the signature defect: C77. | CONFIRMED |

## 6. Design tensions

1. **Goldens are recordings, not specifications.** The corpus is generated from the code and accepted without review, so it encodes whatever the code did on the day. It protects against change, not against being wrong, and it now protects the defects. Alternative: hand-authored expected output for a small set of specification fixtures, kept apart from a larger set of characterisation snapshots that are allowed to change with a reviewed diff.
2. **Three test populations with different truths.** Whole-pipeline tests, single-plugin tests on a pipeline production never builds, and tests of modules production never loads each assert different behaviour for the same input (C89). A reader cannot tell which is the product. Alternative: one seam, `processLegalMarkdown`, for behaviour; plugin tests only for pure functions.
3. **The Markdown output and the delivered formats are different documents.** Tracking is forced on for HTML/PDF/DOCX, and the HTML generator re-parses serialized Markdown with another parser. Numbering (C82), pipe text (C76), signature lines (C77) and underscores (C71) all differ between what a test asserts on (Markdown) and what a user sends (HTML/PDF). Alternative: generate output formats from the AST, and test the format people deliver.
4. **Substitution by regex over raw text.** Clause brackets, pipe references and `@import` are each found by a regex that knows nothing about Markdown, so each one has a class of false positives in ordinary prose (C75, C76, C81, C84). Alternative: recognise directives on AST nodes of the right type, and only when they are the whole node or use an unambiguous delimiter.
5. **Value rendering has no single owner.** Root fields, loop variables, helper arguments, pipe references and imports each stringify values on their own (C78, C83, C85). Alternative: one `renderValue(value, context)` used by all five.

## 7. Expectation gaps

- Expected a green golden suite to mean the documented feature works; found 34 fixtures whose expected output shows it not working.
- Expected "Frontmatter import merge ✅" to mean a merged value is asserted somewhere; found none, and 138 green tests without the merge.
- Expected a sentence that mentions `@import` to be left alone; found the whole document on one line.
- Expected `wire | cheque | cash` to survive in the PDF; found "cheque" deleted.
- Expected `By: ____ Title: ____` to print two signature lines; found none in HTML.
- Expected a date in a loop to print like the same date outside it; found `Sat Mar 01 2025 01:00:00 GMT+0100 (...)`.
- Expected a tool warning on stderr; found `⚠️*(cross-ref not extracted)*` in the heading of the contract.
- Expected a value `[REDACTED]` to print; found the placeholder `{{red}}`.
- Expected `expected.html` to be a tested baseline; found 60 unread, stale files.
- Expected a test titled "should not break HTML attributes" to check attributes; found it passes on `href="<span ...>"`.
- Expected `npm test` to behave the same in Madrid and San Francisco; found 38 failures in one of them.

## 8. What held up

- **Runner mechanics:** fixture discovery, the missing-`expected.md` error, the explicit update flag and the fixed clock work as described; the option allow-list test catches unknown keys.
- **Helper fixtures 92-102 and the two locale fixtures:** expected values are correct for the inputs given (apart from the doubled space in 93 and float noise in 103).
- **Header numbering on well-formed input:** separate-line headers with custom formats, `noReset` and `noIndent` produce the documented output; fixtures 37, 38, 67, 86, 90 are sound for levels 1-6.
- **Mutation resistance where tests point at live code:** disabling the wired cross-reference defaults, the "looks numbered" skip, section extraction and code-fence substitution each turned at least one test red.
- **Imports that are a whole paragraph and succeed:** quoted paths, paths with spaces, nested relative paths and subdirectories (fixtures 104, 105) work; imports inside code fences are correctly left alone.
- **Markdown constructs through the pipeline:** tables with alignment and escaped pipes, nested and task lists, blockquotes, reference links, footnotes, raw HTML blocks without fields, HTML comments and non-ASCII text were preserved in probes.
- **`@today` arithmetic in the body** (`+30d`, `+2y-90d`, `+1y+6m[US]`) is correct and uses the local calendar date.

## 9. Open questions

1. Is the in-document badge `⚠️*(cross-ref not extracted)*` intended as a feature? If so, should it ever reach HTML/PDF?
2. Is the `[bracketed value] means missing` rule a supported feature? It is tested and undocumented.
3. Should headers written on one line (`l. A ll. B lll. C`) be split? The docs show examples in that form, and eleven fixtures pin the unsplit result.
4. Which of the 34 fixtures in C79 record behaviour you consider correct? Those should stay; the rest need hand-written expectations.
5. Were the `expected.html` files meant to be compared by a runner that was never written, or are they leftovers?
6. Is text beside an `@import` on the same line meant to be supported (inline import), or should the directive require its own paragraph?
7. Should empty-string and null fields print nothing, a visible marker, or the placeholder? Tests pin all three in different contexts.
8. Which timezone should the test suite and CI run in, and should "today" be the local or the UTC date?
