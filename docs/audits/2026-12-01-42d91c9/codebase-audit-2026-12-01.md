# Codebase audit: legal-markdown-js, 2026-12-01

Snapshot `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52` (short `42d91c9`, v4.3.0), clean tree. Whole-repo adversarial audit. **Tests, fixtures and sample documents were not read wholesale** by maintainer instruction; see section 3.

74 findings: 1 Critical, 27 High, 40 Medium, 6 Low. Evidence: 72 CONFIRMED, 2 PLAUSIBLE, 0 BLOCKED, 0 NOT REPRODUCED. No prior codebase reports existed in `docs/audits/` (the sibling docs, process, security and ux reports in this run directory were written concurrently and were not read), so nothing is marked UNRESOLVED or fixed. IDs C1-C67 are in severity order; C68-C74 were added by the focused pass on AST parsing and the substitution pipeline and continue the sequence.

The pattern behind most of the High findings is the same: the tool fails open. A wrong condition, a missing import, an invalid frontmatter block or an unreadable stylesheet each produce a plausible-looking document and exit 0. For a generator of legal documents that is the dangerous direction.

## 1. Summary table

| ID | Severity | Area | Issue | Location | Evidence |
|---|---|---|---|---|---|
| C1 | Critical | Boundary and safety | Document frontmatter alone can write a metadata dump to any path, overwriting existing files | `src/core/exporters/metadata-exporter.ts:90-148` | CONFIRMED |
| C2 | High | Alternative / unintended paths | `--html --stdout` overwrites and then deletes a pre-existing `<name>.html` in the output directory | `src/cli/service.ts:432-443` | CONFIRMED |
| C3 | High | Correctness | A missing, circular or over-deep `@import` collapses surrounding blocks into one line and exits 0 with no message | `src/plugins/remark/imports.ts:436-465` | CONFIRMED |
| C4 | High | Correctness | `[text]{condition}` deletes the clause for every condition that is not a flat top-level key, even when true | `src/core/pipeline/string-transformations.ts:351-400` | CONFIRMED |
| C5 | High | Correctness | Frontmatter detection uses the first `---` anywhere, invalid YAML is discarded silently, and the HTML path strips "frontmatter" a second time | `src/core/parsers/yaml-parser.ts:150-227` | CONFIRMED |
| C6 | High | Correctness | `@today` is replaced textually in raw YAML, so the quoted forms the docs use destroy all metadata | `src/core/parsers/yaml-parser.ts:381-404` | CONFIRMED |
| C7 | High | Correctness | Unquoted YAML dates render one day early in every timezone west of UTC | `src/extensions/helpers/advanced-date-helpers.ts:30-39` | CONFIRMED |
| C8 | High | Correctness | `formatDate` named formats (`legal`, `US`, `EU`, `ISO`, `long`, `short`) print the format name instead of a date | `src/extensions/handlebars-engine.ts:440-449` | CONFIRMED |
| C9 | High | Incoherences | Cross-reference text is numbered by a second implementation that disagrees with the printed header; keyed level 7-9 headers crash | `src/plugins/remark/cross-references.ts:85-334` | CONFIRMED |
| C10 | High | Correctness | Frontmatter merging from imported files is inert end to end | `src/extensions/remark/legal-markdown-processor.ts:819-826` | CONFIRMED |
| C11 | High | Incoherences | Conditionals, loops and optional clauses inside imported files are never evaluated; excluded clauses are emitted verbatim | `src/plugins/remark/imports.ts:432-535` | CONFIRMED |
| C12 | High | Alternative / unintended paths | Concurrent PDF generation shares the temp file `cwd/.temp/temp-<Date.now()>.html`, so two calls can render the same content | `src/extensions/generators/pdf-generator.ts:764-767` | CONFIRMED |
| C13 | High | Alternative / unintended paths | Concurrent `processLegalMarkdown` calls contaminate each other's field report through the process-wide `fieldTracker` singleton | `src/extensions/tracking/field-tracker.ts:329` | CONFIRMED |
| C14 | High | Boundary and safety | Prototype pollution from an imported file's frontmatter via `unflattenObject` | `src/core/utils/object-flattener.ts:277-298` | CONFIRMED |
| C15 | High | Boundary and safety | `@import` reads any absolute or `..` path while the security docs mark path traversal as "Implemented" | `src/plugins/remark/imports.ts:445-460` | CONFIRMED |
| C16 | High | Boundary and safety | Every frontmatter scalar is written unescaped into `<meta>` tags and `<title>`: silent disclosure and HTML injection | `src/extensions/generators/html-generator.ts:357-370` | CONFIRMED |
| C17 | High | Affordance mismatches | An installed package never embeds its default CSS or highlight CSS; `--highlight` output is visually identical to the normal one | `src/extensions/generators/html-generator.ts:349-353` | CONFIRMED |
| C18 | High | Correctness | CLI PDFs carry Chrome's default header/footer: print timestamp and title, or a `file://` temp path on every page | `src/core/pipeline/format-generator.ts:569-581` | CONFIRMED |
| C19 | High | Incoherences | Every typed error is rewrapped as a plain `Error`, so the documented error classes never reach callers | `src/extensions/remark/legal-markdown-processor.ts:913-928` | CONFIRMED |
| C20 | High | Developer experience | The built ESM entry and its type declarations re-export an empty module, dropping 7 runtime exports and breaking consumer typechecks | `scripts/fix-esm-imports.js:37-76` | CONFIRMED |
| C21 | High | Developer experience | The `require` export is a single CJS shim over ESM files, and `engines >=18` is below what the dependencies and that shim need | `scripts/fix-build-extensions.js:76-98` | CONFIRMED |
| C22 | High | Boundary and safety | `postinstall` runs `apt-get install` as root on Linux and force-downloads Chrome on macOS, with all failures swallowed | `scripts/postinstall.cjs:89-241` | CONFIRMED |
| C23 | High | Documentation | The shipped `llms.txt` and most feature docs teach helper syntax that aborts the whole document | `src/extensions/template-loops.ts:593-600` | CONFIRMED |
| C24 | High | Test-suite confidence | All CLI-level tests execute `dist/`, never `src/`: the suite is red on a clean checkout and green against stale builds | `tests/utils/cli-paths.ts:25-30` | CONFIRMED |
| C25 | High | Test-suite confidence | With `bun` on PATH, running the tests rebuilds the binary, rewrites tracked sources and runs `git checkout` on one of them | `tests/e2e/cli-target-command.ts:19-52` | CONFIRMED |
| C26 | High | Test-suite confidence | A unit test triggers a real `npx puppeteer browsers install chrome` into the user's home directory | `tests/unit/extensions/generators/pdf-generator.test.ts:428-442` | CONFIRMED |
| C27 | Medium | Incoherences | Several CLI processing flags are ignored or mean something else | `src/cli/service.ts:212-233` | CONFIRMED |
| C28 | Medium | Affordance mismatches | The directory of a relative output path is dropped for HTML/PDF/DOCX but honoured for Markdown; the output extension is ignored | `src/cli/service.ts:162-168` | CONFIRMED |
| C29 | Medium | Affordance mismatches | `legal-md ui` and `legal-md playground` are advertised in `--help` and the README but are not dispatched by the npm bin | `src/cli/index.ts:758-764` | CONFIRMED |
| C30 | Medium | Correctness | `legal-md --version` reports the version of whatever `package.json` is in the cwd, or `0.1.0` | `src/cli/utils/version.ts:31-47` | CONFIRMED |
| C31 | Medium | Incoherences | `config set` reports success for values that are shadowed, mistyped or unknown, and five schema keys have no consumer | `src/cli/index.ts:419-441` | CONFIRMED |
| C32 | Medium | Incoherences | `--throwOnYamlError` is ignored for HTML/PDF/DOCX | `src/core/pipeline/context-builder.ts:68` | CONFIRMED |
| C33 | Medium | Affordance mismatches | `force_commands` accepts and reports options that nothing consumes, and substituted values are split on spaces | `src/core/parsers/force-commands-parser.ts:236-289` | CONFIRMED |
| C34 | Medium | Missing functionality | Metadata export failures are invisible, and exports leak internal keys | `src/extensions/remark/legal-markdown-processor.ts:867-891` | CONFIRMED |
| C35 | Medium | Affordance mismatches | `--archive-source` with no directory removes the source file and archives into its own directory | `src/utils/archive-manager.ts:211-263` | CONFIRMED |
| C36 | Medium | Correctness | `and` / `or` helpers are binary and silently ignore the third and later operands | `src/extensions/handlebars-engine.ts:400-407` | CONFIRMED |
| C37 | Medium | Correctness | Currency and number helpers produce wrong amounts on ordinary inputs | `src/extensions/helpers/number-helpers.ts:34-402` | CONFIRMED |
| C38 | Medium | Correctness | Date arithmetic concatenates string amounts, and `formatDate` corrupts non-English month names | `src/extensions/helpers/advanced-date-helpers.ts:77-274` | CONFIRMED |
| C39 | Medium | Missing functionality | A missing operand prints `NaN` as a "filled" field, while a missing date or mistyped argument aborts the whole document | `src/extensions/helpers/math-helpers.ts:37-173` | CONFIRMED |
| C40 | Medium | Correctness | A document with more than 10,000 `{{...}}` expressions is rejected as a runaway loop | `src/extensions/template-loops.ts:525-535` | CONFIRMED |
| C41 | Medium | Alternative / unintended paths | `processBatch` silently skips and overwrites files, and its documented options and result shape do not exist | `src/extensions/batch-processor.ts:304-415` | CONFIRMED |
| C42 | Medium | Correctness | Headers whose text looks numbered are left unnumbered while the counter still advances | `src/plugins/remark/headers.ts:258-262` | CONFIRMED |
| C43 | Medium | Correctness | Text sharing a paragraph with a legal header is rebuilt from a lossy string; links are destroyed | `src/plugins/remark/legal-headers-parser.ts:360-473` | CONFIRMED |
| C44 | Medium | Documentation | Documented header features do not work: levels 7-9, `legal-header-level-N` classes, frontmatter `no-indent`/`no-reset`/`level-indent`, `l2.` syntax, alpha labels past 26 | `src/plugins/remark/headers.ts:267-310` | CONFIRMED |
| C45 | Medium | Affordance mismatches | `@import file.md#Section` silently imports the whole file when the section is not found; `@include` is an undocumented second include mechanism | `src/plugins/remark/imports.ts:636-688` | CONFIRMED |
| C46 | Medium | Affordance mismatches | There is no working way to show literal template syntax: fields are substituted inside code, and the `\{{...}}` escape leaks a placeholder | `src/extensions/remark/legal-markdown-processor.ts:804-813` | CONFIRMED |
| C47 | Medium | Boundary and safety | HTML output is a nested document, fenced code is emitted unescaped, and the "normal" file under `--highlight` still carries review markup | `src/extensions/generators/html-generator.ts:95-102` | CONFIRMED |
| C48 | Medium | Boundary and safety | DOCX image handling embeds any local file and fetches any URL; the built-in stylesheet makes DOCX generation call placehold.co | `src/extensions/generators/docx/html-to-docx.ts:340-374` | CONFIRMED |
| C49 | Medium | Missing functionality | PDF backend resolution never falls back, auto-installs Chrome at runtime, and the spawned backends have no timeout | `src/extensions/generators/pdf-connectors/resolver.ts:36-46` | PLAUSIBLE |
| C50 | Medium | Missing functionality | A `--css` file that cannot be read is ignored silently, and `logging.level` never takes effect | `src/extensions/generators/html-generator.ts:310-319` | CONFIRMED |
| C51 | Medium | Boundary and safety | A 556-byte frontmatter with 90 nested aliases hangs the CLI | `src/core/parsers/yaml-parser.ts:237-258` | CONFIRMED |
| C52 | Medium | Correctness | `--headers` emits invalid YAML and discards existing header configuration | `src/core/yaml/yaml-auto-population.ts:293-323` | CONFIRMED |
| C53 | Medium | Boundary and safety | The playground preview runs document-supplied script with full access to the playground origin | `src/web/src/components/PreviewPanel.tsx:83-96` | CONFIRMED |
| C54 | Medium | Correctness | The npm `legal-md-playground` bin needs `python3`; without it the command prints a URL and exits 0 with no server | `scripts/web-serve.cjs:122-164` | CONFIRMED |
| C55 | Medium | Affordance mismatches | The browser bundle fails on any `@import` with an internal error, and the shipped `standalone.html` cannot work | `vite.config.ts:83` | CONFIRMED |
| C56 | Medium | Correctness | Playground option toggles and Clear leave a stale preview marked "Ready" | `src/web/src/hooks/useLegalMarkdown.ts:49-54` | CONFIRMED |
| C57 | Medium | Developer experience | Release assets depend on a second workflow that may never fire; the `curl \| sh` installer has no integrity check | `.github/workflows/release.yml:78-221` | CONFIRMED |
| C58 | Medium | Developer experience | Library consumers install the playground UI stack and `tsx`; `.env` is documented but never loaded | `package.json:126-156` | CONFIRMED |
| C59 | Medium | Documentation | Large parts of the docs describe flags, exit codes, config files, APIs and converters that do not exist | `docs/reference/troubleshooting.md:35-699` | CONFIRMED |
| C60 | Medium | Incoherences | The public `generate*` wrappers have an identical "legacy fallback", unsafe `*Versions` naming, and ignore configuration | `src/index.ts:131-134` | CONFIRMED |
| C61 | Medium | Test-suite confidence | Coverage thresholds and e2e gating overstate what is tested | `vitest.config.ts:16-33` | CONFIRMED |
| C62 | Medium | Test-suite confidence | Tests pin broken behaviour, and about 3,400 lines of tests exercise plugins that production never loads | `tests/integration/frontmatter-merge.integration.test.ts:214-235` | CONFIRMED |
| C63 | Low | Incoherences | About 1,600 lines of unwired plugins, three dead core modules, and a plugin-order validator that validates nothing | `src/plugins/remark/plugin-order-validator.ts:1-400` | CONFIRMED |
| C64 | Low | Alternative / unintended paths | In the interactive UI a document with `force_commands` skips every prompt including confirmation, and enabling archiving redirects outputs | `src/cli/interactive/index.ts:57-140` | PLAUSIBLE |
| C65 | Low | Developer experience | A normal build dirties the working tree, and `build:binary` restores a tracked file with `git checkout` | `scripts/generate-llms-module.cjs:16` | CONFIRMED |
| C66 | Low | Developer experience | CI and repository hygiene gaps | `.github/workflows/ci.yml:106-110` | CONFIRMED |
| C67 | Low | Test-suite confidence | Tautological, long-skipped and tree-polluting tests | `tests/integration/cross-platform.integration.test.ts:255-283` | CONFIRMED |
| C68 | High | Correctness | In CRLF files, adjacent legal header lines are not converted and keep a stray carriage return | `src/plugins/remark/legal-headers-parser.ts:284-290` | CONFIRMED |
| C69 | High | Boundary and safety | Values rendered through helpers or loops are re-interpreted by later stages: a data value can trigger a file import, a second template expansion, a cross-reference or live Markdown | `src/core/pipeline/string-transformations.ts:215-222` | CONFIRMED |
| C70 | Medium | Correctness | A UTF-8 BOM hides the frontmatter: the YAML is printed into the document and no field resolves | `src/core/parsers/yaml-parser.ts:150-163` | CONFIRMED |
| C71 | Medium | Correctness | The serializer strips every underscore escape, so literal underscores become emphasis in HTML, PDF and DOCX | `src/extensions/remark/legal-markdown-processor.ts:539-549` | CONFIRMED |
| C72 | Medium | Incoherences | Fields are handled differently by node type: not substituted in link destinations, dropped with images in legal headers, and tracking spans break URLs and table cells | `src/plugins/remark/template-fields.ts:1018-1029` | CONFIRMED |
| C73 | Medium | Correctness | Any `\| word \|` in prose or raw HTML that matches a metadata key is replaced, pipes included | `src/plugins/remark/cross-references.ts:417-462` | CONFIRMED |
| C74 | Low | Correctness | Processing is not idempotent and silently normalises ordinary Markdown | `src/plugins/remark/signature-lines.ts:113-150` | CONFIRMED |

## 2. System map

Evidence labels apply to each statement. "CONFIRMED" here means traced in code and observed in a run.

**Repo type.** Single npm package (`legal-markdown-js`, ESM, `"type": "module"`), TypeScript, npm lockfile. Ships a library entry, three bins, a browser bundle, a React playground, and Bun-compiled macOS binaries.

**Entry points**

- Library: `src/index.ts` exports `processLegalMarkdown`, `generateHtml`, `generatePdf`, `generatePdfVersions`, `generateDocx`, `generateDocxVersions`, plus `export *` of types, core, errors, constants, utils and extensions. CONFIRMED.
- CLI: bin `legal-md` -> `dist/cli/index.js` (commander; main command plus `init` and `config`). CONFIRMED.
- Interactive: bin `legal-md-ui` -> `dist/cli/interactive/index.js`. CONFIRMED (code read; TTY flow not driven).
- Playground server: bin `legal-md-playground` -> `scripts/web-serve.cjs`, which shells out to `python3 -m http.server`. CONFIRMED.
- `src/cli/main.ts` routes `ui` / `playground` / default, and is the entry of the Bun binary only; it is not an npm bin. CONFIRMED.
- Browser: `src/browser-modern.ts` -> `dist/legal-markdown-browser.js` (single ES module; `fs` and cosmiconfig shimmed). CONFIRMED.

**Real execution path of one document**

1. CLI: `loadConfig()` (cosmiconfig: `package.json`, `.legalmdrc`, `.legalmdrc.yaml`, `.legalmdrc.json`, `legalmd.config.js|ts`; global `~/.config/legal-md/config.yaml`; env overrides). The library API never loads config. CONFIRMED.
2. `CliService.processForceCommands` parses frontmatter and lets the document change options. Force commands are parsed again in `buildProcessingContext` and a third time inside the processor. CONFIRMED.
3. Two CLI branches. Markdown output calls `processLegalMarkdown` directly with a hand-copied option list. HTML/PDF/DOCX go `buildProcessingContext` -> `processLegalMarkdown(strippedBody, {additionalMetadata, noIndent: true})` -> `generateAllFormats`. The two branches forward different options. CONFIRMED.
4. `processLegalMarkdown` (`src/extensions/remark/legal-markdown-processor.ts`): clear the global `fieldTracker`; `parseYamlFrontMatter`; early returns for `yamlOnly` and for `noHeaders && noReferences && noMixins`; then **Phase 2 string transformations** (`applyStringTransformations`: escapes, custom field patterns, bracket-clause pre-pass, Handlebars via `processTemplateLoops`). All main-file templating (helpers, `#if`, `#each`, optional clauses, `@today`) happens here, before any import is loaded. CONFIRMED.
5. **Remark phase**, in this order: `remarkParse`, `remarkGfm`, `remarkImports`, `remarkLegalHeadersParser`, `remarkMixins` (the `@include` directive), `remarkDates`, `remarkSignatureLines`, `remarkTemplateFields` (root-level `{{var}}`), `remarkCrossReferences`, `remarkHeaders`, `remarkStringify`. The order is hard-coded at lines 431-517. CONFIRMED.
6. Optional metadata export inside the processor; paths come from document metadata first, then `exportPath`, then cwd. CONFIRMED.
7. Format generation: `HtmlGenerator` (marked -> cheerio -> js-beautify) renders once per variant from the **stringified Markdown**, not the AST; that HTML feeds the PDF connector (puppeteer -> system-chrome -> weasyprint) and the DOCX generator (cheerio -> `docx`). CONFIRMED.

**Where text is altered, in order (focus area: AST parsing and substitutions)**

Each row is a place where document text is rewritten. "String" means a regex or template pass over raw text with no knowledge of Markdown structure (code spans, links, tables). All CONFIRMED by code and by the round-trip batteries described in section 3.

| # | Stage | Kind | What it rewrites | Known damage |
|---|---|---|---|---|
| 1 | `parseYamlFrontMatter` | String | Cuts at first `---`; replaces `@today` in raw YAML | C5, C6, C70 |
| 2 | `escapeTemplateUnderscores` | String | `_` to `\_` inside `{{ }}` for legacy-syntax documents | none found |
| 3 | Phase 2: `\{{ }}` escape collection | String | Replaces escaped templates with `__LMESC_N__` | C46 |
| 4 | Phase 2: custom `fieldPatterns` | String | User regexes compiled raw | C67 |
| 5 | Phase 2: bracket-clause pre-pass | String | `[text]{cond}` everywhere, including code | C4, C46 |
| 6 | Phase 2: Handlebars | String | Helpers, blocks, loop variables; output re-enters the pipeline as source | C69, C36-C40 |
| 7 | `remarkParse` + `remarkGfm` | AST | Standard CommonMark/GFM parse | sound |
| 8 | `remarkImports` | AST, splices at root | Replaces directive paragraphs with parsed file content | C3, C10, C11, C15, C45 |
| 9 | `remarkLegalHeadersParser` | AST via string rebuild | Splits paragraph text on `\n`, rebuilds headings and leftovers from strings | C43, C68, C72 |
| 10 | `remarkMixins` (`@include`) | AST text | Inlines files as escaped text | C45 |
| 11 | `remarkDates`, `remarkSignatureLines` | AST text to raw HTML | `@today` leftovers; underscore runs to `<span>` | C74 |
| 12 | `remarkTemplateFields` | AST | Root `{{var}}` in text, code and HTML nodes; not in link destinations | C46, C72 |
| 13 | `remarkCrossReferences` | AST text + regex | Pipe-delimited keys in every text and HTML node, with metadata fallback | C9, C73 |
| 14 | `remarkHeaders` | AST to raw HTML nodes | Numbers `l.` headings; level 2+ become raw `html` nodes holding Markdown text | C42, C44 |
| 15 | `remarkStringify` + custom `text` handler | Serializer | Custom unsafe list; strips `\_` and `\@` | C71 |
| 16 | `__LMESC_N__` restore | String | Regex replace on serialized output | C46 |
| 17 | `HtmlGenerator` | String then re-parse | Strips "frontmatter" again; re-parses Markdown with `marked`; cheerio DOM edits | C5, C16, C47, C71 |

Three structural facts follow. First, six of the seventeen steps are string passes, and four of them run before the parser exists, so nothing upstream of step 7 can know what is code. Second, the AST is not the hand-off format: output formats are generated from re-parsed serialized Markdown by a different parser (`marked`) with different rules, so AST-level guarantees (heading classes, escapes) do not survive. Third, values enter at two stages with two escaping rules (steps 6 and 12), which is the root of C69.

**Module boundaries**

- `src/core`: YAML parser, force-command parser, pipeline glue, exporter, merge/flatten utilities. `src/plugins/remark`: AST plugins. `src/extensions`: Handlebars engine and helpers, generators, tracking, batch. `src/cli`, `src/config`, `src/web`. CONFIRMED.
- Not wired in production: `plugins/remark/{clauses,cross-references-ast,field-tracking,debug-ast}.ts`, `core/processors/{import,date}-processor.ts`, `core/pipeline/pipeline-builder.ts`, `ast-mixin-processor.processMixins`. CONFIRMED by grep.
- `processBatch`, validators, formatters and utilities are reachable only through the public re-export; the CLI does not use them. CONFIRMED.

**Invariants: where they are enforced and where only assumed**

- YAML limits (1 MiB, depth 20, 100 aliases), js-yaml default schema with no code tags: enforced. CONFIRMED.
- Import depth 10 and circular detection by realpath: enforced. Import path confinement: not enforced. CONFIRMED.
- "Header number shown equals cross-reference number": assumed; two implementations (C9). CONFIRMED.
- "One process, one document at a time": assumed by the `fieldTracker` singleton, module-level tracking flags and the PDF temp filename, but violated by the library's own `*Versions` helpers and `processBatch`. CONFIRMED.
- "Documents and imports are trusted input": assumed by force commands, metadata export paths, imports, HTML meta output and DOCX images; the security docs state the opposite. CONFIRMED.
- "Packaged styles are found": assumed via `process.cwd()`; false outside a repo checkout. CONFIRMED.
- Reserved-field filtering of imported frontmatter: enforced for top-level keys only. CONFIRMED.

**External surfaces.** CLI flags; config files and env vars (`LOG_LEVEL`, `DEBUG`, `IMAGES_DIR`, `STYLES_DIR`, `DEFAULT_INPUT_DIR`, `DEFAULT_OUTPUT_DIR`, `ARCHIVE_DIR`, `LEGAL_MD_VALIDATION_MODE`, `LEGAL_MD_PDF_CONNECTOR`); document frontmatter including `force_commands` and `meta-*` keys; network calls (Chrome download at install and at runtime, logo and DOCX image fetches, Google Fonts in the playground); child processes (`npx`, Chrome, weasyprint, `apt-get`, `python3`). CONFIRMED.

**Build and release.** `build:ts` = tsc ESM -> tsc-alias -> `fix-esm-imports` -> tsc CJS -> `fix-build-extensions` (keeps only `index.cjs`) -> ESM again. CI (ubuntu, Node 20 and 22): typecheck, lint, format check, full build, publint/attw, `vitest run --coverage`. Release on push to main via semantic-release; asset upload in a separate `release: created` workflow. CONFIRMED (workflow files read; not executed).

## 3. Coverage accounting

- **Snapshot:** `42d91c97ddfe8dd2381fbdfdc4907eec7f968f52`, clean tree at start; the only change at the end is this report and its sidecar under `docs/audits/`.
- **Toolchain:** macOS (Darwin 27.0.0, arm64), Node v24.21.0, npm 11.19.0, TypeScript 5.9.3, vitest 4.0.18, bun 1.4.4, Chrome 158. weasyprint absent. Node 18/20 not available.
- **Maintainer exclusion (overrides the spec's "read everything").** The contents of `tests/` (about 1.9 MB, 501 files: `tests/golden/fixtures`, `tests/golden/html-snapshots`, `tests/fixtures`, `tests/unit`, `tests/integration`, `tests/e2e`) and the sample documents under `examples/` (101 files) were **not read**. They were listed, grepped and counted; test configuration and harness files were read; individual test files were opened only to verify a specific finding (about 25 files, partially). No fixtures were read.
- **Read fully:** all of `src/` except the items listed as skimmed below (161 tracked files); `scripts/` core build, install and serve scripts; `.github/workflows/*`; `.husky/*`; `package.json`, all tsconfigs, eslint, knip, vitest, vite, playwright, typedoc, release and commitlint configs; `.env.example`; README.md, llms.txt, docs/getting_started.md, docs/cli_reference.md, docs/reference/security.md, docs/ARCHITECTURE.md, most of docs/architecture, docs/helpers, most of docs/features, docs/advanced/configuration.md, docs/output/html-generation.md.
- **Skimmed (structure, greps, or partial reads):** `src/web/src/components/ui/*`, `src/web/src/index.css`, `src/styles/*.css`, `docx/css-style-adapter.ts`, the unwired plugins `clauses.ts`, `cross-references-ast.ts`, `field-tracking.ts`, `core/processors/date-processor.ts`; `scripts/cli-audit.sh`, `generate-readmes.cjs`, `generate-run-scripts.cjs`, `visual-tests/*`; docs/reference/troubleshooting.md and versioning.md, docs/handlebars-migration.md, docs/advanced/best-practices.md and custom-headers.md, docs/processing/*, docs/output/css-classes.md, docs/development/*, docs/plans/*, CHANGELOG.md (releases 4.0.0-4.3.0), DEAD-CODE-AUDIT.md.
- **Excluded:** `package-lock.json` (generated), the two PNGs under docs/, `node_modules`/`dist` (absent from the worktree), `.repomix`, `.vscode`, `scripts/check-confusable-symbols.cjs`.
- **Maintainer focus (added mid-run).** Extra depth was given to (1) Markdown-to-AST parsing and round-tripping and (2) the substitution pipeline around it. For this, `legal-markdown-processor.ts`, `string-transformations.ts`, `template-loops.ts`, `handlebars-engine.ts`, `yaml-parser.ts` and every file in `src/plugins/remark/` that is wired into the pipeline were read in full, and three round-trip batteries were run through the CLI in a scratch copy: Markdown constructs (setext/ATX headings, emphasis styles, nested, ordered and task lists, tables, blockquotes, hard breaks, reference links, autolinks, images, footnotes, strikethrough, escapes, indented and fenced code, HTML blocks, thematic breaks, signature lines) with a second pass over the output to test idempotence; value injection (Markdown, newlines, template syntax, directives, references and pipes inside data values, on the root, helper and loop paths); and input encodings and contexts (CRLF, BOM, fields in headings, links, images and table cells, header syntax variants, headers inside code, quotes and lists). Findings C68-C74 come from this pass; the step-by-step alteration map is in section 2. No fixture was opened for it.
- **Method.** The parent session read the CLI, config, public entry and processor and verified the top findings; eight parallel sub-audits each read one slice in full and reproduced findings (plugins, core, extensions, generators and utils, web, build/CI, tests, docs in two halves). Findings from sub-audits were re-run by the parent for C1, C4, C5, C6, C7 and the CLI items; the rest carry the sub-audit's reproduction.
- **Commands run** (all in throwaway copies made with `git archive HEAD` under the session scratch directory, never in the worktree): `npm ci --ignore-scripts`; `npm run typecheck`, `lint`, `format:check`, `test:settings`, `build:ts`, `build` (all exit 0); `npx vitest run` (full twice, subsets about 20 times, once with coverage); 13 source mutations; `npx knip`; roughly 250 CLI invocations through `tsx src/cli/index.ts` and `node dist/cli/index.js`; API scripts against built `dist`; playground checks with curl, jsdom and Chrome. In the worktree only read-only git commands (`ls-files`, `log`, `blame`, `status`) and greps.
- **Suite result.** Clean snapshot without a build: 125 failed / 3355 passed / 12 skipped. After `npm run build`: 2 failed (weasyprint absent) / 3478 passed / 12 skipped, 64.9 s. Coverage over imported files: 85.5 % statements.
- **Side effects outside the worktree, for the maintainer to know.** (1) A test run downloaded Chrome (330 MB) into `~/.cache/puppeteer-global`; this is finding C26 happening for real, and the directory was left in place. (2) One sub-audit ran `pkill -f "dist/bin/legal-md --docx"` to stop its own hung binaries; a concurrent session running the same command line could have been affected. (3) The scratch directory was shared with other audit sessions and one install was clobbered mid-run; work was redone in private copies and no result depends on the clobbered copy.
- **Git history as aim, not evidence.** 244 commits; HEAD dated 2026-03-07. Churn in the last year concentrates in `src/cli/index.ts`, the playground, `template-fields.ts` and `legal-headers-parser.ts`. One TODO/FIXME marker in src and scripts.
- **Assumptions taken in place of asking** (no user available): untrusted or third-party templates are treated as in scope, because docs/reference/security.md presents protections against them; that is what places C1 at Critical and several findings at High. If templates are always self-authored, C1 drops to High and the Boundary findings to Medium. Installing dependencies in a scratch copy was treated as a safe local check.
- **BLOCKED checks.** Real Node 18/20.18 run of `require('./dist/index.cjs')`; inspecting the published tarball (`npm pack legal-markdown-js@4.3.0`); `npm view legal-md` for the README's `npx legal-md`; release workflow behaviour (needs `RELEASE_TOKEN`); `node scripts/postinstall.cjs` and `sh scripts/install.sh` (mutate the system); weasyprint, Windows and Linux paths; `npx playwright test tests/playground/`.
- **Blind spots.** PDF text content beyond the header/footer check; the interactive TTY flow; DOCX fidelity beyond the cases listed; release-built binaries; anything a fixture would have revealed that a grep did not.

## 4. Findings by hunt category

### Correctness

#### C3 (High, CONFIRMED): A missing, circular or over-deep `@import` collapses surrounding blocks into one line and exits 0 with no message

- **Location:** `src/plugins/remark/imports.ts:436-465`
- **Scenario:** Failure paths return bare `text` nodes that are spliced into `root.children`. Reproduced: `Intro paragraph.\n\n@import nope.md\n\nNext paragraph.` outputs `Intro paragraph.@import nope.mdNext paragraph.`; with headers and lists the result is `# 1. PartiesThis agreement is between A and B.@import clauses/confidentiality.md# 2. Payment* item one`. stderr is empty (the warning is below the default log level) and exit is 0. Second trigger: `cat m.md | legal-md --stdin --html --stdout` resolves imports against `os.tmpdir()` (`src/cli/index.ts:590-606`), so a valid import silently becomes `<p>Main@import inc.mdEnd</p>` while the same input without `--html` works. `tests/integration/frontmatter-merge.integration.test.ts:525-553` only asserts the directive text is present, so it stays green.
- **Reachability:** Public: CLI and API; a typo in an import path is enough.
- **Recommended direction:** Make an unresolved import an error (non-zero exit) or at least a stderr warning at default level; wrap residual text in a `paragraph`; give the stdin temp-file path the caller's cwd as base path.
- **Acceptance check:** `legal-md mi2.md --stdout` exits non-zero naming `nope.md`, or keeps the three paragraphs on separate lines; `cat m.md | legal-md --stdin --html --stdout` contains `Included text`.

#### C4 (High, CONFIRMED): `[text]{condition}` deletes the clause for every condition that is not a flat top-level key, even when true

- **Location:** `src/core/pipeline/string-transformations.ts:351-400`
- **Scenario:** Line 384 evaluates `metadata[condition]` literally. Reproduced with `jurisdiction: California`, `premium: true`, `client.premium: true`: `A [expr clause]{jurisdiction == "California"} B [dotted clause]{client.premium} C [plain clause]{premium} D` outputs `A  B  C plain clause D`, exit 0, no warning. The documented forms (`docs/features/optional-clauses.md:31-58,231`) `==`, `>=`, `&&`, `||`, `!`, and dotted paths are all dropped. The full evaluator in `src/plugins/remark/clauses.ts:355-412` is unwired (tests only). The same regex also empties `[x]{y}` inside inline and fenced code.
- **Reachability:** Public: default CLI and API path; this is the documented "recommended syntax".
- **Recommended direction:** Delegate the Phase-2 pre-pass to one real condition evaluator (the Handlebars one already handles these operators), warn on unparseable conditions instead of deleting text, and skip code.
- **Acceptance check:** `printf -- '---\namount: 1500\nclient:\n  premium: true\n---\nA [X]{amount >= 1000} [Y]{client.premium} B\n' | legal-md --stdin --stdout` prints `A X Y B`.

#### C5 (High, CONFIRMED): Frontmatter detection uses the first `---` anywhere, invalid YAML is discarded silently, and the HTML path strips "frontmatter" a second time

- **Location:** `src/core/parsers/yaml-parser.ts:150-227`
- **Scenario:** (a) A document with no frontmatter that opens with a horizontal rule: `---\n\nIntro paragraph: important text.\n\n---\n\nBody after second rule.` outputs only `Body after second rule.` (reproduced). (b) `title: Part A --- Part B` truncates the YAML at the inline `---`. (c) Invalid YAML (`title: [unclosed`) is dropped with exit 0 and nothing on stderr, so every `{{field}}` renders unresolved; only `--throwOnYamlError` changes that. (d) `html-generator.ts:120-144` runs `removeYamlFrontmatter` on already-processed markdown, so a body that starts with a thematic break loses everything up to the next `---` in HTML/PDF/DOCX while the Markdown output keeps it.
- **Reachability:** Public: CLI and API.
- **Recommended direction:** Require line-anchored `^---\s*$` fences and a YAML mapping; warn on stderr (and exit non-zero for file runs) when frontmatter fails to parse; strip frontmatter exactly once.
- **Acceptance check:** The three inputs above round-trip all body text in Markdown and HTML, and `legal-md bad.md --stdout` with unparseable frontmatter prints a YAML warning on stderr.

#### C6 (High, CONFIRMED): `@today` is replaced textually in raw YAML, so the quoted forms the docs use destroy all metadata

- **Location:** `src/core/parsers/yaml-parser.ts:381-404`
- **Scenario:** `date: "@today"` (docs/advanced/error-handling.md:697 and this file's own docstring) becomes `""2026-12-01""`, which is invalid YAML and is then silently discarded: reproduced output `Hello {{party}} on {{date}}`, exit 0. `'@today'` (docs/features/yaml-frontmatter.md:206,288,362) renders `Hello Acme on "2026-12-01"` with literal quotes. `email: bob@today.com` renders `bob"2026-12-01".com`. Only bare `date: @today` works.
- **Reachability:** Public: CLI and API.
- **Recommended direction:** Resolve `@today` on parsed scalar values, not on raw text.
- **Acceptance check:** `date: "@today"` and `date: '@today'` both render the unquoted ISO date and `bob@today.com` is unchanged.

#### C7 (High, CONFIRMED): Unquoted YAML dates render one day early in every timezone west of UTC

- **Location:** `src/extensions/helpers/advanced-date-helpers.ts:30-39`
- **Scenario:** js-yaml yields a UTC-midnight `Date`; `formatDate`, `addYears`, `addDays` read it with local getters (`:214-217`). Reproduced: `start: 2025-01-15`, `A {{start}} B {{formatDate start "MMMM D, YYYY"}}` under `TZ=America/Los_Angeles` prints `A 2025-01-15 B January 14, 2025`. One document shows two different dates for the same field. No test or workflow sets `TZ`, and CI runs in UTC, so the suite cannot see it.
- **Reachability:** Public: any user in the Americas using the default unquoted YAML date.
- **Recommended direction:** Treat date-only values as calendar dates (UTC getters or a date-only type); add a TZ-matrix test.
- **Acceptance check:** `TZ=America/Los_Angeles legal-md f5.md --stdout` prints `January 15, 2025`.

#### C8 (High, CONFIRMED): `formatDate` named formats (`legal`, `US`, `EU`, `ISO`, `long`, `short`) print the format name instead of a date

- **Location:** `src/extensions/handlebars-engine.ts:440-449`
- **Scenario:** `{{formatDate startDate 'legal'}}` outputs `legal`; `"US"` outputs `US`. The helper passes the name straight to token replacement and never consults `DateFormats` (`advanced-date-helpers.ts`, ~383-400). The table in docs/helpers/date-helpers.md:60-95 documents these names. `tests/integration/migration-equivalence.integration.test.ts:14-20` asserts `stringContaining('US')`, which passes on the literal output.
- **Reachability:** Public: documented helper.
- **Recommended direction:** Resolve named formats before token replacement; fix the test to assert `01/15/2025`.
- **Acceptance check:** `{{formatDate d "US"}}` with `d: 2025-01-15` outputs `01/15/2025`.

#### C10 (High, CONFIRMED): Frontmatter merging from imported files is inert end to end

- **Location:** `src/extensions/remark/legal-markdown-processor.ts:819-826`
- **Scenario:** The imports plugin stores merged metadata on `tree._importedMetadata` (`imports.ts:291`); the processor reads `result.history[0]._importedMetadata`, where `history[0]` is a path string, so it is always `{}`. Templates are also rendered in Phase 2, before imports load. Reproduced with the example from docs/features/partial-imports.md:82-120: output is `({{client.industry}})` and `{{client.contact}}`, `result.metadata.client` is `{ name: "Default Client" }`, and `--export-json` has no imported keys. `mergeMetadata: true` is hard-coded (`:441`), so `--disable-frontmatter-merge`, `--validate-import-types` and `--log-import-operations` cannot change anything. The shipped `examples/imports/frontmatter-merging/main-contract.md` leaves `{{client.name}}` and others unresolved. `tests/integration/frontmatter-merge.integration.test.ts:214-235` asserts the output contains `{{client.name}}` under the comment "Verify template substitution worked", pinning the broken behaviour.
- **Reachability:** Public: documented headline feature of imports.
- **Recommended direction:** Resolve imports and merge metadata before Phase 2, hand the result over through vfile `data`, and deep-merge; or remove the feature, its three flags and its docs.
- **Acceptance check:** The docs example renders `(Manufacturing)` and `result.metadata.client.industry === 'Manufacturing'`.

#### C18 (High, CONFIRMED): CLI PDFs carry Chrome's default header/footer: print timestamp and title, or a `file://` temp path on every page

- **Location:** `src/core/pipeline/format-generator.ts:569-581`
- **Scenario:** Puppeteer path with frontmatter `version: "2.1"`: only a footer template is passed, so the page shows `12/1/26, 11:54 AM` plus the title at the top and a bare `2.1` at the bottom with no page numbers. system-chrome connector (`system-chrome-connector.ts:123-130`): every page footer prints `file:///var/folders/.../legal-md-system-chrome/input-....html` plus timestamp; `--print-to-pdf-no-header` is not honoured by Chrome 158 and templates are ignored. Reproduced on Chrome 158. Contradicts docs/output/pdf-generation.md:131-146. The auto chain falls to system-chrome whenever the optional `puppeteer` dependency is absent.
- **Reachability:** Public: CLI `--pdf`.
- **Recommended direction:** Always send explicit header and footer templates together; use `--no-pdf-header-footer` for system Chrome; build one shared header/footer for all connectors.
- **Acceptance check:** Extracted PDF text contains no `file://` and no print timestamp for both connectors, and contains both `v2.1` and `Pg:` when a version is set.

#### C30 (Medium, CONFIRMED): `legal-md --version` reports the version of whatever `package.json` is in the cwd, or `0.1.0`

- **Location:** `src/cli/utils/version.ts:31-47`
- **Scenario:** The first lookup joins `__dirname` (undefined under ESM, so it throws and is caught) with `../../package.json`, which would be `dist/package.json` anyway; the fallback reads `cwd/package.json`. Reproduced with built dist: from a scratch directory `node dist/cli/index.js --version` prints `0.1.0`; from the repo root it prints `4.3.0`. In a user's own project it prints that project's version. `-v` (docs/cli_reference.md:55) does not exist; the flag is `-V`.
- **Recommended direction:** Inline the version at build time or resolve `package.json` from `import.meta.url`.

#### C36 (Medium, CONFIRMED): `and` / `or` helpers are binary and silently ignore the third and later operands

- **Location:** `src/extensions/handlebars-engine.ts:400-407`
- **Scenario:** With `flag_a` and `flag_b` true and `flag_c` false, `{{#if (and flag_a flag_b flag_c)}}ALL-TRUE{{else}}not-all{{/if}}` renders `ALL-TRUE`; `{{#if (or false false true)}}` renders the else branch. The infix spelling `{{#if flag_a && flag_b && flag_c}}` correctly gives `not-all`, so two spellings of one condition disagree and a clause is included or excluded wrongly with no error.
- **Recommended direction:** Make them variadic (`args.slice(0, -1).every/some`).

#### C37 (Medium, CONFIRMED): Currency and number helpers produce wrong amounts on ordinary inputs

- **Location:** `src/extensions/helpers/number-helpers.ts:34-402`
- **Scenario:** `{{formatCurrency amount "USD" 4}}` with 1234.5 gives `$1,234.5,000` (grouping regex applied to the fraction, `:192`). `{{formatEuro amount 0}}` ignores the decimals argument (`handlebars-engine.ts:500-520`). `parseNumber` deletes all commas (`:34-38`): `"1,5"` gives `15.00 €` and `formatCurrency("1.234,56","EUR",2,"es")` gives `1,23 €`, a silent 10x to 1000x error for European-formatted strings. `formatCurrency(1.005)` gives `$1.00` despite the "0.5 rounds up" docstring. Negatives render as `$-1,234.50`. `numberToWords`: `0.5` gives `and fifty cents`, `1e9` gives `one thousand  million`, `999999999999` gives `nine hundred ninety nine thousand nine hundred ninety nine million ...`, and "cents" is hard-coded for every currency. Docs differ too: `formatEuro 1234.56` is documented as `€1.234,56` and yields `1,234.56 €`; `divide 1 0` is documented as `Infinity` and yields `NaN`.
- **Recommended direction:** Split integer and fraction before grouping, forward decimals, use decimal-safe rounding, reject ambiguous comma strings, and fix or bound `numberToWords`.

#### C38 (Medium, CONFIRMED): Date arithmetic concatenates string amounts, and `formatDate` corrupts non-English month names

- **Location:** `src/extensions/helpers/advanced-date-helpers.ts:77-274`
- **Scenario:** `years: "5"` with `{{formatDate (addYears startq years) "YYYY-MM-DD"}}` gives `20255-01-01`; `addDays('2025-01-01','30')` gives 2025-05-10. `{{formatDate "2025-03-05" "D. MMMM YYYY" "de"}}` gives `5. 3ärz 2025` because tokens are replaced sequentially over already-substituted text and `\bM\b` matches the `M` of `März`. Weekday names and `Do` are always English regardless of locale; literal text collides with tokens (`"D-Day: MMMM D"` gives `5-Day: March 5`) and there is no escape. `{{@today+1y6m}}` and `{{@total}}` from the special-values docs fail or render empty. The frontmatter `timezone` and `date-format` keys in docs/features/date-processing.md:28-38 are read by nothing.
- **Recommended direction:** Coerce amounts with `Number()` and reject non-finite values; use a single-pass tokeniser with `[literal]` escapes and Intl weekday names.

#### C40 (Medium, CONFIRMED): A document with more than 10,000 `{{...}}` expressions is rejected as a runaway loop

- **Location:** `src/extensions/template-loops.ts:525-535`
- **Scenario:** The "iteration" counter counts regex matches in one linear pass. 10,001 lines of `Row i: {{v}}` fail with `Maximum template preprocessing iterations exceeded (10000)`, while a 20,000-item `{{#each}}` is fine. docs/features/template-loops.md:151-158 describes the limit as loop iterations. Reachable with large schedules.
- **Recommended direction:** Remove the counter or count real loop expansions.

#### C42 (Medium, CONFIRMED): Headers whose text looks numbered are left unnumbered while the counter still advances

- **Location:** `src/plugins/remark/headers.ts:258-262`
- **Scenario:** Five `l.` lines (Intro, Section 2 Summary, Article 5 GDPR compliance, A. Smith obligations, End) render `# 1. Intro`, `# Section 2 Summary`, `# Article 5 GDPR compliance`, `# A. Smith obligations`, `# 5. End`. The heuristic patterns include `^[a-z]\.\s*` (any heading starting with an initial) and `^[ivxlcdm]+\.` (e.g. "Mix.").
- **Recommended direction:** Drop the heuristic (the `l.` marker is already an explicit request to number) or do not advance the counter.

#### C43 (Medium, CONFIRMED): Text sharing a paragraph with a legal header is rebuilt from a lossy string; links are destroyed

- **Location:** `src/plugins/remark/legal-headers-parser.ts:360-473`
- **Scenario:** `l. Title` followed on the next line by `See [the docs](https://example.com) and **bold** now.` renders `See \[the docs]\(https\://example.com) and __bold__ now.`. Other inline node types fall through to `value || ''` (`:394`) and are dropped.
- **Recommended direction:** Split the paragraph's children at the line break instead of round-tripping through a string.

#### C52 (Medium, CONFIRMED): `--headers` emits invalid YAML and discards existing header configuration

- **Location:** `src/core/yaml/yaml-auto-population.ts:293-323`
- **Scenario:** `title: He said "hi"` becomes `title: "He said "hi""`; block scalars are emitted as raw multi-line quoted strings; re-parsing the result with `--throwOnYamlError` fails. Dates are rewritten to `"2025-01-15T00:00:00.000Z"`. Existing `level-one: "Article %n."` is dropped and replaced by `level-1: "%n."` defaults (reproduced: the output lists nine `level-N: "%n."` keys).
- **Recommended direction:** Serialise with `yaml.dump` and honour word-form level keys.

#### C54 (Medium, CONFIRMED): The npm `legal-md-playground` bin needs `python3`; without it the command prints a URL and exits 0 with no server

- **Location:** `scripts/web-serve.cjs:122-164`
- **Scenario:** `spawn` reports ENOENT asynchronously, so the `try/catch` plus `return` always returns after the first candidate and the Node fallback is dead code. Reproduced with a PATH containing only node: prints "Open your browser at: http://localhost:47811", then "python3 not found, trying next option...", exit 0, nothing listening. With `dist/web` missing the server starts and `/` returns 404. Both this server (`python -m http.server` without `--bind`, with directory listings) and `src/cli/playground/index.ts:184` listen on all interfaces while printing "localhost". The unreachable Node fallback joins the request path with no containment check, which matters once the loop is fixed. `--port abc` to the built-in server gives an uncaught `ERR_SOCKET_BAD_PORT`; `/?utm=1` returns 404.
- **Recommended direction:** Delete the python path, reuse `buildRequestHandler` from `src/cli/playground/index.ts`, and bind 127.0.0.1.

#### C56 (Medium, CONFIRMED): Playground option toggles and Clear leave a stale preview marked "Ready"

- **Location:** `src/web/src/hooks/useLegalMarkdown.ts:49-54`
- **Scenario:** Process `l. Alpha` to get `# 1. Alpha`, toggle "No headers": the output is unchanged. "Clear editor" leaves the old output and "Ready, 3 words, 1 fields" for an empty editor (`processNow` returns early on empty content). Download and Copy export the stale output, while highlight CSS reacts to the new options immediately. The local playground also blocks on a render-blocking Google Fonts `@import` (`src/web/src/index.css:1`) and stalled for 15-40 s with that host filtered. Out-of-order async results were investigated and NOT REPRODUCED (the browser pipeline has no real I/O today).
- **Recommended direction:** Reprocess on option change, clear the result on empty content, and self-host the fonts.

#### C68 (High, CONFIRMED): In CRLF files, adjacent legal header lines are not converted and keep a stray carriage return

- **Location:** `src/plugins/remark/legal-headers-parser.ts:284-290`
- **Scenario:** The parser splits a paragraph's text on `\n` and tests each line with `/^(l{1,9})\.\s+(.+)$/` (`:39`); with Windows line endings every line but the last ends in `\r`, which `.` does not match. Reproduced with a CRLF file containing `l. Second`, `ll. Sub A`, `ll. Sub B` on consecutive lines: output is the literal text `l. Second^M` / `ll. Sub A^M` followed by `##   1. Sub B`, exit 0. Two headings are lost and the surviving sub-heading is numbered under the wrong parent. Headers separated by blank lines, frontmatter, `{{#if}}` blocks and imports all worked with CRLF, so the failure is specific to this split.
- **Reachability:** Public: any document saved with Windows line endings that uses the compact header style shown in the README.
- **Recommended direction:** Normalise line endings once at input (`\r\n` to `\n`) before any stage runs.
- **Acceptance check:** `printf 'l. A\r\nll. B\r\nll. C\r\n' | legal-md --stdin --stdout` prints three numbered headings and no carriage returns.

#### C70 (Medium, CONFIRMED): A UTF-8 BOM hides the frontmatter: the YAML is printed into the document and no field resolves

- **Location:** `src/core/parsers/yaml-parser.ts:150-163`
- **Scenario:** Reproduced: a file starting with `EF BB BF` then `---\ntitle: T\nname: Acme\n---\nl. Head {{name}}` outputs `---`, `title: T`, `name: Acme`, a setext rule and `# 1. Head {{name}}`, exit 0. Editors on Windows commonly write a BOM. Internal metadata that the author expected to stay out of the document is rendered into it.
- **Recommended direction:** Strip a leading BOM before frontmatter detection.

#### C71 (Medium, CONFIRMED): The serializer strips every underscore escape, so literal underscores become emphasis in HTML, PDF and DOCX

- **Location:** `src/extensions/remark/legal-markdown-processor.ts:539-549`
- **Scenario:** The custom `text` handler does `replaceAll('\\_', '_')` on the grounds that with `emphasis: '*'` "underscores in output text are never markdown syntax". That holds only for this serializer; the HTML generator re-parses the Markdown string with `marked`, which honours underscores. Reproduced: source `Literal \_important\_ and \_\_init\_\_` gives Markdown `_important_ and __init__` and HTML `<em>important</em> and <strong>init</strong>`. A field value `_Ltd_` substituted at root renders `<em>Ltd</em>` while the adjacent `*Sons*` in the same value stays literal. The same handler strips `\@`. Intraword underscores (`snake_case`) are unaffected.
- **Recommended direction:** Generate HTML from the AST instead of re-parsing serialized Markdown, or keep escapes for flanking underscores.

#### C73 (Medium, CONFIRMED): Any `| word |` in prose or raw HTML that matches a metadata key is replaced, pipes included

- **Location:** `src/plugins/remark/cross-references.ts:417-462`
- **Scenario:** The reference regex `/\|([^|]+)\|/g` (`:431`, and `:505` for HTML nodes) runs over every text node and falls back to metadata. Reproduced with `col: Acme`: `Prose a | col | b and x |col| y.` renders `Prose a Acme b and x Acme y.`; the pipes disappear and the surrounding spacing changes. Real GFM table cells and fenced code are not affected. Numeric keys containing "amount" are additionally formatted as currency using an undocumented `payment_currency` key (`|amount|` gives `€1,000.00` where `{{amount}}` gives `1000`).
- **Recommended direction:** Resolve `|key|` only against declared header keys, and require the key to be a single token with no surrounding spaces.

#### C74 (Low, CONFIRMED): Processing is not idempotent and silently normalises ordinary Markdown

- **Location:** `src/plugins/remark/signature-lines.ts:113-150`
- **Scenario:** Feeding the Markdown output back through the CLI wraps signature lines again (`<span class="signature-line"><span class="signature-line">___</span></span>`). A bare `bob@example.com` is emitted as the autolink `<bob@example.com>`; setext headings become ATX; indented code becomes fenced; mid-line escapes such as `1\.` and `\#` are dropped (harmless in place, but a later reflow could turn them into structure). The signature plugin replaces the whole text node with raw HTML, so neighbouring `<` and `&` become unescaped HTML. These held up in the same run: tables, nested and task lists, ordered-list start numbers, blockquotes, hard breaks, reference links, footnotes, strikethrough, HTML blocks, and `l.`, `@import` and `|key|` inside fenced code were preserved.
- **Recommended direction:** Skip nodes already wrapped, and document the normalisations that are intended.

### Alternative / unintended paths

#### C2 (High, CONFIRMED): `--html --stdout` overwrites and then deletes a pre-existing `<name>.html` in the output directory

- **Location:** `src/cli/service.ts:432-443`
- **Scenario:** The stdout path still writes `<output dir>/<basename>.html`, reads it back, and `fs.unlinkSync`s it. Reproduced: `echo PRECIOUS > a.html; legal-md a.md --html --stdout` prints the HTML and afterwards `a.html` no longer exists. The file most likely to be there is the previous render of the same document. With `--highlight`, `a.HIGHLIGHT.html` is left behind instead.
- **Reachability:** Public: CLI.
- **Recommended direction:** Render to a string for stdout; never route stdout through a file in the user's output directory.
- **Acceptance check:** `echo KEEP > a.html && legal-md a.md --html --stdout >/dev/null && cat a.html` prints `KEEP`.

#### C12 (High, CONFIRMED): Concurrent PDF generation shares the temp file `cwd/.temp/temp-<Date.now()>.html`, so two calls can render the same content

- **Location:** `src/extensions/generators/pdf-generator.ts:764-767`
- **Scenario:** Concurrency model: single-threaded async. Interleaving: call A writes `temp-<ms>.html` and awaits Chrome; call B in the same millisecond overwrites it; both navigate to B's content (same pattern at `:980-983`). Reproduced via `dist/index.cjs`: `Promise.all([generatePdf(A,'A.pdf'), generatePdf(B,'B.pdf')])` with a one-line A and a 400-paragraph B produced identical byte sizes (127453/127453) in 5 of 6 runs. The library triggers it itself: `generatePdfVersions` (`src/index.ts:345-348`) collided in 3 of 6 runs, giving a "normal" PDF equal to the highlighted one. `.temp/` is also left in the user's cwd.
- **Reachability:** Public API (`generatePdf`, `generatePdfVersions`) on the default Puppeteer path; the sequential CLI flow is not affected.
- **Recommended direction:** Per-call `fs.mkdtemp(os.tmpdir())` with a random name, or `page.setContent`; never write under cwd.
- **Acceptance check:** A test running two concurrent `generatePdf` calls with distinct markers asserts each PDF's text contains only its own marker.

#### C13 (High, CONFIRMED): Concurrent `processLegalMarkdown` calls contaminate each other's field report through the process-wide `fieldTracker` singleton

- **Location:** `src/extensions/tracking/field-tracker.ts:329`
- **Scenario:** Concurrency model: single-threaded async. Interleaving: A calls `fieldTracker.clear()` (`legal-markdown-processor.ts:638`) and awaits Phase 2 (`:752`); B clears and tracks; A resumes and reads the shared map (`:839-845`). Reproduced: doc A with 3 fields and doc B with 40 under `Promise.all` with `enableFieldTracking: true`; A alone reports 3/3, concurrently 43/43 with B's field names and values in A's report. `processBatch` defaults to concurrency 5, so the documented batch path triggers it. In a server this is cross-document data leakage.
- **Reachability:** Public API; `processBatch`; `generatePdfVersions`/`generateDocxVersions`.
- **Recommended direction:** Per-call tracker instance threaded through plugin options (or AsyncLocalStorage); keep the singleton only as a deprecated facade.
- **Acceptance check:** Under `Promise.all`, doc A's `fieldReport.uniqueFields` is 3.

#### C41 (Medium, CONFIRMED): `processBatch` silently skips and overwrites files, and its documented options and result shape do not exist

- **Location:** `src/extensions/batch-processor.ts:304-415`
- **Scenario:** `exclude` is a substring match on entry names: with the docs' own `exclude: ['temp']`, `template-nda.md` is skipped and appears in neither result list. `preserveStructure: false` writes by basename, so `a/x.md` and `b/x.md` both write `out/x.md` and both are reported successful (reproduced; the file contained only one of them). `onProgress` total is always `-1`. docs/advanced/batch-processing.md documents `includePatterns`, `continueOnError`, `errorLogPath`, a result with `errors/processedFiles/duration`, and a `legal-md batch` subcommand; the real options are different and the subcommand does not exist. Default concurrency 5 also triggers the field-tracker contamination finding.
- **Recommended direction:** Use glob matching, detect output collisions, report skipped files, and align the docs with the real signature.

#### C64 (Low, PLAUSIBLE): In the interactive UI a document with `force_commands` skips every prompt including confirmation, and enabling archiving redirects outputs

- **Location:** `src/cli/interactive/index.ts:57-140`
- **Scenario:** By code reading (the TTY flow was not driven). When the selected file has force commands the UI "executes automatic configuration": it builds options from the document, calls `processFile` with a forced `.pdf` output name, and prints a file list computed from the flags rather than from what was written; the document also chooses the output directory via `forceCommands.outputPath`. In `interactive/service.ts:126-133,161`, choosing a custom archive directory makes it the output directory for all generated files, and selecting Markdown output together with archiving produces no Markdown output.
- **Recommended direction:** Show the document-derived configuration and ask for confirmation; keep archive and output directories independent.

### Incoherences

#### C9 (High, CONFIRMED): Cross-reference text is numbered by a second implementation that disagrees with the printed header; keyed level 7-9 headers crash

- **Location:** `src/plugins/remark/cross-references.ts:85-334`
- **Scenario:** Counters advance only for headings that carry a `|key|`, defaults are `Article %n.`/`Section %n.` (headers default to `%n.`), and it reads `level1`/`level-one` while `headers.ts:193` reads `level-1`/`level-one`/`level_one`. Reproduced: `l. Intro`, `l. Definitions`, `l. Payment |pay|`, `As set out in |pay|` renders header `# 3. Payment` and text `As set out in Article 1.`. With `level-1: "§ %n"` / `level-2: "%l1.%n"` the headers are `§ 1`, `1.1`, `§ 2` and the references `Article 1., Section 1. and Article 2..`. Formats using `%l1`, `%02n`, `%A` emit raw tokens. `lllllll. Deep |k|` aborts with `Cannot read properties of undefined (reading 'toString')` (`:207`).
- **Reachability:** Public: any document where not every header has a key, or that uses default or `level-N` formats.
- **Recommended direction:** One numbering source: have `remarkHeaders` publish a key-to-rendered-number map that references consume.
- **Acceptance check:** For the first input the reference text equals the prefix printed on the Payment header (`3.`); a keyed level-7 header does not throw.

#### C11 (High, CONFIRMED): Conditionals, loops and optional clauses inside imported files are never evaluated; excluded clauses are emitted verbatim

- **Location:** `src/plugins/remark/imports.ts:432-535`
- **Scenario:** `{{#if}}`, `{{#each}}` and `[text]{cond}` are processed only in Phase 2, before `remarkImports` loads files, and `remarkTemplateFields` skips block expressions. Reproduced with `active: false`: the main file removes its `{{#if active}}` block, while the imported part outputs literally `{{#if active}}` / `Shown only when active.` / `{{/if}}`, `{{#each items}}`, and `\[Optional clause text]{active}`. A clause meant to be excluded ships in the contract with its markers.
- **Reachability:** Public: any modular contract with conditional clauses in components.
- **Recommended direction:** Expand imports before Phase 2, or run the same string transformations over imported content.
- **Acceptance check:** With `active: false`, the output contains neither `Shown only when active.` nor `{{#if`.

#### C19 (High, CONFIRMED): Every typed error is rewrapped as a plain `Error`, so the documented error classes never reach callers

- **Location:** `src/extensions/remark/legal-markdown-processor.ts:913-928`
- **Scenario:** `src/index.ts:62` documents `@throws {ValidationError | PipelineError | ParseError | ImportError | ProcessingError | YamlParsingError | PdfDependencyError}`. Reproduced against built `dist`: `processLegalMarkdown('---\nt: [x\n---\nb', {throwOnYamlError: true})` rejects with `e.name === 'Error'`, `e instanceof YamlParsingError === false`, `e instanceof LegalMarkdownError === false`, `e.code === undefined`; the original is only on a non-standard `originalError` property. Consequences in-repo: `CliService.handleError`'s `LegalMarkdownError` branch and the CLI's `FileNotFoundError` branch can never match a processing error, and the CLI prints the message plus a full stack twice. docs/advanced/error-handling.md is written against `error.code`.
- **Reachability:** Public API contract and CLI error output.
- **Recommended direction:** Rethrow `LegalMarkdownError` subclasses unchanged; wrap only unknown errors, using `cause`.
- **Acceptance check:** The call above rejects with `e instanceof YamlParsingError` and `e.code === 'YAML_PARSING_ERROR'`.

#### C27 (Medium, CONFIRMED): Several CLI processing flags are ignored or mean something else

- **Location:** `src/cli/service.ts:212-233`
- **Scenario:** All reproduced. `--no-indent` on Markdown output: `noIndent: false` is hard-coded (`:223`, `:294`); output still has `##   1. Sub`. `--headers` works only with `--stdin` (the branch exists only in `processContent`, `:278`); for a file it is silently ignored. `--no-mixins` alone still substitutes `{{client_name}}` (it only gates the undocumented `@include` plugin). `--no-headers --no-references --no-mixins` together hit a short-circuit (`legal-markdown-processor.ts:670-698`) that also disables imports, optional clauses and all templating, returning the raw body. `--yaml --export-json` writes no export (early return at `:701-713`). `--disable-frontmatter-merge` is read only by dead `core/processors/import-processor.ts`; `--validate-import-types` defaults to true already. `--export-yaml --export-json` writes only one format.
- **Recommended direction:** Derive the options object once and pass it through unchanged; delete flags that have no consumer; replace the three-flag short-circuit with per-feature gates.

#### C31 (Medium, CONFIRMED): `config set` reports success for values that are shadowed, mistyped or unknown, and five schema keys have no consumer

- **Location:** `src/cli/index.ts:419-441`
- **Scenario:** Reproduced. With `.legalmdrc.json` (or a `legalmd` key in `package.json`) present, `config set pdf.connector system-chrome` writes a new `.legalmdrc.yaml` and prints "Updated"; which file wins then depends on `SEARCH_PLACES` order (`src/config/index.ts:18-25`), and `config show` labels a file "(active)" that may be shadowed. `config set pdf.conector puppeteer` (typo) and `config set paths.output 123` both print "Updated"; the number is written and `config get paths.output` returns `.` (`schema.ts:100-102` falls back silently). An invalid enum in the file aborts every command with a stack trace. No runtime code reads `processing.highlight`, `enableFieldTracking`, `astFieldTracking`, `logicBranchHighlighting` or `pdf.format`; `processing.validationMode` is read only by the unimported `pipeline-builder.ts:98`; `logging.level` is captured at module import before `loadConfig()` (`utils/logger.ts:54`). The programmatic API never calls `loadConfig()` at all.
- **Recommended direction:** Write to the file that is actually active, reject unknown keys and wrong types, and wire or remove the inert keys.

#### C32 (Medium, CONFIRMED): `--throwOnYamlError` is ignored for HTML/PDF/DOCX

- **Location:** `src/core/pipeline/context-builder.ts:68`
- **Scenario:** `parseYamlFrontMatter(rawContent, false)` is hard-coded and the already-stripped body is re-fed to the processor. With `title: [unclosed`: `--stdout --throwOnYamlError` exits 1, `--html --stdout --throwOnYamlError` exits 0 and emits `<p>Body {{title}}</p>`.
- **Recommended direction:** Pass the flag through and parse frontmatter once.

#### C60 (Medium, CONFIRMED): The public `generate*` wrappers have an identical "legacy fallback", unsafe `*Versions` naming, and ignore configuration

- **Location:** `src/index.ts:131-134`
- **Scenario:** On any error `generateHtml`/`generatePdf`/`generateDocx` `console.warn` and call a "legacy" function that repeats the same pipeline, so every failure is processed twice (including side effects such as metadata export) and reported twice (reproduced: one warning then the same error). `generatePdfVersions`/`generateDocxVersions` derive the second path with `outputPath.replace('.pdf', '.HIGHLIGHT.pdf')` (`:343`, `:473`): with `contract.DOCX` both variants were written concurrently to the same file (reproduced: one file on disk, two different buffers returned), and a `.pdf` earlier in the path is replaced instead of the extension. The API always uses connector `auto` and 1 cm margins, whereas the CLI uses `config.pdf.connector` and `config.pdf.margin` (1 in), so the same document paginates differently by entry point.
- **Recommended direction:** Remove the fallback, derive the highlight path with `path.parse`, and share one options-resolution function between CLI and API.

#### C63 (Low, CONFIRMED): About 1,600 lines of unwired plugins, three dead core modules, and a plugin-order validator that validates nothing

- **Location:** `src/plugins/remark/plugin-order-validator.ts:1-400`
- **Scenario:** `clauses.ts`, `cross-references-ast.ts`, `field-tracking.ts`, `debug-ast.ts`, `core/processors/import-processor.ts`, `core/processors/date-processor.ts` and `core/pipeline/pipeline-builder.ts` have no importer in `src`. The processors still warn "will be removed in v4.0.0" (package is 4.3.0) with a `github.com/yourrepo` URL. `pipeline-builder.ts` is documented as the "single source of truth for plugin ordering" (docs/architecture/03_processing_pipeline.md:159-217), but the order is hard-coded in `legal-markdown-processor.ts:431-517`. `PluginOrderValidator` runs only under `debug`, never throws, and returns `valid: true` for the production order although it runs a Phase 4 plugin before Phase 2 plugins; with `--no-imports` it reports a false missing capability. `DEAD-CODE-AUDIT.md` (root) is half-executed and stale. `src/core/index.ts:1-42` and `src/extensions/index.ts:13-26` advertise functions and LaTeX/RST converters that do not exist; `registerCustomHelper` is documented but not exported; `utils/functional.ts` `deepMerge` is exported, unused, and recurses into `__proto__`. Line range is nominal (whole file).
- **Recommended direction:** Delete the unwired modules and their tests, or wire one implementation and delete the other; remove the validator or make it enforce.

#### C72 (Medium, CONFIRMED): Fields are handled differently by node type: not substituted in link destinations, dropped with images in legal headers, and tracking spans break URLs and table cells

- **Location:** `src/plugins/remark/template-fields.ts:1018-1029`
- **Scenario:** Reproduced. In a paragraph `[go]({{url}})` is left as the literal `{{url}}` while the same field in text is substituted. In a legal header, `l. Head **{{name}}** and [{{name}}](https://x.com/{{name}}) ![{{name}}](i.png)` renders `# 1. Head __Acme__ and [Acme](https://x.com/Acme)`: the URL is substituted there (headers are rebuilt from a string) and the image is silently dropped. With `--enable-field-tracking` the header link becomes `https://x.com/<span class="legal-field ...">Acme</span>`, and a table cell whose value is `a|b` is emitted as `<span ...>a|b</span>` with the pipe unescaped, which adds a column; without tracking the same cell is correctly escaped as `a\|b`.
- **Recommended direction:** Decide per node type what substitution means (text, link URL, image, code) and apply it in one visitor; never emit tracking markup inside destinations; escape pipes inside spans in table cells.

### Affordance mismatches

#### C17 (High, CONFIRMED): An installed package never embeds its default CSS or highlight CSS; `--highlight` output is visually identical to the normal one

- **Location:** `src/extensions/generators/html-generator.ts:349-353`
- **Scenario:** `default.css` is looked up at `cwd/<paths.styles>/default.css` (default `.`). The highlight CSS path falls back to `cwd/src/styles/highlight.css` under ESM (`src/cli/service.ts:63-72`; hard-coded in `src/index.ts:124,159,195,209,393,438`), and the package is `"type": "module"`. Reproduced with built `dist`: `node dist/cli/index.js c.md --html --highlight` from any directory produces an empty `<style>` block and no `.missing-value {` rule; `generateHtml(doc, {includeHighlighting: true})` returns 617 bytes with spans but no CSS, no warning. Even from the repo root `default.css` is not loaded. Contradicts docs/output/html-generation.md:70,105 and README.md:284-287. `dist/styles` is built and shipped but unreachable.
- **Reachability:** Public: every CLI/API HTML, PDF and DOCX output outside a repo checkout.
- **Recommended direction:** Resolve packaged styles relative to the module (`import.meta.url`) or embed them as strings at build time; drop the `cwd/src/styles` fallbacks.
- **Acceptance check:** From an empty temp cwd, `legal-md x.md --html --highlight` produces HTML containing `font-family`, and the HIGHLIGHT file contains a `.imported-value` rule.

#### C28 (Medium, CONFIRMED): The directory of a relative output path is dropped for HTML/PDF/DOCX but honoured for Markdown; the output extension is ignored

- **Location:** `src/cli/service.ts:162-168`
- **Scenario:** `legal-md a.md out/sub/result.html --html` writes `./result.html` (reproduced), while `legal-md a.md out/sub/result.md` writes `out/sub/result.md`. A same-named file in the cwd is overwritten. `--stdin --docx ./output/sa.docx` (docs/output/docx-generation.md:34) writes `./sa.docx`. `legal-md in.md plain.pdf` (docs/advanced/best-practices.md:311) writes Markdown text into a `.pdf` file; `legal-md a.md out.pdf --html` writes `out.html`.
- **Recommended direction:** Resolve the positional output path the same way for every format, and either honour or reject its extension.

#### C29 (Medium, CONFIRMED): `legal-md ui` and `legal-md playground` are advertised in `--help` and the README but are not dispatched by the npm bin

- **Location:** `src/cli/index.ts:758-764`
- **Scenario:** The bin is `dist/cli/index.js`; the subcommand router is `src/cli/main.ts:15-29`, used only as the Bun binary entry. Reproduced with built dist: `node dist/cli/index.js ui` prints `File not found: ui`, exit 1; `playground` the same. README.md:174-182 says "If you installed from npm or Homebrew: ... `legal-md playground`". Even via `main.ts` under Node, `resolveWebDir` (`src/cli/playground/index.ts:41-55`) looks only at `dirname(process.execPath)/../dist/web` and `cwd/dist/web`, never relative to the package.
- **Recommended direction:** Point the bin at `dist/cli/main.js` and add a package-relative lookup, or remove the claims.

#### C33 (Medium, CONFIRMED): `force_commands` accepts and reports options that nothing consumes, and substituted values are split on spaces

- **Location:** `src/core/parsers/force-commands-parser.ts:236-289`
- **Scenario:** `force_commands: --html --output-name Contract_{{client}}.html` logs `Applied force commands: html, output, title` and writes `fc.html`; docs/cli_reference.md:481-486 promises `Contract_Acme_Corporation_20240101.pdf`. `--format legal` is accepted but `format-generator.ts:567` maps anything other than Letter to A4 while DOCX honours Legal, so `--pdf --docx` yields different page sizes. `--title {{title}}` with "My Contract" yields "My" (split before tokenising, `:129-145`). Helpers and `{{#if}}` inside `force_commands` (docs/features/force-commands.md:67-127) are not resolved. The CLI honours four key aliases including bare `commands:`; the processor honours only `force_commands`. `PROTECTED_COMMANDS` (`:72-83`) can never match the camelCase keys the parser emits. Force commands are parsed up to three times per run.
- **Recommended direction:** Parse once into a typed result; reject unknown or unconsumed options loudly; tokenise before substituting.

#### C35 (Medium, CONFIRMED): `--archive-source` with no directory removes the source file and archives into its own directory

- **Location:** `src/utils/archive-manager.ts:211-263`
- **Scenario:** `paths.archive` defaults to `.` (`src/config/schema.ts:60`). Reproduced: `legal-md st.md out.md --archive-source` leaves `out.md`, `st.ORIGINAL.md`, `st.PROCESSED.md`; `st.md` is gone. An unchanged file `p.md` is renamed in place to `p_1.md`. Any script that re-runs on `*.md` loses its inputs (content survives in the ORIGINAL copy). docs/cli_reference.md:332 says the default is `processed`; docs/architecture/13_security.md:35-36 says the tool "never deletes source files". Any file with frontmatter always gets two copies, so the documented single-file "static document" case (docs/features/smart-archiving.md:98-121) cannot occur. Cross-filesystem `renameSync` (EXDEV) would downgrade to a warning with exit 0 (PLAUSIBLE part).
- **Recommended direction:** Default to `./processed` as documented, refuse when the archive directory equals the source directory, and fall back to copy plus unlink on EXDEV.

#### C45 (Medium, CONFIRMED): `@import file.md#Section` silently imports the whole file when the section is not found; `@include` is an undocumented second include mechanism

- **Location:** `src/plugins/remark/imports.ts:636-688`
- **Scenario:** `@import sub/part.md#Nope` inlines every section with no warning. The section is captured with `#([^\s]+)`, so a multi-word heading can never be selected and falls into the same fallback (by inspection). Separately `remarkMixins` (`mixins.ts:141-345`) implements `@include name`, which reads `<basePath>/<name>.md`, inlines it as escaped text, and expands a self-including file 10 times; the docs never mention it and the registry describes the plugin as `{{variable}}` substitution. Import `timeoutMs` is checked once before the merge and bounds nothing.
- **Recommended direction:** Error on an unknown section, support quoted section names, and delete or document `@include`.

#### C46 (Medium, CONFIRMED): There is no working way to show literal template syntax: fields are substituted inside code, and the `\{{...}}` escape leaks a placeholder

- **Location:** `src/extensions/remark/legal-markdown-processor.ts:804-813`
- **Scenario:** A fenced block containing `code {{name}} [x]{name}` renders `code Bob x`; inline `` `{{name}}` `` renders `` `Bob` ``; with tracking a raw `<span>` lands inside backticks. `\{{name}}` renders `**LMESC_0**`, because remark-stringify has already turned the `__LMESC_0__` placeholder into strong emphasis before the restore loop runs. docs/processing/remark-processing.md:85-108 and docs/processing/field-tracking.md:355-358 claim code is skipped. The restore also uses `String.replace` with the raw template as replacement, so `$&` sequences in escaped content are interpreted.
- **Recommended direction:** Use a placeholder that survives Markdown round-tripping, restore with a function replacer, and skip code nodes in every substitution pass.

#### C55 (Medium, CONFIRMED): The browser bundle fails on any `@import` with an internal error, and the shipped `standalone.html` cannot work

- **Location:** `vite.config.ts:83`
- **Scenario:** `l. Hi\n\n@import clauses/a.md` in the playground gives "Legal Markdown processing failed: define_process_default.cwd is not a function"; the purpose-written shim message is never reached, and the UI has no "No imports" switch although the option exists. `src/web/standalone.html:254` loads `./legal-markdown.umd.min.js` (only an ES build exists), `:326` calls `LegalMarkdown.processLegalMarkdownWithRemark` (not exported) and `:336` assigns the result object to `textContent`; `scripts/build-packages.cjs:48-95` ships it as the recommended entry of the release web zip. `package.json` `unpkg`/`jsdelivr` point at the ES module while `browser-modern.ts:78-82` claims UMD/script-tag use. `browser-modern.ts:50-52` claims "full feature parity with the CLI".
- **Recommended direction:** Give the bundle a real `process.cwd`, raise the intended error for imports, expose `noImports`, and delete or rebuild `standalone.html` and the UMD claims.

### Missing functionality

#### C34 (Medium, CONFIRMED): Metadata export failures are invisible, and exports leak internal keys

- **Location:** `src/extensions/remark/legal-markdown-processor.ts:867-891`
- **Scenario:** `legal-md a.md --export-json -o /nonexistent-dir-xyz/m.json --stdout` exits 0 with no file and no message: the failure goes to `result.warnings`, which the CLI never prints (and the exporter itself only `logger.error`s, `metadata-exporter.ts:200-218`). Exports contain `_field_mappings: {}`, `_cross_references: []` and `force_commands`; dates export as `2025-01-15T00:00:00.000Z`. `-o ./metadata` creates a directory, `-o metadata.yaml` a file; a YAML export with a file-like path writes that path while JSON goes to `dirname/metadata.json`.
- **Recommended direction:** Fail the command when a requested export cannot be written; print `result.warnings`; filter `_`-prefixed and control keys.

#### C39 (Medium, CONFIRMED): A missing operand prints `NaN` as a "filled" field, while a missing date or mistyped argument aborts the whole document

- **Location:** `src/extensions/helpers/math-helpers.ts:37-173`
- **Scenario:** `{{multiply missing_field 2}}` renders `NaN`, exit 0; with tracking it becomes `<span class="legal-field highlight" data-field="missing_field">NaN</span>`, not `missing-value`. `multiply("1,000",2)` is NaN because math helpers use `Number()` while formatting helpers strip commas. In the other direction, `{{formatDate signing_date "MMMM D, YYYY"}}` with the field absent gives `Legal Markdown processing failed: Invalid date: undefined`, exit 1, with no field name or line, where a plain `{{signing_date}}` degrades to a marker; `{{pluralize count "day"}}` gives `word.replace is not a function` (wrapper parameter order is reversed relative to the implementation). `default amount "N/A"` with `amount: 0` gives `N/A`.
- **Recommended direction:** One policy for missing or invalid helper input: emit a missing-value marker plus a warning that names helper and field.

#### C49 (Medium, PLAUSIBLE): PDF backend resolution never falls back, auto-installs Chrome at runtime, and the spawned backends have no timeout

- **Location:** `src/extensions/generators/pdf-connectors/resolver.ts:36-46`
- **Scenario:** `PuppeteerConnector.isAvailable()` only checks that the module imports, so `auto` picks it with no browser present; `ensureChrome()` then runs `npx puppeteer browsers install chrome` with `stdio: 'inherit'` (which can pollute `--stdout`) for up to 5 minutes, and on failure there is no fallback to system-chrome or weasyprint. system-chrome and weasyprint spawns have no timeout, and Chrome exit code 0 is trusted without checking the output file. Every launch uses `--no-sandbox --single-process` and renders document-supplied HTML and scripts from a `file://` origin (`pdf-generator.ts:374-381`). Not reproduced end to end because Chrome is present on the audit machine; the auto-install branch was observed firing from a unit test. An explicit `--pdf-connector weasyprint` without weasyprint reports "Install with: npm install puppeteer".
- **Recommended direction:** Probe for a launchable browser, fall through the chain, add timeouts, make installation explicit, and drop `--no-sandbox` where the platform allows.

#### C50 (Medium, CONFIRMED): A `--css` file that cannot be read is ignored silently, and `logging.level` never takes effect

- **Location:** `src/extensions/generators/html-generator.ts:310-319`
- **Scenario:** `legal-md a.md --html --css nonexistent.css` exits 0 with "Files generated successfully!" and an empty `<style>`; the default CSS is suppressed as well (`:237`). `LOG_LEVEL=warn` prints no warning because the level is captured once at module import from defaults (`src/utils/logger.ts:54`) and `setLogLevel` has no caller. Relative `--css` paths resolve against `paths.styles`, not the cwd or the document, so a force-command `--css my.css` beside the document is not applied.
- **Recommended direction:** Throw on an explicitly requested CSS file that cannot be read; read the log level per call.

### Boundary and safety

#### C1 (Critical, CONFIRMED): Document frontmatter alone can write a metadata dump to any path, overwriting existing files

- **Location:** `src/core/exporters/metadata-exporter.ts:90-148`
- **Scenario:** Source: frontmatter of the document being processed (`force_commands: --export-yaml` plus `meta-yaml-output: ../victim/existing.yaml`, or an absolute `meta-json-output`). Boundary: none; `force-commands-parser.ts:408-422` turns export on, and the `..`/absolute check that exists for `css`/`outputPath` (`:330-338`) is not applied to `meta-*` keys. Sink: `path.resolve` then `fs.writeFileSync`. Reproduced: `legal-md f2.md --stdout` with no export flag logged `Applied force commands: exportYaml` and replaced `../victim/existing.yaml` (`precious: data`) with the YAML dump of the frontmatter; exit 0. File content is author-chosen keys and values, so `package.json` or `.vscode/tasks.json` are feasible targets when someone runs a template they received.
- **Reachability:** Public: CLI and `processLegalMarkdown` on any document.
- **Recommended direction:** Confine `meta-*` output paths to the output directory (reject absolute paths and `..`), and do not let a document enable export unless the caller asked for it.
- **Acceptance check:** Processing a document with `force_commands: --export-yaml` and `meta-yaml-output: ../victim/existing.yaml` leaves `../victim/existing.yaml` byte-identical and creates no file outside the output directory.

#### C14 (High, CONFIRMED): Prototype pollution from an imported file's frontmatter via `unflattenObject`

- **Location:** `src/core/utils/object-flattener.ts:277-298`
- **Scenario:** Source: YAML key in an imported partial such as `"z.__proto__.exportMetadata": true`. Boundary: the reserved-field filter checks only top-level key names (`reserved-fields-filter.ts:143-151`). Sink: `current = current['__proto__']` then assignment, reached from `frontmatter-merger.ts:296` / `imports.ts:575`. Reproduced: after processing a document importing that partial, `({}).exportMetadata === true`; a second, unrelated `processLegalMarkdown` call in the same process then wrote `/abs/victim/via-import.json`. The single-file CLI run did not write because it passes explicit own properties; library, batch and server use are exposed. Note the pollution happens even though the merge result itself is discarded (see the merge finding).
- **Reachability:** Public API in any long-lived or multi-document process.
- **Recommended direction:** Reject `__proto__`/`constructor`/`prototype` path segments and build with `Object.create(null)`.
- **Acceptance check:** After merging `{"a.__proto__.p2": 1}`, `({}).p2 === undefined`.

#### C15 (High, CONFIRMED): `@import` reads any absolute or `..` path while the security docs mark path traversal as "Implemented"

- **Location:** `src/plugins/remark/imports.ts:445-460`
- **Scenario:** Source: template text. Boundary: none (`path.resolve(basePath, filePath)` then `readFileSync`; no allow-list, extension or size check). Sink: the generated document. Reproduced: `@import /etc/hosts` and `@import ../outside/secret.md` are inlined, exit 0. `docs/reference/security.md:74-78,100-106` claims "Path validation and allowed directory restrictions ✅ Implemented" and documents `--strict-security`, `--restrict-paths`, `--no-absolute-paths`, `--validate-imports`, `LEGAL_MD_ALLOWED_PATHS`, `SecureFileSystem`, `ImportValidator`; none exist in `src/` (`legal-md x.md --strict-security` gives `unknown option`). `docs/cli_reference.md:502-503` repeats the claim. An operator who runs third-party templates on the strength of that matrix lets a template exfiltrate any readable file into its output.
- **Reachability:** Public: CLI and API.
- **Recommended direction:** Confine imports to `basePath` by default with an explicit opt-out, and rewrite security.md to describe what is enforced (YAML limits, import depth 10).
- **Acceptance check:** A document containing `@import /etc/hosts` exits non-zero or leaves the directive with a warning, and every flag and env var named in security.md either works or is removed.

#### C16 (High, CONFIRMED): Every frontmatter scalar is written unescaped into `<meta>` tags and `<title>`: silent disclosure and HTML injection

- **Location:** `src/extensions/generators/html-generator.ts:357-370`
- **Scenario:** Disclosure: `internal_note: "DO NOT SHARE: max price 900k"` and `discount_floor: 0.35` appear verbatim in the `<head>` of the HTML sent to a counterparty although never referenced in the body; the same HTML feeds PDF and DOCX. Injection chain: frontmatter value or `--title` -> no escaping -> `<head>`. Reproduced: `note: "\"><script>alert(9)</script>"` yields a live `<script>` element; a title containing `</title><script>` does the same. Body field values are escaped correctly, and `wrapHtmlDocument` escapes the title, so this generator is the outlier. `docs/reference/security.md:104` marks XSS "✅ Implemented". Raw `<script>` in the body and `javascript:` links also pass through.
- **Reachability:** Public: every `--html`/`--pdf`/`--docx` run and `generateHtml`.
- **Recommended direction:** Emit an allow-list (title, author, description), attribute-escape names and values, escape the title, and state the raw-HTML policy in the docs.
- **Acceptance check:** Generated HTML contains no `internal_note`, and a value containing `"` or `<` round-trips escaped with no `<script>` element in `<head>`.

#### C22 (High, CONFIRMED): `postinstall` runs `apt-get install` as root on Linux and force-downloads Chrome on macOS, with all failures swallowed

- **Location:** `scripts/postinstall.cjs:89-241`
- **Scenario:** Traced, not executed (it mutates the system). Linux as root (Docker/CI images): any `npm install` of the package runs `apt-get update` then `apt-get install -y` of 37 packages (`:138-140`), each with a 120 s timeout followed by SIGTERM, which can kill dpkg mid-transaction. macOS with `puppeteer` nested under the package (global install or repo `npm install`): unconditional `npx puppeteer browsers install chrome` into `~/.cache/puppeteer-global` (`:200`, "Always force download"), up to 10 minutes on every install. `package.json:25` appends `|| true` and the script ends with `process.exit(0)`. `files` ships `scripts/`, so this runs for every consumer. The same auto-install exists at runtime in `pdf-generator.ts:538-622` (see the test finding where a unit test triggered a 330 MB download).
- **Reachability:** Public: every install.
- **Recommended direction:** Remove system mutation from install and from implicit runtime paths; move it to an explicit `legal-md setup-pdf` style command and print guidance otherwise.
- **Acceptance check:** `grep -c "apt-get" scripts/postinstall.cjs` is 0 and `npm i -g` on macOS with Chrome present makes no network download.

#### C47 (Medium, CONFIRMED): HTML output is a nested document, fenced code is emitted unescaped, and the "normal" file under `--highlight` still carries review markup

- **Location:** `src/extensions/generators/html-generator.ts:95-102`
- **Scenario:** Every output contains `<body><html><head></head><body>...</body></html></body>` (`cheerio.load` wraps a full document that is pasted into the body, `:218,234`). A fenced `html` block containing `<script>` is output as live markup inside `<pre><code>`; inline code is escaped. `d.html` and `d.HIGHLIGHT.html` both contain `<span class="legal-field missing-value" data-field="nope">{{nope}}</span>`; `includeHighlighting` only toggles CSS (`format-generator.ts:390-419`), so the clean deliverable exposes field names. The generator also calls `marked.setOptions` on the global singleton on every construction, leaking into a host application's own `marked` use. The CLI sets `<title>` to the file basename and ignores frontmatter `title`.
- **Recommended direction:** Load fragments, escape code, strip tracking spans from the normal variant, and use a private `Marked` instance.

#### C48 (Medium, CONFIRMED): DOCX image handling embeds any local file and fetches any URL; the built-in stylesheet makes DOCX generation call placehold.co

- **Location:** `src/extensions/generators/docx/html-to-docx.ts:340-374`
- **Scenario:** Source: Markdown image or raw `<img>` in a document or import. Sink: `fs.readFile` of any absolute or `../` path, or `fetch(url)`, written to `word/media/*.png` with no type or size check. Reproduced: `![x](/abs/secret.txt)` then `unzip -p img2.docx word/media/....png` prints the file's contents. `![y](http://169.254.169.254/latest/meta-data/)` issues the request; a fetch rejection aborts the whole conversion while a missing local file is swallowed; no timeout. Separately `src/styles/default.css:33` sets `--logo-filename: https://placehold.co/120x40/...`, and a traced run of `legal-md nov.md --docx` logged a fetch to that host (`docx-generator.ts:140-177`), so default DOCX generation makes a third-party request. DOCX conversion also flattens `<sup>`/`<sub>` (`10<sup>6</sup>` reads "106"), checkbox state and multi-paragraph list items.
- **Recommended direction:** Restrict images to `basePath`, sniff type, cap size, add a timeout, make remote fetch opt-in, and remove the placeholder logo from the default stylesheet.

#### C51 (Medium, CONFIRMED): A 556-byte frontmatter with 90 nested aliases hangs the CLI

- **Location:** `src/core/parsers/yaml-parser.ts:237-258`
- **Scenario:** Nine levels of ten references to the previous anchor stay under the 100-alias limit; the CLI was killed after more than 20 s. The hang was reproduced; the mechanism is PLAUSIBLE: `getYamlDepth` walks the alias DAG as a tree (about 10^9 visits) with no memo and compares to `MAX_YAML_DEPTH` only afterwards.
- **Recommended direction:** Memoise visited nodes, bail as soon as depth exceeds the maximum, or count expanded nodes.

#### C53 (Medium, CONFIRMED): The playground preview runs document-supplied script with full access to the playground origin

- **Location:** `src/web/src/components/PreviewPanel.tsx:83-96`
- **Scenario:** Source: Markdown pasted or uploaded. Boundary: none (raw HTML passes through). Sink: `<iframe srcDoc sandbox="allow-same-origin allow-scripts">`. Reproduced in Chrome: with `localStorage.secret='origin-token'`, the document `l. Hi\n\n<img src=x onerror="parent.document.title='PWNED:'+parent.localStorage.getItem('secret')">` changed the parent title to `PWNED:origin-token`. `printDocument` (`useLegalMarkdown.ts:112-132`) writes the same HTML into a same-origin popup. The code comment justifying `allow-same-origin` is wrong on both counts. Delivered self-XSS only (no URL-driven loading); the hosted origin is shared with other petalo GitHub Pages sites.
- **Recommended direction:** Use `sandbox="allow-scripts"` without `allow-same-origin` (or no scripts at all) and print through a sandboxed frame.

#### C69 (High, CONFIRMED): Values rendered through helpers or loops are re-interpreted by later stages: a data value can trigger a file import, a second template expansion, a cross-reference or live Markdown

- **Location:** `src/core/pipeline/string-transformations.ts:215-222`
- **Scenario:** Handlebars output in Phase 2 is plain text that is then parsed and processed by every remark plugin, whereas a root-level `{{var}}` is substituted later as an escaped AST text node. Reproduced with frontmatter `note: "@import inc.md"`, `a: "{{b}}"`, `b: SECRET`, `br: "[x](http://evil)"`, `name: "Smith & *Sons*"`: a line containing only `{{trim note}}` outputs the contents of `inc.md`; `{{trim a}}` and `{{this}}` inside `{{#each}}` output `SECRET` while root `{{a}}` outputs `{{b}}`; `{{trim br}}` yields a live link while root yields escaped text; `{{trim name}}` yields emphasis while root yields `\*Sons\*`; a value `|pay|` resolves as a cross-reference on both paths. Security chain: source is a data value (frontmatter, or data merged from elsewhere); boundary is absent on the helper/loop path; sink is `remarkImports` with unconfined paths (see the import-confinement finding), so a value of `@import /etc/hosts` printed through any helper or loop inlines that file. The same value therefore renders up to three different ways depending on how it is referenced, and processing is not idempotent.
- **Reachability:** Public: any template that prints a value through a helper or inside `{{#each}}`.
- **Recommended direction:** Substitute all values at one stage with one escaping rule (as inert AST text), or escape Handlebars output for Markdown and directive syntax before it re-enters the pipeline.
- **Acceptance check:** With `note: "@import inc.md"`, a line `{{trim note}}` outputs the literal text `@import inc.md`; `{{trim a}}` with `a: "{{b}}"` outputs `{{b}}`.

### Documentation

#### C23 (High, CONFIRMED): The shipped `llms.txt` and most feature docs teach helper syntax that aborts the whole document

- **Location:** `src/extensions/template-loops.ts:593-600`
- **Scenario:** `llms.txt:27` (printed by `--llms-txt` for AI agents, mirrored in `src/generated/llms-txt.ts`) recommends `{{formatCurrency(amount, currency)}}`. Reproduced: that expression gives `Legal Markdown processing failed: Legacy template syntax detected`, exit 1. The same function-call or ternary forms are pervasive in docs/features/mixins-variables.md, cross-references.md:249-289, yaml-frontmatter.md:93-385, force-commands.md:53-106, docs/cli_reference.md:481 and `force-commands-parser.ts:22`. docs/handlebars-migration.md:166 says the form "still works" while `:6-9,483` says it throws; docs/advanced/error-handling.md says helper errors degrade gracefully. The detector also scans code spans, so a document that merely shows the old syntax in backticks fails.
- **Reachability:** Public: the first syntax an agent or reader copies.
- **Recommended direction:** Regenerate llms.txt and rewrite the examples in Handlebars form; add a CI job that runs every fenced example through the CLI; exclude code spans from the legacy detector.
- **Acceptance check:** A doc-example extractor that pipes every fenced Legal Markdown example in llms.txt and docs/features through the CLI exits 0 in CI.

#### C44 (Medium, CONFIRMED): Documented header features do not work: levels 7-9, `legal-header-level-N` classes, frontmatter `no-indent`/`no-reset`/`level-indent`, `l2.` syntax, alpha labels past 26

- **Location:** `src/plugins/remark/headers.ts:267-310`
- **Scenario:** `lllllll. Seven deep` renders `#######             1. Seven deep`, which is not a Markdown heading (HTML shows it as `<h6>`). `legal-md contract.md --html` contains zero `legal-header` classes because `hProperties` are set on the AST but HTML is generated from stringified Markdown (docs/output/css-classes.md:21-62 documents them). `no-indent: true`, `no-reset: true` and `level-indent` in frontmatter (docs/features/headers-numbering.md:233-242, docs/advanced/custom-headers.md) are never read. `l2. Alt syntax` stays a plain paragraph. `level-one: "(%c)"` with 28 headers renders `({)` and `(|)` after `(z)` (`:655-675`). README.md:135-139 shows `## 2.1. Payment`; the actual default output is `##   1. Payment`.
- **Recommended direction:** Cap and document the real limits, carry header classes through to HTML, and either read the frontmatter keys or remove them from the docs.

#### C59 (Medium, CONFIRMED): Large parts of the docs describe flags, exit codes, config files, APIs and converters that do not exist

- **Location:** `docs/reference/troubleshooting.md:35-699`
- **Scenario:** docs/reference/troubleshooting.md uses 68 distinct CLI flags absent from `--help` (`--validate`, `--health-check`, `--diagnostics`, `--base-path`, ...); `legal-md --diagnostics` gives `unknown option`. Another 27 nonexistent flags appear across docs/features, docs/advanced and docs/processing. docs/cli_reference.md:744-756 documents exit codes 2-6; every failure exits 1. docs/getting_started.md:296-337 documents `~/.legalmd` and `legal-markdown.config.js`, neither of which is searched, and `:339-378` claims `.rst`/`.tex` conversion (`in.tex` passes through raw). docs/advanced/error-handling.md documents `continueOnError`, `result.errors`, `YAML_PARSE_ERROR` and others with zero occurrences in `src`; unknown options are silently ignored, which hides the mismatch. `processLegalMarkdownWithRemark` (18 mentions in 8 docs) and `processAndGenerateFormats` do not exist; docs/output/field-highlighting.md:177-230 documents a `fieldReport` shape on which its own example throws. docs/getting_started.md header examples were reflowed onto one line and render as a single run-on heading. docs/development states Node 16, Jest and scripts that do not exist.
- **Recommended direction:** Delete or regenerate these pages from `--help` and the exported types, and add a CI check that every documented flag, export and example exists and runs.

### Developer experience

#### C20 (High, CONFIRMED): The built ESM entry and its type declarations re-export an empty module, dropping 7 runtime exports and breaking consumer typechecks

- **Location:** `scripts/fix-esm-imports.js:37-76`
- **Scenario:** The fixup rewrites `'./types'` to `./types/index.js` because `dist/types/` is a directory, but TypeScript resolved the import to `src/types.ts`; `src/types/index.ts` is a 0-byte file. After `npm run build:ts` (exit 0): `import('./dist/index.js')` gives `typeof asMarkdown === 'undefined'` (CJS has 174 keys, ESM 167; missing `asHtml, asMarkdown, asPlainText, isHtml, isMarkdown, toHtml, toMarkdown`), and a consumer compiling with `--module nodenext --strict --skipLibCheck` gets `TS2459: 'LegalMarkdownOptions' ... is not exported` and `TS2305` for `YamlValue`; without `skipLibCheck`, `TS2306: dist/types/index.d.ts is not a module`. CI's `publint`/`attw` step does not catch it. Verified on a local build of this snapshot; the published tarball was not inspected.
- **Reachability:** Public: the package's main entry and types.
- **Recommended direction:** Delete `src/types/index.ts` or make it re-export `../types`; replace regex rewriting with explicit `.js` specifiers under `moduleResolution: nodenext`; add a consumer type-smoke test.
- **Acceptance check:** After `npm run build`, `node -e "import('./dist/index.js').then(m=>process.exit(typeof m.asMarkdown==='function'?0:1))"` exits 0 and a consumer file importing `LegalMarkdownOptions, YamlValue, asMarkdown` typechecks.

#### C21 (High, CONFIRMED): The `require` export is a single CJS shim over ESM files, and `engines >=18` is below what the dependencies and that shim need

- **Location:** `scripts/fix-build-extensions.js:76-98`
- **Scenario:** Only `dist/index.cjs` is kept; it does `require("./extensions/generators/html-generator")`, which resolves to ESM `.js` under `"type": "module"`. `node --no-experimental-require-module -e "require('./dist/index.cjs')"` fails with `ERR_REQUIRE_ESM`; it works only where `require(esm)` is on by default (Node >= 20.19 / 22.12). `package.json:204` says `>=18.0.0` while commander 14, marked 17 and cheerio 1.2 need >= 20 and `@inquirer/prompts` 8 needs `^20.12 || ^22.13 || >=23.5`. CI runs Node 20 and 22 latest only and never calls `require()`. A real Node 18/20.18 run was not possible here (only v24.21.0 available), so the failure was demonstrated with the flag.
- **Reachability:** Public: `exports.require` and the install-time engine check.
- **Recommended direction:** Ship a real CJS tree or drop the `require` condition; set `engines` to the true floor; add a `require()` smoke test.
- **Acceptance check:** `node --no-experimental-require-module -e "require('./dist/index.cjs')"` exits 0 (or the `require` export is removed) and `engines.node` satisfies every production dependency.

#### C57 (Medium, CONFIRMED): Release assets depend on a second workflow that may never fire; the `curl | sh` installer has no integrity check

- **Location:** `.github/workflows/release.yml:78-221`
- **Scenario:** File-read evidence; behaviour needs repo secrets (that part is BLOCKED). `upload-packages` (zips, macOS binaries, `install.sh`, Homebrew tap) runs only on `release: created`, and the release is created by semantic-release with `secrets.RELEASE_TOKEN || secrets.GITHUB_TOKEN`; with the fallback token no workflow is triggered and nothing fails, so the README install paths (README.md:58-71) go stale silently. The release job does not depend on CI and skips typecheck, lint, publint and attw. The released binaries are cross-compiled with bun and never executed by any test. `scripts/install.sh:26-33` downloads to the fixed path `/tmp/legal-md` with no checksum and `mv`s into `/usr/local/bin` without checking writability. `id-token: write` is granted with no provenance configured. The release builds three times, and the zips reference a missing `README-WEB.md` and ship a `package.json` whose bin and postinstall point at `scripts/` not in the zip.
- **Recommended direction:** Run uploads in the same workflow after semantic-release, gate release on CI, smoke-test the binaries, publish and verify SHA256, and use `mktemp`.

#### C58 (Medium, CONFIRMED): Library consumers install the playground UI stack and `tsx`; `.env` is documented but never loaded

- **Location:** `package.json:126-156`
- **Scenario:** `dependencies` include react, react-dom, radix-ui, lucide-react, next-themes, sonner, react-resizable-panels, tailwind-merge, clsx, class-variance-authority (used only in `src/web`, pre-bundled into `dist/web`), plus `tsx` and `@types/js-beautify`; `knip.config.ts:17-25` suppresses the warnings. `.env.example:3-6` says "Copy to .env", but only `scripts/build-paths.js` parses it at build time: with `LEGAL_MD_PDF_CONNECTOR=weasyprint` in `.env`, `legal-md config` shows `pdf.connector auto (default)`; exported in the shell it shows `weasyprint (set)`.
- **Recommended direction:** Move UI and dev packages to devDependencies; load `.env` in the CLI or fix the file's instructions.

#### C65 (Low, CONFIRMED): A normal build dirties the working tree, and `build:binary` restores a tracked file with `git checkout`

- **Location:** `scripts/generate-llms-module.cjs:16`
- **Scenario:** `npm run build` rewrites the tracked `src/generated/llms-txt.ts` unformatted (observed: the scratch copy differed from HEAD after a build), so `format:check` fails if run after building. `build:binary*` (`package.json:44-46`) overwrites the tracked `src/cli/playground/embedded-assets.ts` with 4.4 MB of base64 and restores it with `git checkout`, which is skipped if `bun build` fails, fails with exit 128 outside a git tree, and discards any uncommitted edit to that file. `build:ts` runs `build:esm` twice because `fix-build-extensions` overwrites `dist/index.d.ts`. `fix-esm-imports.js` rewrites specifiers inside comments and strings and swallows per-file errors.
- **Recommended direction:** Generate into ignored paths and format generated output; restore in a `finally`.

#### C66 (Low, CONFIRMED): CI and repository hygiene gaps

- **Location:** `.github/workflows/ci.yml:106-110`
- **Scenario:** `audit-ci ... || echo` can never fail (the preceding `npm audit --audit-level high --omit=dev` does gate). `package-lock.json:3` says 4.0.0 while `package.json` says 4.3.0. `npm run lint` covers `src/**/*.ts` only, so `.tsx` and all scripts are unlinted; knip is not in CI. `.gitignore` patterns such as `*temp*/`, `*tmp*`, `*-output.md`, `metadata.json` leave 32 tracked-but-ignored files and silently drop new `templates/` directories. tsconfig/vitest aliases `@plugins` and `@lib` point at paths that do not exist. `src/core/index.ts:49-55` re-exports interfaces as values, so `tsx`/bun/esbuild cannot import `src/index.ts` (`does not provide an export named 'FieldState'`). The matrix is ubuntu with Node 20 and 22 only.
- **Recommended direction:** Make each check able to fail, add `export type`, and tighten the ignore patterns.

### Test-suite confidence

#### C24 (High, CONFIRMED): All CLI-level tests execute `dist/`, never `src/`: the suite is red on a clean checkout and green against stale builds

- **Location:** `tests/utils/cli-paths.ts:25-30`
- **Scenario:** Clean snapshot, `npm ci && npx vitest run` with no build: `7 failed | 170 passed | 1 skipped` files, `125 failed | 3355 passed | 12 skipped` tests, almost all `Cannot find module .../dist/cli/index.js`. Stale-dist false green: changing the final `process.exit(1)` in `src/cli/index.ts:734-736` to `exit(0)` produced no new failure until `npm run build:esm` was run, after which four tests fail. A developer editing `src/cli/*` and running `npm test` or the pre-commit `test:staged` validates the previous build.
- **Reachability:** Developer and CI workflow.
- **Recommended direction:** Spawn the CLI through `tsx src/cli/index.ts`, or add a globalSetup that builds or fails fast when dist is missing or older than src.
- **Acceptance check:** With the exit-code mutation applied and no manual build, `npx vitest run tests/e2e` fails; `rm -rf dist && npx vitest run` passes or fails with one explicit "build first" error.

#### C25 (High, CONFIRMED): With `bun` on PATH, running the tests rebuilds the binary, rewrites tracked sources and runs `git checkout` on one of them

- **Location:** `tests/e2e/cli-target-command.ts:19-52`
- **Scenario:** `resolveBinaryCommand()` runs at module load of two e2e files and shells `npm run -s build:binary`, which chains `build:llms-module`, `build:web`, `build:embed-web`, `bun build --compile` and `git checkout src/cli/playground/embedded-assets.ts` (`package.json:44`). Reproduced in a scratch copy: after `npx vitest run`, `src/generated/llms-txt.ts` and `src/cli/playground/embedded-assets.ts` differ from the snapshot, and `src/web/public/legal-markdown-browser.js` plus a 109 MB `dist/bin/legal-md` appear. Errors are swallowed (`:29-31`). In a real checkout the trailing `git checkout` would discard an uncommitted edit to `embedded-assets.ts` (inferred from the script; the copy was not a git repo). Without bun the "binary" target silently aliases to the node CLI (`:47-51`), which is what CI runs.
- **Reachability:** Developer workflow on any machine with bun installed.
- **Recommended direction:** Tests must not build: take a prebuilt binary from an env var or skip `[binary]` targets visibly; restore generated files in a `finally`, not with `git checkout`.
- **Acceptance check:** On a clean checkout with bun installed, `npm run build && npx vitest run tests/e2e && git status --porcelain` prints nothing.

#### C26 (High, CONFIRMED): A unit test triggers a real `npx puppeteer browsers install chrome` into the user's home directory

- **Location:** `tests/unit/extensions/generators/pdf-generator.test.ts:428-442`
- **Scenario:** The test mocks `fs`, `fs/promises` and `puppeteer` but not `child_process`, and forces `existsSync` to false, so `ensureChrome()` (`src/extensions/generators/pdf-generator.ts:538-580`) reaches the real `spawn`. Observed during this audit: the first full run downloaded 330 MB (chrome 145.0.7632.77) into `~/.cache/puppeteer-global` and the test went red with `Test timed out in 30000ms`; later runs are green because the cache exists. A unit test therefore needs network, writes to `$HOME`, and fails on first run or offline.
- **Reachability:** Developer and CI workflow.
- **Recommended direction:** Mock `child_process.spawn` in that file; make `ensureChrome` injectable or opt-in.
- **Acceptance check:** `rm -rf ~/.cache/puppeteer-global && npx vitest run tests/unit/extensions/generators/pdf-generator.test.ts` passes offline and does not create the directory.

#### C61 (Medium, CONFIRMED): Coverage thresholds and e2e gating overstate what is tested

- **Location:** `vitest.config.ts:16-33`
- **Scenario:** There is no `coverage.include`, so the 80/70/80/80 thresholds are computed only over files tests import: 47 tracked source files are absent from `lcov.info`, including `src/cli/index.ts`, `src/cli/main.ts`, all interactive prompts, `src/cli/utils/version.ts`, `src/browser-modern.ts` and the whole React UI; `src/config/index.ts` is at 10.2 %. `E2E_TESTS=1` set by the `test:e2e*` scripts is read nowhere. The `[binary]` e2e target aliases to the node CLI in CI (no bun), so "both targets expose identical flags" compares the CLI with itself. The weasyprint e2e tests are ungated and fail on a machine without weasyprint (2 failed of 3492 after a build). `tests/integration/pdf-content-verification.integration.test.ts:45` is `describe.skip` because `pdf-parse` was never installed, so no test reads PDF text; PDF tests assert size > 0. No test covers `config set`, `postinstall.cjs`, `require()` of the CJS entry, or the packed tarball; the Playwright suite is in no workflow. Locally built bun binary DOCX runs were erratic (1 s to more than 45 s; PLAUSIBLE product issue, not confirmed on release binaries).
- **Recommended direction:** Set `coverage.include: ['src/**/*.{ts,tsx}']` and re-baseline; add seams for "CLI from src", "installed tarball" and "compiled binary"; gate backend-dependent tests visibly.

#### C62 (Medium, CONFIRMED): Tests pin broken behaviour, and about 3,400 lines of tests exercise plugins that production never loads

- **Location:** `tests/integration/frontmatter-merge.integration.test.ts:214-235`
- **Scenario:** The frontmatter-merge test asserts the output contains `{{client.name}}` under the comment "Verify template substitution worked with merged metadata"; its "missing import" case (`:525-553`) asserts only that the directive text survives; `migration-equivalence.integration.test.ts:14-20` accepts the literal `US`. Eight test files (`tests/unit/plugins/remark/clauses*.ts`, `cross-references-ast*.ts`, `field-tracking*.ts`, `debug-ast.test.ts`) cover `clauses.ts`, `cross-references-ast.ts`, `field-tracking.ts` and `debug-ast.ts`, none of which is imported anywhere in `src`; the clause evaluator they pin is not the one the pipeline runs (see the optional-clause finding). All 13 source mutants tried on wired code were killed, so the unit layer is sound where it points at live code.
- **Recommended direction:** Add pipeline-level tests for each documented syntax through `processLegalMarkdown` or the CLI, and delete or rewire tests of unwired modules.

#### C67 (Low, CONFIRMED): Tautological, long-skipped and tree-polluting tests

- **Location:** `tests/integration/cross-platform.integration.test.ts:255-283`
- **Scenario:** `expect(true).toBe(true)` is the only meaningful assertion at six sites (this file `:273,283`, `header-indentation.unit.test.ts:212`, `noindent-integration.unit.test.ts:238`, and two "memory leak" tests that only loop); this file also prints that CI covers Windows, macOS and Node 18, which it does not. `paths-validation.integration.test.ts:181-214` passes whether the write succeeds or throws and leaves a stray `path/` directory in the repo root. 12 tests are skipped, none younger than about 13 months at the audit date, including three for the still-public `fieldPatterns` option ("don't work due to remark-parse"; its own documented example `'|(.+?)|'` throws). A test run leaves `metadata.json`, `.temp/`, `tests/tmp/`, `tests/output/` and fixed `/tmp/test-template-loops.pdf`. 38 files use `vi.mock` (`fs` wholesale 14 times) and several assert private state, so refactors break them without behaviour change. Golden mechanics themselves are sound.
- **Recommended direction:** Delete or fix the tautologies, resolve or remove the skipped tests and the `fieldPatterns` option, and write test artefacts under the per-run temp dir.

## 5. Design tensions

1. **Two template engines in sequence, with imports loaded between them.** Main-file templating runs as string transformations before the AST exists; imports are resolved inside the AST phase. Imported content therefore gets a weaker engine (C11), imported metadata arrives too late to be used (C10), code spans cannot be protected (C46), and the clause pre-pass duplicates an evaluator badly (C4). Alternative to weigh: resolve imports and merge metadata first as a pure text/metadata step, then run one template pass over the assembled document, then remark for structure only.
2. **Fail-open by default.** Missing imports, invalid YAML, unknown conditions, unreadable CSS, failed exports and unknown options all degrade to "produce something and exit 0". Alternative: a strict default for the CLI (non-zero exit plus a named cause) with an explicit `--lenient` flag, and a `warnings` array that the CLI always prints.
3. **The document is treated as both data and control plane.** Frontmatter can choose output formats, export paths, CSS and (in the interactive UI) skip confirmation, while imports read any path and metadata is published into output. The security docs describe a different, sandboxed product. Alternative: define the trust model in one place, make document-driven side effects opt-in (`--allow-force-commands`), and confine every document-supplied path to the document's directory.
4. **Global mutable state under an async public API.** The `fieldTracker` singleton, module-level tracking flags, global `marked` options, the config cache and the cwd-based temp file all assume one document per process, yet the API is async and the package's own helpers run calls concurrently. Alternative: a per-call context object passed through plugins and generators.
5. **Resources and options resolved ad hoc at each call site.** Styles are looked up through `process.cwd()` in six places; the CLI's two branches, the interactive service and the library wrappers each rebuild the options object by hand and drop different flags (C27, C17, C60). Alternative: one `resolveOptions(cli, config, document)` function and one module-relative asset resolver, used by every entry point.

## 6. Expectation gaps

- Expected a condition I cannot evaluate to keep the text or raise an error; found the clause silently deleted.
- Expected a missing import to stop the run; found exit 0 and a document fused into one line.
- Expected `--stdout` to write nothing to disk; found a file written to the output directory, then deleted, taking any existing file with it.
- Expected `|key|` to echo the number printed on the header; found an independently computed `Article N.`.
- Expected `--highlight` to look different; found identical rendering, because no CSS is embedded outside a repo checkout.
- Expected frontmatter to stay private unless referenced; found every scalar published as a `<meta>` tag.
- Expected `legal-md out/dir/file.html --html` to write there; found `./file.html`.
- Expected `legal-md --version` to print 4.3.0; found 0.1.0, or my own project's version.
- Expected `legal-md ui` / `legal-md playground` after `npm i -g`; found `File not found: ui`.
- Expected `config set` success to mean the value is active; found shadowed, mistyped or unknown keys accepted.
- Expected `processing.highlight: true` in config to act like `--highlight`; found no effect.
- Expected `catch (e) { if (e instanceof YamlParsingError) }` to work; found a plain `Error`.
- Expected `import { asMarkdown } from 'legal-markdown-js'` to work in ESM; found `undefined`.
- Expected `npm install` to install a library; found `apt-get` as root or a Chrome download.
- Expected `npm test` to work on a clean checkout and to test my edits; found 125 failures without a build, and stale-build results with one.
- Expected exit codes 2-6 and the flags in the troubleshooting guide; found exit 1 only; 68 of those flags do not exist.
- Expected `--archive-source` to copy into `processed/`; found the source renamed in place.
- Expected `{{formatDate d "US"}}` to print a date; found the string `US`.

## 7. What held up

- **YAML parsing safety:** js-yaml 4 default schema, no code-execution tags; the 1 MiB and depth caps fire even in lenient mode.
- **Handlebars isolation:** private `Handlebars.create()` instance, prototype access blocked, values HTML-escaped in body text and tracking spans; no `__proto__`/`constructor` leak found.
- **Child processes:** all `spawn`/`execFile` calls use argument arrays; no shell-injection path found in the weasyprint, Chrome or npx calls.
- **Force-command path checks** for `--css` and `--output-path` reject `..` and absolute paths; protected flags cannot be set from a document.
- **Circular-import detection** (realpath stack) and nested relative resolution work.
- **Playground static file serving** in `src/cli/playground/index.ts`: traversal attempts (`..`, `%2e%2e`, `..%2f`, `..%5c`) return 404.
- **Header numbering in `headers.ts`** matched configured formats (`%n`, `%l1.%n`, `%c`, `%A`, sub-level reset) for levels 1-6 and counts up to 26.
- **Core template behaviour:** `#if` with infix operators, `#each`/`#with`/`lookup`, `@index`/`@first`/`@last`, `../` scopes, 17 string helpers, `addMonths` end-of-month clamping, token date formats.
- **Golden suite mechanics** are sound (explicit `UPDATE_GOLDEN=1`, missing expectation throws), and all 13 mutants of wired code were killed.
- **Typecheck, lint, format check and build** are green on a clean checkout; logger output never goes to stdout; `[skip ci]` loop prevention is correct.
- **Smart-archive differing-content branch** writes both copies before removing the source.

## 8. Open questions

1. Is processing third-party or untrusted templates a supported use (CLI on received templates, or server-side)? This sets the severity of C1 and the Boundary findings, and decides whether docs/reference/security.md is a roadmap or a description.
2. Are bracket clauses meant to support expressions (docs and `clauses.ts` say yes), or flat keys only?
3. Is frontmatter merging from imports still a supported feature? It is dead end to end yet has three CLI flags and a docs page.
4. Should a missing import, invalid frontmatter or unreadable CSS be fatal by default?
5. Are YAML dates calendar dates (timezone-free)? What is the frontmatter `timezone` key meant to control?
6. Which cross-reference implementation is meant to survive, and are the `Article`/`Section` reference defaults deliberate (Ruby parity) even though header defaults are `%n.`?
7. Is concurrent library use supported? `processBatch` and `generatePdfVersions` imply yes.
8. Is CommonJS `require` support intended, and is Node 18 still supported?
9. Is the installed package meant to ship styled output by default, and is the placehold.co logo in `default.css` intentional?
10. Are `legal-md ui` and `legal-md playground` meant to work from npm, or Homebrew only? Are the Spanish zip packages and `standalone.html` still supported deliverables?
11. Is `RELEASE_TOKEN` set and valid, and do recent GitHub releases actually carry binaries and `install.sh`? Does the published 4.3.0 tarball show the ESM export loss (C20)?
12. What should `--no-mixins` mean, and is `@include` a feature or a leftover? Are header levels 7-9, custom `fieldPatterns` and `--output-name` supported or abandoned?
