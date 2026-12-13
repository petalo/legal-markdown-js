## [5.0.0-rc.4](https://github.com/petalo/legal-markdown-js/compare/v5.0.0-rc.3...v5.0.0-rc.4) (2026-12-13)

### ⚠ BREAKING CHANGES

* **ui:** legal-md ui no longer archives the source, exports
metadata, renames a Markdown output named as its source or offers debug
options; it is no longer experimental (T78).

### Features

* **cli:** add --no-force-commands and --no-highlight ([0bac8d4](https://github.com/petalo/legal-markdown-js/commit/0bac8d4056a023ee38ee735cbd8c7ef6c46ffbb2))
* **ui:** replace legal-md ui with an editable summary of a legal-md command ([6936c21](https://github.com/petalo/legal-markdown-js/commit/6936c2171baeb09920bb781fbe6d0b2b6ed2d7eb))

### Code Refactoring

* **cli:** build the program in program.ts without running it on import ([bcb5c8c](https://github.com/petalo/legal-markdown-js/commit/bcb5c8c449e067be083a2308982441d5d68c8c38))
* **cli:** plan, inspect and run a document as reviewed ([956e250](https://github.com/petalo/legal-markdown-js/commit/956e250aeb99faf3b72b6ca9e1c7eefd402b8079))

### Tests

* **ui:** walk legal-md ui of the compiled binary in CI ([b942b8a](https://github.com/petalo/legal-markdown-js/commit/b942b8aed7edaec96f5986be63c240e59db80f90))

## [5.0.0-rc.3](https://github.com/petalo/legal-markdown-js/compare/v5.0.0-rc.2...v5.0.0-rc.3) (2026-12-11)

### Bug Fixes

* **docx:** format a legal header by its class over the Heading style of its element ([73e3647](https://github.com/petalo/legal-markdown-js/commit/73e36471fd3388597b9c69a757c09d292a73a9e2))
* **styles:** print legal headers below level 1 as clauses that may break across pages ([e4b0265](https://github.com/petalo/legal-markdown-js/commit/e4b02652a533afb50bb775aace08cddfdf51af1e))

### Documentation

* **styles:** describe how the default stylesheet prints legal headers ([bf66185](https://github.com/petalo/legal-markdown-js/commit/bf66185f9a49aa8c61729ec084082957a6a781f1))

## [5.0.0-rc.2](https://github.com/petalo/legal-markdown-js/compare/v5.0.0-rc.1...v5.0.0-rc.2) (2026-12-10)

### Bug Fixes

* **release:** publish a release candidate with the binaries ([d530bcc](https://github.com/petalo/legal-markdown-js/commit/d530bcc802a78ca167be519484e87199a7e81d3c)), closes [#252](https://github.com/petalo/legal-markdown-js/issues/252)

### Continuous Integration

* semantic-release does not comment on released pull requests and issues ([0365f83](https://github.com/petalo/legal-markdown-js/commit/0365f834897eaed9bf88f7ce748218eca80630d1))

## [5.0.0-rc.1](https://github.com/petalo/legal-markdown-js/compare/v4.3.0...v5.0.0-rc.1) (2026-12-10)

### ⚠ BREAKING CHANGES

* **styles:** the columns of a table with an alignment are aligned in HTML and PDF with the default stylesheet.
* **docx:** an element with hidden or display: none, of its own or from the stylesheet, is left out of a DOCX, also of its review variant.
* **docx:** a DOCX has paragraphs, lines, marks and bullets that 4.x joined or lost, its lists are indented, and only the fields that the HTML marks have the review colors, not braces that are text.
* **docx:** the cells of a DOCX table are no longer a paragraph for each inline element, and the paragraphs of an item are no longer joined in one.
* **docx:** the nested ordered lists of a DOCX are numbered 1., 2. at every level, as in HTML and PDF, and not a. and i.; give them a type or a list-style-type to have letters.
* **docx:** the links of a DOCX have the color and the underline of the stylesheet, where they looked like the text; mailto:, tel: and #id are links.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
* **docx:** an ordered list of a DOCX starts at 1, or at its start, where it went on with the numbers of the list before.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
* **docx:** the styles heading1Legal to heading6Legal of a DOCX are gone; its headings have Heading1 to Heading6.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
* **markdown:** 4.x also linked an address printed by a field, which is text:
write [{{contact.email}}](mailto:{{contact.email}}).
* **styles:** an HTML printed from a browser takes the paper and the margins
of the print dialog, not A4 with 20 and 15 mm.
* **references:** result.metadata has no _cross_references list.
* **tracking:** in fieldReport, a field read inside a block is under its path
(client.name, items.0.name) instead of the name it has there, {{this}} of an
* **export:** --export-yaml and --export-json (exportFormat in the library)
write that format only. 4.x also wrote the one that the document names with
meta-json-output or meta-yaml-output.
* **config:** an invalid configuration file exits with code 2 instead of 1,
and a file that holds no settings is an error instead of being ignored.
* --highlight (and processing.highlight, and --highlight in
force_commands) puts no tracking spans in a Markdown output. Use
--enable-field-tracking for that.
* the package no longer installs `legal-md-ui`. Use `legal-md ui`.
* `legal-md ui` exits with 2 and a message on stderr when stdin or stdout is not a
terminal, without reading or writing anything; it exited with 0. It is experimental: it may change
in a minor version. --help and --version work without a terminal.
* an output name with a dot that is not a document extension is kept whole.
`legal-md a.md "contract v1.2" --html` writes `contract v1.2.html` (it wrote `contract v1.html`).
The same applies to --to-markdown next to a format, the name of the input, the review variants of
the library, and the archive. A `.txt` at the end of --output-name is replaced.
* `legal-md playground` and `legal-md-playground` exit with 2 for an option or argument they do not know, which they ignored. `--help` no longer starts the server.
* `--pdf --stdout` exits with 2 and writes nothing, as `--docx --stdout` does. It wrote the PDF to a file and printed nothing.
* `pdf.margin.*` and `processing.locale` are checked. An invalid value in a configuration file is the same error as any other invalid value (exit 1), and `config set` rejects it with exit 2.
* `processing.validationMode` and `LEGAL_MD_VALIDATION_MODE` are gone; they never had an effect. In an old configuration file the key is ignored, as any unknown one, and `config set` rejects it.
* without a `locale` in the document or `processing.locale` in the configuration, amounts, dates and ordinals are in English, whatever the language of the machine or the browser. An unknown `locale` in a document is English too, with a warning.
* `formatDollar`, `formatEuro` and `formatPound` follow the `locale` of the document, as `formatCurrency` does.
* --output-path (-o) without --export-yaml or --export-json exits
with 2 and writes nothing. The output of the document is the second argument.
* generatePdf, generatePdfVersions and the PdfGenerator methods
reject with INPUT_READ_ERROR when the logo is a file outside paths.images, the
directory of the document (basePath, or that of the output) and importRoots.
* --output-path (exportPath in the library) with a file is used for
JSON too, and wins over the meta-json-output or meta-yaml-output of the document.
--export-yaml with --export-json writes both files, and giving one file for the two
formats, or the file of the document, exits with 2.
* the HTML, PDF and DOCX written by the CLI and the interactive UI
take their title from the front matter when it has one, instead of the file name.
Pass --title to set another one.
* a `]{condition}` with no `[` left, after another bracket or
clause closed in the same paragraph, or after one that starts a paragraph when it
ends a later one, exits with code 6 instead of being printed; write `\]` for a
bracket that is text. In the other cases of several paragraphs it is a warning.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
* a condition with a chained comparison exits with code 6; write
`a > b && b > c`. A comparison grouped by hand, `(a > b) == c`, is as before.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
* a document that starts with blank lines followed by a `---`
block that is, or tries to be, a YAML mapping exits with code 5 instead of
printing the block; remove the blank lines or write `***`. A `[` without pair
in front of an optional clause of the same paragraph, or that starts a
paragraph and has the form of a clause of several, exits with code 6 instead
of applying the condition to part of the text; write `\[`. The message of a
YAML error of the main document names the file before the line.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
* a reference key is defined at the start of the title,
`l. |pay| Payment`, and no longer at its end nor in a Markdown heading
(`# Payment |pay|`). A key has letters, digits, `_`, `.` and `-`.
`|word|` is no longer replaced by the metadata key of the same name: write
`{{word}}`. References in raw HTML blocks are not replaced. A reference to a
key that no header defines stays literal and counts as unresolved (fatal with
`--strict`), and a key defined twice is an error (exit 6).
* titles that look numbered ("J. Smith", "Section 2") are
numbered, which changes the numbering of their documents. Format tokens
written together are consecutive levels: `(%n%a)` in level 4 is the number
of level 3 and the letter of level 4. Letters go on after z (aa, ab).
Levels 7 to 9 are paragraphs without `#` in Markdown. Links, images and
escapes of a title are kept, and a hard break ends a header. The Markdown
written beside an HTML, PDF or DOCX is indented unless `--no-indent`. In
the tree, `data.legalHeader` replaces `data.isLegalHeader`.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
* the generated HTML changes. Legal headings carry
`legal-header-level-N` classes (levels 7 to 9 are paragraphs), only the
highlighted variant has `legal-field`/`data-field` spans, code blocks are
escaped, signature lines are `span.signature-line` also when alone in a
line, and footnotes are rendered in `div.footnotes`. In Markdown, escaped
underscores keep their escape, bare e-mail addresses and URLs keep their
form, and inline code of a legal heading stays code.
`generateHtml`/`generatePdf`/`generateDocx` of the generator objects take
`result.ast`; `generatePdfVersions` and `generateDocxVersions` process
the document once. The browser bundle has `renderHtmlBody(ast, options)`
in place of `markdownToHtmlBody(markdown)`.
* an empty text prints nothing and counts as filled, at the top
level too. A helper call with a missing or null operand, an optional one included,
stays literal and counts as unresolved, as do absent loop items, `@key` outside a
loop, objects, and lists that hold an object or a null. `{{field}}` in a loop or
`with` reads only the current item: write `{{../field}}` for the one of the
document. The `[[list[0]]]` placeholder of empty items is gone. Arithmetic with a
text that is not a number or is ambiguous, or without a finite result, is a
template error (exit 6). `[TEXT]` values are no longer pending by default.
* the value of `{{field}}` is literal text in the root, in
helpers and in loops; Markdown, HTML, references, imports and templates in a
value are no longer interpreted. `{{{field}}}` gives inline Markdown (emphasis,
links, code) and no HTML. Conditions that are not one expression, unknown
helpers, partials and inline helpers used as blocks are errors (exit 6) even in
a branch that does not run. The exports `fieldTracker`, `processTemplateLoops`,
`detectSyntaxType`, `resolvePath`, `parseContentToAST`, `processMixinAST`,
`classifyMixinType`, `detectBracketValues` and `unescapeBracketLiteral` are
removed, and `FieldTracker` loses `applyFieldTracking`.
* `@include name` is no longer expanded; it comes out as text.
`--no-mixins` now leaves `{{fields}}`, `{{#if}}`/`{{#each}}` blocks, helpers
and `{{@today}}` unsubstituted instead of skipping `@include`.
* an optional clause whose condition cannot be evaluated is a
template error (exit 6) instead of removing its text. Conditions are evaluated
like {{#if}}: expressions and dotted paths work, inside a loop they read the
item, and an empty list is false. [{{key}}text] is an optional clause. Code and
fences are literal: fields, clauses and the backslash of \{{ }} stay as
written. A header whose whole title is a removed clause disappears. The
fieldPatterns option and the _field_mappings metadata key are removed. Zero
padding in header formats is at most 20 digits.
* imports changed. `@import path` is a directive only on a line that holds
nothing else: in a sentence, list item or quote it is text, and followed by more text it is
an error (exit 6). A missing or unreadable file, an unknown section, a circular import and
more than 10 nested imports are errors (exit 3). Imported text goes through the same template
pass as the main document, and its frontmatter is merged by leaf: the main document wins,
then the first import in order of appearance. The option validateImportTypes and the flag
--validate-import-types are removed. remarkImports no longer exists.
* the timezone key is gone. Dates with no format print in
date-format or ISO, also in loops and from addYears, addMonths and addDays.
formatDate and every @today share one rule: a named format (legal, long,
medium, short, US, EU, ISO) or a pattern with at least one date token; a
format with none is an error (exit 5 in the frontmatter, 6 in a template).
legal prints "October 26, 2025", so {{@today[legal]}} loses its ordinal. An
impossible date, an unknown date-format and a non-numeric amount are errors.
In the library, metadata dates and the date helpers give a CalendarDate
instead of a Date, and @today gives a CalendarDate instead of a string.
* invalid YAML in the frontmatter, of the document or of an
import, no longer produces a document: the CLI exits 5 and the library
rejects with YamlParsingError. The same happens when the text between two
`---` lines has a blank line next to both and is, or tries to be, a YAML
mapping; other text stays between thematic breaks. `--throwOnYamlError` and
the `throwOnYamlError` option are removed, and the second parameter of
`parseYamlFrontMatter` is now the name of the source. The fences must be
lines of their own. The HTML generator no longer strips frontmatter, and
`--disable-frontmatter-merge` no longer prints the frontmatter of an import.
* --archive-source without a directory moves the source to
./processed, and archiving into the directory of the source exits with 2.
config set rejects unknown keys and invalid values (exit 2) and writes the
file in effect; configuration is searched in the parent directories, where
legalmd.config.js/.ts are not run. The library ignores force_commands unless
the caller passes honorForceCommands; force_commands loses --output-path,
--export-yaml, --export-json and the Legal page size. --to-markdown alone
writes <name>.processed.md, --headers with a file writes the populated
source, .tex and .rst inputs exit with 3 and Markdown is never written to a
.pdf or .docx. applyForceCommands and CliService.processContent are gone.
* an @import, a DOCX image or a force_commands stylesheet
outside the directory of the document exits with code 3, and a meta-* output
outside it with code 4, unless the directory is in paths.imports, in
--import-root or in the importRoots option. force_commands can no longer turn
on the metadata export: use --export-yaml, --export-json or exportMetadata.
Relative DOCX images are resolved from the directory of the document instead
of the output directory, and meta-* outputs without --output-path from the
directory of the document instead of the current directory.
* the CLI exits with 2 (usage), 3 (input), 4 (output), 5 (YAML),
6 (template) or 7 (--strict) instead of always 1. Errors are printed as
`[error] CODE: message`, with a stack only under --debug. processLegalMarkdown
rejects with LegalMarkdownError subclasses instead of a plain Error with
`originalError`. An explicit stylesheet that cannot be read and a metadata
export that cannot be written are now fatal. Metadata exports no longer contain
keys that start with an underscore.
* installing the package no longer prepares a browser; run
`legal-md install-browser`, install Chrome, or use WeasyPrint. Chrome now runs
with its sandbox, so in Docker as root pass `--no-sandbox` or set
LEGAL_MD_NO_SANDBOX=1.
* when paths.output (DEFAULT_OUTPUT_DIR) was set and the output
argument had a directory, the file used to land in paths.output; it now lands
in the directory given on the command line, relative to the cwd.
* the generated HTML <head> now carries <meta> tags only for author, description, date and keywords (plus <title> and the lang attribute); all values are escaped. Other frontmatter keys, including version, title as a <meta> tag and arbitrary custom fields, are no longer emitted. Use --export-yaml or --export-json to export the rest.
* processMixins is no longer exported from the package entry
point (it was re-exported through extensions/index). Use processLegalMarkdown.
* the minimum supported Node.js version is 24 and the package no
longer ships a CommonJS entry. require('legal-markdown-js') keeps working on
Node 24 through require(esm); dist/index.cjs and dist/index.d.cts are gone.

### Features

* assemble the document before any template runs ([df28123](https://github.com/petalo/legal-markdown-js/commit/df281233399d0c04d673bbcbe3e6dbb7ce91328c))
* calendar dates without time or zone ([1de0b13](https://github.com/petalo/legal-markdown-js/commit/1de0b1339a5f20de6883feac07b393b443bd8ab8))
* **cli:** warn when force_commands replaces a given option ([69a649f](https://github.com/petalo/legal-markdown-js/commit/69a649f90576840466358933f7d3d98e6c8e98a7))
* confine the paths a document names to its directory and paths.imports ([34b8e3e](https://github.com/petalo/legal-markdown-js/commit/34b8e3eae02b29e0d6efc849e9641e67a1a43b7d))
* generate HTML, PDF and DOCX from the document tree ([d3c10e8](https://github.com/petalo/legal-markdown-js/commit/d3c10e8073380eadc68a1b85e8aabbebd719637b))
* **imports:** warn of an [@import](https://github.com/import) that is not alone on its line ([58db430](https://github.com/petalo/legal-markdown-js/commit/58db430fa9b28e1bdaa83b3242fd45b111ef6b09))
* mask code and translate optional clauses to template conditionals ([20e07dc](https://github.com/petalo/legal-markdown-js/commit/20e07dc2d1d6fe1ad67be53f6764ece30e389137))
* number every legal header and keep the nodes of its line ([4f258cc](https://github.com/petalo/legal-markdown-js/commit/4f258cc61e9bbe0afdfc6aa99f687b9e40ece222))
* one option model for the CLI, the interactive UI and the library ([e2a68eb](https://github.com/petalo/legal-markdown-js/commit/e2a68ebfb442bc3a826993fb9f6d3530c3736d6b))
* print every value the same way in fields, helpers and loops ([223535b](https://github.com/petalo/legal-markdown-js/commit/223535b7a2de536e1ca5073bf77f849614535a49))
* print values as opaque markers resolved as literal text ([972a988](https://github.com/petalo/legal-markdown-js/commit/972a988ad923b7f53c62e1596ec304c56304ebca))
* **references:** warn about a key at the end of a title, with its file and line ([2816a93](https://github.com/petalo/legal-markdown-js/commit/2816a936e649a14dccf946997a7f13e5b57fe0fc)), closes [#184](https://github.com/petalo/legal-markdown-js/issues/184)
* remove [@include](https://github.com/include) and make --no-mixins leave {{fields}} as written ([8de3db8](https://github.com/petalo/legal-markdown-js/commit/8de3db8d0f00a6e3060468fe739548a6ef9672f5))
* remove the legal-md-ui executable ([fbda6e4](https://github.com/petalo/legal-markdown-js/commit/fbda6e4ad72cf10188e16b7f04ac85b4022d0270))
* require Node 24 and ship an ESM-only package ([8d7da03](https://github.com/petalo/legal-markdown-js/commit/8d7da030aa569df0615a126eec103c5773a6a58a))
* strict frontmatter parser ([3c449b3](https://github.com/petalo/legal-markdown-js/commit/3c449b333a4573ceb254560ee98164aedd022e28))
* take the cross-references from the numbering of the headers ([6f63fdb](https://github.com/petalo/legal-markdown-js/commit/6f63fdb5c17a9525e545085b9d80cba64c6f563a))
* typed errors and the 0-7 exit contract ([f5663ca](https://github.com/petalo/legal-markdown-js/commit/f5663cadf53b8da851359cd5f039f4425a026108))

### Bug Fixes

* **cli:** --to-markdown --stdout only prints ([f1a85f3](https://github.com/petalo/legal-markdown-js/commit/f1a85f32e3b46feaff88c3f10a17f57f85b63c41))
* **cli:** debug mode is the same for every format and from force_commands ([3a25254](https://github.com/petalo/legal-markdown-js/commit/3a252540a1476b71d56a3b1f27b4262c467529d0))
* **cli:** init asks before overwriting a config and exits 2 without a terminal ([b6c4610](https://github.com/petalo/legal-markdown-js/commit/b6c4610cfa03dc8ab920c096f0a7bce243a4990f))
* **cli:** route legal-md subcommands, serve the playground from Node on 127.0.0.1 ([c9969a6](https://github.com/petalo/legal-markdown-js/commit/c9969a67cf001fbd21a05c1381f73a6799679348))
* **cli:** write valid YAML and keep the existing header formats with --headers ([c028f76](https://github.com/petalo/legal-markdown-js/commit/c028f76e623d7f4601bbfc834a2c26603beb13ce))
* **config:** an invalid configuration exits with code 2 ([3f95428](https://github.com/petalo/legal-markdown-js/commit/3f9542881ca99694796d7b6f3f9ad4437af54f86))
* depend on puppeteer-core so that installing downloads no browser ([f3449fa](https://github.com/petalo/legal-markdown-js/commit/f3449fa159af21834e92f04350f182b69d55a70f))
* **deps:** docx is 9.16.2, pinned ([a61d2c8](https://github.com/petalo/legal-markdown-js/commit/a61d2c842b9724c42a126d1f919d75eb11a59284))
* **deps:** move playground UI stack, jszip, tsx and type packages to devDependencies ([7efe503](https://github.com/petalo/legal-markdown-js/commit/7efe5033796bd3886c8e984ba703f91434061d1c))
* **docs:** stop prettier rewriting Legal Markdown samples in docs ([6114597](https://github.com/petalo/legal-markdown-js/commit/6114597f88696ae17ad55fb2eb530d22810a5745))
* **docx:** bound remote logo and image downloads ([e8aa757](https://github.com/petalo/legal-markdown-js/commit/e8aa757c3e3e355f6926edc6bd0458d6544c6840))
* **docx:** cells and items of a list keep their content, and tables their spans ([b5261a6](https://github.com/petalo/legal-markdown-js/commit/b5261a611fc8e0ad5160a0a32dc092f59cf3ac24))
* **docx:** every ordered list has its own numbers, from its start ([b2e6d64](https://github.com/petalo/legal-markdown-js/commit/b2e6d6450c13c2daf6a368ff6d1b402d7606946e))
* **docx:** links look as the stylesheet says, and all of them go somewhere ([2cb40f5](https://github.com/petalo/legal-markdown-js/commit/2cb40f5b3678c3ccd339e48b2cd41730790a9958))
* **docx:** the headings are the built-in headings of Word ([989e995](https://github.com/petalo/legal-markdown-js/commit/989e9955baa020242ac3518e49ffbccd238e3ee8))
* **docx:** the numbers of a list are those of the HTML at every level ([e89be2b](https://github.com/petalo/legal-markdown-js/commit/e89be2b72176714d1d5f9d812f3ecc52c66907a0))
* **docx:** the rest of the content of a DOCX is that of its HTML ([d6c4abd](https://github.com/petalo/legal-markdown-js/commit/d6c4abded0f1d610fa4c4de26c7ad626adf8d6e7))
* **docx:** warn of a logo or a local image that is left out ([626fbd3](https://github.com/petalo/legal-markdown-js/commit/626fbd39928d35b5b9ea0f3882a0af371d6f0a92))
* **docx:** what the HTML hides is not in the DOCX ([d72a7c9](https://github.com/petalo/legal-markdown-js/commit/d72a7c97bb74ea11217246b79e750635334d8384))
* drop processing.validationMode, which nothing read ([5688d73](https://github.com/petalo/legal-markdown-js/commit/5688d73b06cc23814320b9f5efa92dff6805b173))
* escape HTML head metadata and publish only a closed list of frontmatter keys ([cce6363](https://github.com/petalo/legal-markdown-js/commit/cce636345c536dd3357cf0e38f2c94c2afe5ca9e))
* **examples:** make the examples run with 5.0 and check their outputs ([78ca7f0](https://github.com/petalo/legal-markdown-js/commit/78ca7f05839e55deb4dbad44200d14d02cf8d25b))
* **examples:** title and clause of each header on their own lines ([f532f30](https://github.com/petalo/legal-markdown-js/commit/f532f30508f35315e2bb70808da030d8bb47905a))
* **export:** a metadata format is written only when it is asked for ([b875626](https://github.com/petalo/legal-markdown-js/commit/b875626e83980d7b8c17a153f2c1f550d8a93725))
* give the playground help, --port <port> and usage errors ([d9ac92e](https://github.com/petalo/legal-markdown-js/commit/d9ac92e54eba1c48128a1ad7c968c903bef4a398))
* **headers:** --headers no longer writes keys that nothing reads ([66db549](https://github.com/petalo/legal-markdown-js/commit/66db549c22901d6fadf3a7a373b910796ccf7118))
* keep the dots of an output name ([0ac2a0c](https://github.com/petalo/legal-markdown-js/commit/0ac2a0c26c23418b71cdd809fc93e9539e2addc9))
* keep the tracking spans of --highlight out of the Markdown ([0a0ea2d](https://github.com/petalo/legal-markdown-js/commit/0a0ea2de61358e3111abe6aa3886f1509e67f1e4))
* list every file a run writes ([97ec074](https://github.com/petalo/legal-markdown-js/commit/97ec0744579226652bc4472735b92dc2f3e41cc5))
* **logger:** resolve log level at write time so warnings reach stderr ([341025e](https://github.com/petalo/legal-markdown-js/commit/341025ed08ad63b6e885fab344b0336fe9d59dd6))
* make a chained comparison a template error ([7dc39f9](https://github.com/petalo/legal-markdown-js/commit/7dc39f91763f8a8507a8190419cd9dc5f6bfd9c9))
* make a clause that a lone ] has cut a template error ([46343fe](https://github.com/petalo/legal-markdown-js/commit/46343feaa1899dc9c8a3cde58a0a73a205ec395b))
* **markdown:** an e-mail address in prose is a link again ([9e0f40b](https://github.com/petalo/legal-markdown-js/commit/9e0f40bcfd39187b9d1014215d2746ca6eb21977))
* **markdown:** nested emphasis is written with asterisks ([3f617d4](https://github.com/petalo/legal-markdown-js/commit/3f617d46f00cfdced76bc9940afe4417a3b17d4b))
* never write an output over the source document ([1f2353e](https://github.com/petalo/legal-markdown-js/commit/1f2353ef4251dbaa85832f59ba8543dbbc5be29b))
* **pdf:** a margin that is asked for wins over the default stylesheet ([b097d61](https://github.com/petalo/legal-markdown-js/commit/b097d61b72f6b7c82891357a3607fb3535338ee9))
* **pdf:** no browser header or footer in CLI PDFs; system-chrome judges the run by the PDF ([897450f](https://github.com/petalo/legal-markdown-js/commit/897450f70503e8f70188b9760816f1f6a03191d1))
* **pdf:** start a multi-process Chrome, so that PDFs work on Linux with the Chrome of the system ([370a8e5](https://github.com/petalo/legal-markdown-js/commit/370a8e58e80ad3edd8d65caba76a98bd9361a77b))
* **pdf:** turn landscape pages, and keep the margins that are asked for ([885a0b5](https://github.com/petalo/legal-markdown-js/commit/885a0b53da3c574908c0f412dce959597afd9c91))
* **playground:** the DOCX of the playground has the review colors ([b3f96ae](https://github.com/petalo/legal-markdown-js/commit/b3f96ae1974f1b3054b161c59e09d89b872e3734))
* **playground:** the Markdown tab follows the field tracking switch ([87efd20](https://github.com/petalo/legal-markdown-js/commit/87efd20da470a3512802f31e4dc2d716eb97a2ce))
* print amounts, dates and ordinals in English unless told otherwise ([6bfb607](https://github.com/petalo/legal-markdown-js/commit/6bfb60716f1aca8f9f1a75df2571f265b1ae3d2b))
* print the highlighted variant with --html --highlight --stdout ([9a90c91](https://github.com/petalo/legal-markdown-js/commit/9a90c91475288ed9d2832c2bd2d3c3f8cb8498be))
* print the logo of the stylesheet in the PDFs of the CLI ([9d2f9a6](https://github.com/petalo/legal-markdown-js/commit/9d2f9a6294144a902891286cd15a1b0769599ee3))
* read the front matter of --headers as normal processing does ([4463722](https://github.com/petalo/legal-markdown-js/commit/4463722f20c69373e77184b8ba45affe021bd3d4))
* read the Markdown without the marks of the tracked branches ([74db028](https://github.com/petalo/legal-markdown-js/commit/74db0282bac9741ed22a599921474cda1b3614b4))
* **references:** the metadata of the result has no _cross_references ([1ddaf14](https://github.com/petalo/legal-markdown-js/commit/1ddaf14d23ae5937a9e3898db5b4f7fcca3d771d))
* refuse --output-path without a metadata export ([8bce190](https://github.com/petalo/legal-markdown-js/commit/8bce190a8698bb33bbd3a6fa994cf6b264049e22))
* refuse --pdf with --stdout ([b811876](https://github.com/petalo/legal-markdown-js/commit/b811876aac4163b6b220bf102fd692205b02f47c))
* refuse legal-md ui without a terminal and mark it experimental ([9e68339](https://github.com/petalo/legal-markdown-js/commit/9e68339a484c475dcf9387d57625a8d5a917fbc6))
* reject an invalid pdf.margin or processing.locale ([0069cd4](https://github.com/petalo/legal-markdown-js/commit/0069cd43ee072bba858dd1bf16f6c1ce57e08505))
* reject prototype-polluting frontmatter keys and stop alias bombs from hanging ([082f725](https://github.com/petalo/legal-markdown-js/commit/082f725c31fd2464595d2b5923667868e846c9ab))
* render PDFs and HTML previews without shared or leaked temp files ([2ff6569](https://github.com/petalo/legal-markdown-js/commit/2ff656944d51bf435ec799e85b51fa7d49f97fa0))
* resolve default styles and version from the package, not the cwd ([ceedae1](https://github.com/petalo/legal-markdown-js/commit/ceedae1275a11fd342c0ab379ec628372a93832b))
* respect the directory of an output path ([54afeaf](https://github.com/petalo/legal-markdown-js/commit/54afeafacd4392d3a95919c453186b977842dbea))
* say what the browser cannot do instead of failing inside ([f37ac50](https://github.com/petalo/legal-markdown-js/commit/f37ac50369888a3bf822de970f75025d42bf03ad))
* **scripts:** make npm test run once and drop the missing commit script ([e74b7f8](https://github.com/petalo/legal-markdown-js/commit/e74b7f80517887b213ed59fe8e8015369ddc7581))
* stop installing anything implicitly and keep Chrome's sandbox on ([b6ea2e7](https://github.com/petalo/legal-markdown-js/commit/b6ea2e7e2c8a6e8f6ad09e5a7f25497a32cd2131))
* stop three documents from losing or publishing text in silence ([5758e15](https://github.com/petalo/legal-markdown-js/commit/5758e156099913dfa08678348993521507a4101c))
* **styles:** the default stylesheet keeps the alignment of a column ([4472e6e](https://github.com/petalo/legal-markdown-js/commit/4472e6e5fd9de54bb13084bee6fdaa5cc5e19a9d))
* **styles:** the default stylesheet leaves the page, the links and the signatures alone ([1b79ce5](https://github.com/petalo/legal-markdown-js/commit/1b79ce539442a3b0f7e92ef8c9f3ae28d611e33e))
* the puppeteer connector is available only with a Chrome ([1caad01](https://github.com/petalo/legal-markdown-js/commit/1caad01518b5be4434ce043837c8b0806904e625))
* **tracking:** a false branch option of the configuration turns the marks off ([6d4c581](https://github.com/petalo/legal-markdown-js/commit/6d4c58145fe37b00e7b2e5c8ecd17b0bcfa818b0))
* **tracking:** the report knows a field by its path in the data ([1737aee](https://github.com/petalo/legal-markdown-js/commit/1737aee675b85289015245ec6b08575f09d45a51)), closes [#with](https://github.com/petalo/legal-markdown-js/issues/with) [#each](https://github.com/petalo/legal-markdown-js/issues/each) [#each](https://github.com/petalo/legal-markdown-js/issues/each)
* use the title of the front matter as the title of the document ([24d1ca5](https://github.com/petalo/legal-markdown-js/commit/24d1ca5e260bf4b65f739808a673942521ecfce8))
* variadic and/or, one rounding rule and explicit input format in number helpers ([8789d01](https://github.com/petalo/legal-markdown-js/commit/8789d01e777ca0b5cb472064b924c9cfda9c2280))
* write every metadata export asked for, where it is asked for ([cfb1608](https://github.com/petalo/legal-markdown-js/commit/cfb16083d8f437f25d4af1c78b019afaa07793e7))

### Documentation

* add SECURITY.md with a private reporting route ([dd2e94c](https://github.com/petalo/legal-markdown-js/commit/dd2e94c5dd7803b727d0ba5d7bd38075829bb13e))
* add the migration guide from 4.x to 5.0 ([d7a2deb](https://github.com/petalo/legal-markdown-js/commit/d7a2debb64aa0b4cab028d7be0708828689fe766))
* add the missing 5.0 migration points (hard break, dates, front matter) ([793892a](https://github.com/petalo/legal-markdown-js/commit/793892aa70989bb756cc008f47e2713dc06a2bc4))
* **architecture:** rewrite the architecture set for the 5.0 pipeline ([a8e2fcb](https://github.com/petalo/legal-markdown-js/commit/a8e2fcb3e415bafec22f86e0c618f53acfd007ad))
* **audits:** add 2026-12-01 audit reports, fixes backlog and fix plan ([c6e4d93](https://github.com/petalo/legal-markdown-js/commit/c6e4d93f0404c523d2f265446c862b605087bd59))
* **config:** a relative input is looked up inside paths.input ([ddaa302](https://github.com/petalo/legal-markdown-js/commit/ddaa302ed1accb05e14a266efc7dd2b38070d446))
* **contributing:** one contribution page at the root and one release page ([610ca30](https://github.com/petalo/legal-markdown-js/commit/610ca30a8d360dad43f32369891d0cbc514c676f))
* correct the CLI reference, the configuration and the frontmatter pages ([875acbe](https://github.com/petalo/legal-markdown-js/commit/875acbe0ce8963c13f75dc566e9c8712f71e93b4))
* correct the development, architecture and reference pages ([54c2392](https://github.com/petalo/legal-markdown-js/commit/54c2392d76e9b37db356f5969dff3267f7c854f7))
* delete fictional pages and add a docs test in report mode ([dbff2c7](https://github.com/petalo/legal-markdown-js/commit/dbff2c7326ff0a2c4305c914c91692518ccaf64a))
* **docx:** headings, and warnings of what is left out ([9818863](https://github.com/petalo/legal-markdown-js/commit/98188639f766df49d388a33d631395a1aeaa53ed))
* **docx:** what a DOCX has of its HTML ([6beea82](https://github.com/petalo/legal-markdown-js/commit/6beea82d2431d0ba508cd9de215ef1b660106b15))
* **examples:** describe the examples as they run now ([6dde593](https://github.com/petalo/legal-markdown-js/commit/6dde5935eaa2a75e8fe3fa7dfab9620381bd3950))
* fix the broken links and the getting started guide ([6a74a97](https://github.com/petalo/legal-markdown-js/commit/6a74a97964adb55b97f50c4205f736ec991a8529))
* **getting-started:** the examples keep the clause text out of the header ([5b70dc0](https://github.com/petalo/legal-markdown-js/commit/5b70dc049b63a7188502166e4200998767703698))
* **helpers:** pluralize also reads the word first ([9b1bc1a](https://github.com/petalo/legal-markdown-js/commit/9b1bc1a36c0c3adba7432fef0ee8151f58be5efe))
* legal-md ui confines the output name of a document ([aaa855a](https://github.com/petalo/legal-markdown-js/commit/aaa855ab260b47c9a53d6a36d8ac01c0a7bafca9))
* link every doc from the index and replace template URLs ([593843b](https://github.com/petalo/legal-markdown-js/commit/593843b0ec4008042b70ee55d74a2f0e7b7df051))
* make the examples and their READMEs match what they do ([08614ed](https://github.com/petalo/legal-markdown-js/commit/08614ed9c528b8d1e3ec8ccc013d1cb849be392a))
* make the Locale Explorer and the Helpers Reference say what they print ([1bb349c](https://github.com/petalo/legal-markdown-js/commit/1bb349caa033e7c150c9b68fb772804e0c82b102)), closes [#with](https://github.com/petalo/legal-markdown-js/issues/with)
* mark archived plans and audit as historical ([7b0d97d](https://github.com/petalo/legal-markdown-js/commit/7b0d97d345d9928498139e448a6678d2e64d2bc5))
* **migration:** correct three claims of the guide and move the [@import](https://github.com/import) warning ([a7bf8bb](https://github.com/petalo/legal-markdown-js/commit/a7bf8bb3c937fe82a066e2a832e9d356433ec066))
* move finished plans, build prompt and one-off audit to docs/archive ([af0f5c8](https://github.com/petalo/legal-markdown-js/commit/af0f5c84e71cfeee153360fcd758701eea92f92c)), closes [#173](https://github.com/petalo/legal-markdown-js/issues/173)
* **output:** the lists of generated files show the full paths ([befc017](https://github.com/petalo/legal-markdown-js/commit/befc0179a28bfe4c541cdc2c65aa2040ead91805))
* put each migration example next to its point ([2ff4331](https://github.com/petalo/legal-markdown-js/commit/2ff4331b8cc1a4a8966177f92b43f4feb79b79bd))
* record that fixture 103 does not round (decided) ([2ba18be](https://github.com/petalo/legal-markdown-js/commit/2ba18be1ad389297cc30a3fded5d71634a3491db))
* **references:** say that a key at the end of a title is warned about ([d6bad5a](https://github.com/petalo/legal-markdown-js/commit/d6bad5ab990f42b3e2e57e972146828d7fb8c37b)), closes [#184](https://github.com/petalo/legal-markdown-js/issues/184)
* remove CLI flags and commands that do not exist from remaining pages ([af4773b](https://github.com/petalo/legal-markdown-js/commit/af4773b76973330ed84cec9d8887cfd389414aba))
* rewrite the helper pages for the 5.0 syntax ([0843d48](https://github.com/petalo/legal-markdown-js/commit/0843d48cd3d6caec6ba58644f9ab62105d4f9ef4))
* rewrite the migration page for the Handlebars syntax ([8206dde](https://github.com/petalo/legal-markdown-js/commit/8206dde8e2d838af548a64c74a4f17089a7da1a4))
* rewrite the output, tracking and PDF setup pages from the code ([20793a1](https://github.com/petalo/legal-markdown-js/commit/20793a1632cfa6386de75ebc18baecaa2fd9cec8))
* rewrite the syntax pages for the 5.0 pipeline ([edbf6c2](https://github.com/petalo/legal-markdown-js/commit/edbf6c2dfe2ac023d44063964d4b19b29a80c9b4))
* say that a value used as a link target keeps its scheme ([b6d48ca](https://github.com/petalo/legal-markdown-js/commit/b6d48ca68e9e92d0351853eff8e2ad4c3be08a8c))
* say when a document has frontmatter ([f825ce5](https://github.com/petalo/legal-markdown-js/commit/f825ce598ba0a0093e10f46a67c8b7c820382e20))
* show the output that the README quick start prints ([0297efc](https://github.com/petalo/legal-markdown-js/commit/0297efc2823c05566e0674da8bbadcc9c8769976))
* stop the API docstrings from advertising LaTeX, RST and mixins ([2a9bc54](https://github.com/petalo/legal-markdown-js/commit/2a9bc54b9b3131365069926da82c088785f11261))
* teach llms.txt the syntax of 5.0 ([cbefaa7](https://github.com/petalo/legal-markdown-js/commit/cbefaa7045a4a57a253372b5ad77ef39a1ea7dac))
* the pages that describe T68 no longer contradict each other ([3c0ebd3](https://github.com/petalo/legal-markdown-js/commit/3c0ebd390b5e61110ab6be8a66ec3b37bc20cf1e))
* title, logo, highlighted stdout and metadata export ([0a2aa60](https://github.com/petalo/legal-markdown-js/commit/0a2aa60c538027da08154ef773b4d2b2c6c134cd))
* **tracking:** say which flag turns the branch marks back on ([02d7dab](https://github.com/petalo/legal-markdown-js/commit/02d7dab81158e013eddf4934a6b8214df33230bd))

### Maintenance

* **deps:** apply non-breaking npm audit fixes to lockfile ([fdfb33d](https://github.com/petalo/legal-markdown-js/commit/fdfb33d2941f07800b1026b182ffc2923988bb74))
* **deps:** refresh lockfile within semver ranges ([a333ce3](https://github.com/petalo/legal-markdown-js/commit/a333ce360143fdf301e8c1c186b6faf9d2769945))
* narrow *temp*/ gitignore pattern so it stops hiding template directories ([30e2c7c](https://github.com/petalo/legal-markdown-js/commit/30e2c7c9ac0b78efdbab4bb9fe9cad420bb7df20))
* remove the generators of the example scripts and READMEs ([7ae233f](https://github.com/petalo/legal-markdown-js/commit/7ae233ff1b9cb99846821fa2e1ce7457496bbc6c))

### Code Refactoring

* remove installation-detector, imported only by its own test ([23344f7](https://github.com/petalo/legal-markdown-js/commit/23344f7afea13ab73344d5027b30574981d20fbb))
* remove unwired plugins, dead core modules and processMixins ([6b7d1ca](https://github.com/petalo/legal-markdown-js/commit/6b7d1cae844e9af3c6d57c208f4181d738aee403))

### Tests

* check that every documented example prints its output ([3376a17](https://github.com/petalo/legal-markdown-js/commit/3376a17859b9b5b3f94ca6504047327cee253827))
* **cli:** run the CLI, init, config and interactive flow in-process ([332df1c](https://github.com/petalo/legal-markdown-js/commit/332df1cbd66b25bd5e5a51701bba62e6ec08a9f5))
* cover template helpers, DOCX conversion, headers and public API ([0a8ee89](https://github.com/petalo/legal-markdown-js/commit/0a8ee8966e081d5621b3bf1e3610762191bc830c))
* **docs:** the docs CLI runs find the browser cache of the real home ([83f7037](https://github.com/petalo/legal-markdown-js/commit/83f7037c5fe49ece08c6e19b68bf17a8993dd2a9))
* **docs:** the margin test says why a PDF was not written ([3136b2f](https://github.com/petalo/legal-markdown-js/commit/3136b2fe4c754f1738c7a83119552b49a0ce665c))
* **docs:** the puppeteer half of the margin test runs only where that connector has a browser ([c2a121f](https://github.com/petalo/legal-markdown-js/commit/c2a121f256201bbf4d42593c52107ee9b59edf0a))
* **docx:** every document says in DOCX what it says in HTML ([b256555](https://github.com/petalo/legal-markdown-js/commit/b256555b6c8ec94d357af8d3320e1a9f7b4c5321))
* drop tautological tests and stop the examples suite writing to the repo root ([444852b](https://github.com/petalo/legal-markdown-js/commit/444852b8074c464efca44597785b7beb7c99a4d9))
* **examples:** a header of an example is not glued to a line of text ([369a79e](https://github.com/petalo/legal-markdown-js/commit/369a79ee4a2a175f96fbdd3c19b1e0ac7aff917b))
* golden harness with hand-written spec fixtures and separate snapshots ([8e636d5](https://github.com/petalo/legal-markdown-js/commit/8e636d545a7583c0cca24152bb8f5ea24e77cb7d))
* make the docs test mandatory in CI ([9c7eaa6](https://github.com/petalo/legal-markdown-js/commit/9c7eaa6fcea861e10f2b6f0236fdc830af54ffeb))
* **package:** the DOCX of the installed tarball has the built-in headings ([aa9b837](https://github.com/petalo/legal-markdown-js/commit/aa9b837f419eedc4b897159ca953f6a405320de6))
* **package:** the installed tarball makes PDFs with the Chrome of the system ([f5e7486](https://github.com/petalo/legal-markdown-js/commit/f5e7486820215ad16b26ee6d95707cf3d90b95bc))
* **package:** the installed tarball writes nested emphasis with asterisks ([e7382e3](https://github.com/petalo/legal-markdown-js/commit/e7382e3dcfaae167e7897b2e3f3c1b293b4ad8ee))
* **pdf:** a Chrome that does not start says how to go on without its sandbox ([abb47d6](https://github.com/petalo/legal-markdown-js/commit/abb47d6a64f478e735e31aecc15b132a72620820))
* **pdf:** the landscape tests find the Chrome of the cache ([5201aaa](https://github.com/petalo/legal-markdown-js/commit/5201aaab2edd2b005ee9d749edefc99dfd7f7b0c))
* **references:** the keys of issue 184 at the start of the title, in Markdown, HTML and DOCX ([cf445ff](https://github.com/petalo/legal-markdown-js/commit/cf445ff38856af2a9b833d357dd12565eebc19cb)), closes [#184](https://github.com/petalo/legal-markdown-js/issues/184)
* restore coverage thresholds to 80 for all metrics ([c2a10ca](https://github.com/petalo/legal-markdown-js/commit/c2a10cadd7e98201e349bfa341fe46f025faa3ec))
* run CLI tests from sources and stop builds from dirtying the tree ([69e6dfc](https://github.com/petalo/legal-markdown-js/commit/69e6dfc438aa177825be9d1ffd88bf8820eb7130))
* run the examples of the migration page and count the skipped ones ([2492f89](https://github.com/petalo/legal-markdown-js/commit/2492f897c47b4f56dd2a6d52a91e9fea260997d2))
* run the pdf-temp-isolation e2e test in its own TMPDIR ([29aa919](https://github.com/petalo/legal-markdown-js/commit/29aa919edb9d9e1ca020bd1e8dd6f5da92026cd3))

### Continuous Integration

* build and test the compiled binary on macOS ([d7f009f](https://github.com/petalo/legal-markdown-js/commit/d7f009f61fe64670e9a5de5e41820082fe317d67))
* build release binaries with build:vite first, shared with the macOS CI job ([1406270](https://github.com/petalo/legal-markdown-js/commit/1406270c5d3f17518af7a86391471845665d21c7))
* harden the release chain and ship checksummed binaries from the release run ([7bc2318](https://github.com/petalo/legal-markdown-js/commit/7bc23180502afd2c7868dc8f30c7f2dbf0542b0e))
* leave the tests that start a browser out of the time zone runs, and use the system Chrome ([9002b99](https://github.com/petalo/legal-markdown-js/commit/9002b99a0eb9ed6babf5864e330e8b4b26495de1))
* pin test job runner to ubuntu-24.04 to restore PDF tests ([77c6b5f](https://github.com/petalo/legal-markdown-js/commit/77c6b5f6da65f171049b38607ea849daf94000bc))
* publish release candidates from the next branch ([c316a55](https://github.com/petalo/legal-markdown-js/commit/c316a556bf0e01f5dbcb8b122968fb621730cb08))
* remove preinstalled system Chrome so PDF tests use Puppeteer's Chrome ([559ed7c](https://github.com/petalo/legal-markdown-js/commit/559ed7ca06e734c0582355b363eb7952df136f3c))
* retrigger ([6cc91ef](https://github.com/petalo/legal-markdown-js/commit/6cc91efa1902fa5e3a1527f6d3a01bb6a6717c1a))
* run CI on integration/5.0 pushes and pull requests ([91dc269](https://github.com/petalo/legal-markdown-js/commit/91dc26918ae258657204eb87b9e889064f3bc2f1))
* run every example after the build ([e6f8e13](https://github.com/petalo/legal-markdown-js/commit/e6f8e135d82d4e2d8a1d608f128bf9439c2e08ea))
* temporary chrome diagnostics ([a0d7bb7](https://github.com/petalo/legal-markdown-js/commit/a0d7bb7c136b2a539aa896ef35037d917ef3d339))
* temporary chrome diagnostics ([52254bf](https://github.com/petalo/legal-markdown-js/commit/52254bf9a461c29e90a12ae78377f6ac0e476bb4))
* temporary chrome diagnostics ([79d412f](https://github.com/petalo/legal-markdown-js/commit/79d412f5612b07a3bfc19130fd60c675ee3b98a2))
* temporary chrome diagnostics ([51e9bda](https://github.com/petalo/legal-markdown-js/commit/51e9bdaa5089cdfcad9cace48175e10ec4390702))
* temporary chrome diagnostics ([40d70e8](https://github.com/petalo/legal-markdown-js/commit/40d70e81ff1e0293ab3fc4cd3bf8f2306063d936))
* the time zone runs leave out the browser and e2e tests ([ddb29f9](https://github.com/petalo/legal-markdown-js/commit/ddb29f9e58cf2a7b4759b71f3601208c32b94f8e))

## [4.3.0](https://github.com/petalo/legal-markdown-js/compare/v4.2.1...v4.3.0) (2026-03-07)

### Features

- **playground:** make legal-md playground self-contained in compiled binary
  ([#177](https://github.com/petalo/legal-markdown-js/issues/177))
  ([9a88f61](https://github.com/petalo/legal-markdown-js/commit/9a88f610b5a4663226b5ed2e1bf39e52849a5d59))

## [4.2.1](https://github.com/petalo/legal-markdown-js/compare/v4.2.0...v4.2.1) (2026-03-07)

### Bug Fixes

- route all processing diagnostic output to stderr
  ([#176](https://github.com/petalo/legal-markdown-js/issues/176))
  ([95f661b](https://github.com/petalo/legal-markdown-js/commit/95f661bd255b0fb2b5a11f91cefc711830789e08))

### Documentation

- improve README structure and accuracy
  ([#175](https://github.com/petalo/legal-markdown-js/issues/175))
  ([387ca44](https://github.com/petalo/legal-markdown-js/commit/387ca44b19594a222f6c3830c736baf1fce1765d))

## [4.2.0](https://github.com/petalo/legal-markdown-js/compare/v4.1.0...v4.2.0) (2026-03-07)

### Features

- add CLI flag for printing llms.txt
  ([#174](https://github.com/petalo/legal-markdown-js/issues/174))
  ([0da0722](https://github.com/petalo/legal-markdown-js/commit/0da0722ddd1d2f706769736b0e538e529fed5cd0))

## [4.1.0](https://github.com/petalo/legal-markdown-js/compare/v4.0.1...v4.1.0) (2026-03-06)

### Features

- add .docx and .pdf download buttons to playground toolbar
  ([#173](https://github.com/petalo/legal-markdown-js/issues/173))
  ([194e7d0](https://github.com/petalo/legal-markdown-js/commit/194e7d0939b25bd52b3a7f0771e10fa00d17e5a4))

## [4.0.1](https://github.com/petalo/legal-markdown-js/compare/v4.0.0...v4.0.1) (2026-03-06)

### Bug Fixes

- **build:** add chmod step for CLI bin executables after tsc compilation
  ([8c5590f](https://github.com/petalo/legal-markdown-js/commit/8c5590f156745b9bbe4e17868f4485bb7945d79c))

## [4.0.0](https://github.com/petalo/legal-markdown-js/compare/v3.5.0...v4.0.0) (2026-03-06)

### ⚠ BREAKING CHANGES

- v4 release - pipeline consolidation, DOCX/PDF, and playground overhaul (#160)

### Features

- v4 release - pipeline consolidation, DOCX/PDF, and playground overhaul
  ([#160](https://github.com/petalo/legal-markdown-js/issues/160))
  ([55c7738](https://github.com/petalo/legal-markdown-js/commit/55c77387272cf2f61b79acd6467fe685ad548855))

### Documentation

- **playground:** fix Pages paths and release Node runtime
  ([#172](https://github.com/petalo/legal-markdown-js/issues/172))
  ([f915997](https://github.com/petalo/legal-markdown-js/commit/f9159975dbc23899aba81e4ccdf29ef5e632fee3))

### Tests

- add math helpers module and fix 24 skipped tests for v4.0 preparation
  ([#158](https://github.com/petalo/legal-markdown-js/issues/158))
  ([9913c0e](https://github.com/petalo/legal-markdown-js/commit/9913c0e4cba9e0788691f33e3b3909eb4e2c7b44)),
  closes [#142](https://github.com/petalo/legal-markdown-js/issues/142)

### Continuous Integration

- re-trigger release workflow
  ([e55b98a](https://github.com/petalo/legal-markdown-js/commit/e55b98aa45bf1c863d1d2836e6653045b066df9d))

## 3.5.0 (2025-10-28)

- feat: formalize Phase 2 string transformations in pipeline (#149) (#157)
  ([83c8f9c](https://github.com/petalo/legal-markdown-js/commit/83c8f9c)),
  closes [#149](https://github.com/petalo/legal-markdown-js/issues/149)
  [#157](https://github.com/petalo/legal-markdown-js/issues/157)
  [#149](https://github.com/petalo/legal-markdown-js/issues/149)
  [#149](https://github.com/petalo/legal-markdown-js/issues/149)
- test: comprehensive Handlebars test coverage for v4.0 preparation (#156)
  ([42ed564](https://github.com/petalo/legal-markdown-js/commit/42ed564)),
  closes [#156](https://github.com/petalo/legal-markdown-js/issues/156)
  [#142](https://github.com/petalo/legal-markdown-js/issues/142)
- docs: finalize Handlebars migration documentation for Issue #142
  ([af12637](https://github.com/petalo/legal-markdown-js/commit/af12637)),
  closes [#142](https://github.com/petalo/legal-markdown-js/issues/142)
  [#142](https://github.com/petalo/legal-markdown-js/issues/142)
  [#142](https://github.com/petalo/legal-markdown-js/issues/142)
  [#142](https://github.com/petalo/legal-markdown-js/issues/142)

## <small>3.4.4 (2025-10-26)</small>

- fix: preserve underscores in Handlebars variable names (#151)
  ([9ba8ab4](https://github.com/petalo/legal-markdown-js/commit/9ba8ab4)),
  closes [#151](https://github.com/petalo/legal-markdown-js/issues/151)
  [#147](https://github.com/petalo/legal-markdown-js/issues/147)

## <small>3.4.3 (2025-10-26)</small>

- fix: add comprehensive Handlebars tests + enable ISO date parsing
  ([5751345](https://github.com/petalo/legal-markdown-js/commit/5751345)),
  closes [#148](https://github.com/petalo/legal-markdown-js/issues/148)
  [#142](https://github.com/petalo/legal-markdown-js/issues/142)
  [#149](https://github.com/petalo/legal-markdown-js/issues/149)

## <small>3.4.2 (2025-10-23)</small>

- fix: eliminate flaky Puppeteer tests with sequential execution (#146)
  ([22e04ca](https://github.com/petalo/legal-markdown-js/commit/22e04ca)),
  closes [#146](https://github.com/petalo/legal-markdown-js/issues/146)
  [#144](https://github.com/petalo/legal-markdown-js/issues/144)

## <small>3.4.1 (2025-10-23)</small>

- fix: preserve special object types during frontmatter merge (#145)
  ([9c53242](https://github.com/petalo/legal-markdown-js/commit/9c53242)),
  closes [#145](https://github.com/petalo/legal-markdown-js/issues/145)
  [#141](https://github.com/petalo/legal-markdown-js/issues/141)
- refactor: implement 5-phase plugin pipeline with comprehensive test coverage
  (#143)
  ([d4c8534](https://github.com/petalo/legal-markdown-js/commit/d4c8534)),
  closes [#143](https://github.com/petalo/legal-markdown-js/issues/143)
  [#120](https://github.com/petalo/legal-markdown-js/issues/120)
  [#139](https://github.com/petalo/legal-markdown-js/issues/139)
  [#119](https://github.com/petalo/legal-markdown-js/issues/119)
  [#121](https://github.com/petalo/legal-markdown-js/issues/121)
  [#120](https://github.com/petalo/legal-markdown-js/issues/120)
  [#142](https://github.com/petalo/legal-markdown-js/issues/142)
  [#142](https://github.com/petalo/legal-markdown-js/issues/142)

## 3.4.0 (2025-10-19)

- feat: add version display in PDF footers and fix header/footer regression
  (#134)
  ([9db9a2c](https://github.com/petalo/legal-markdown-js/commit/9db9a2c)),
  closes [#134](https://github.com/petalo/legal-markdown-js/issues/134)

## <small>3.3.4 (2025-10-19)</small>

- fix: add confusable symbols checker script (#133)
  ([b873a0d](https://github.com/petalo/legal-markdown-js/commit/b873a0d)),
  closes [#133](https://github.com/petalo/legal-markdown-js/issues/133)
- refactor: implement 3-phase pipeline with HTML reuse optimization (#132)
  ([79f3539](https://github.com/petalo/legal-markdown-js/commit/79f3539)),
  closes [#132](https://github.com/petalo/legal-markdown-js/issues/132)
  [#131](https://github.com/petalo/legal-markdown-js/issues/131)
  [#131](https://github.com/petalo/legal-markdown-js/issues/131)
  [#132](https://github.com/petalo/legal-markdown-js/issues/132)

## <small>3.3.3 (2025-10-08)</small>

- fix: remove FTUX feature to resolve CLI initialization issues (#124)
  ([3ab7bf2](https://github.com/petalo/legal-markdown-js/commit/3ab7bf2)),
  closes [#124](https://github.com/petalo/legal-markdown-js/issues/124)

## <small>3.3.2 (2025-10-07)</small>

- fix: process mixins and headers correctly in imported files (#123)
  ([2dc13f2](https://github.com/petalo/legal-markdown-js/commit/2dc13f2)),
  closes [#123](https://github.com/petalo/legal-markdown-js/issues/123)
  [#119](https://github.com/petalo/legal-markdown-js/issues/119)
  [#119](https://github.com/petalo/legal-markdown-js/issues/119)
  [#119](https://github.com/petalo/legal-markdown-js/issues/119)
  [#119](https://github.com/petalo/legal-markdown-js/issues/119)
  [#119](https://github.com/petalo/legal-markdown-js/issues/119)
  [#119](https://github.com/petalo/legal-markdown-js/issues/119)
- test: parametrize test timeouts to handle slower CI environments (#113)
  ([b91fd46](https://github.com/petalo/legal-markdown-js/commit/b91fd46)),
  closes [#113](https://github.com/petalo/legal-markdown-js/issues/113)

## <small>3.3.1 (2025-10-02)</small>

- fix: prevent underscore escaping in markdown output (#112)
  ([a39298d](https://github.com/petalo/legal-markdown-js/commit/a39298d)),
  closes [#112](https://github.com/petalo/legal-markdown-js/issues/112)
- test: add comprehensive edge case tests + fix underscore parsing issue (#111)
  ([4a9c037](https://github.com/petalo/legal-markdown-js/commit/4a9c037)),
  closes [#111](https://github.com/petalo/legal-markdown-js/issues/111)

## 3.3.0 (2025-10-01)

- feat: add signature lines detection and styling (#110)
  ([e5b96be](https://github.com/petalo/legal-markdown-js/commit/e5b96be)),
  closes [#110](https://github.com/petalo/legal-markdown-js/issues/110)
  [#000](https://github.com/petalo/legal-markdown-js/issues/000)
  [#000](https://github.com/petalo/legal-markdown-js/issues/000)
- Refactor playground and enhance date formatting (#109)
  ([3f96be7](https://github.com/petalo/legal-markdown-js/commit/3f96be7)),
  closes [#109](https://github.com/petalo/legal-markdown-js/issues/109)

## <small>3.2.3 (2025-09-29)</small>

- fix: resolve cross-reference field tracking and processing issues (#108)
  ([0ddca47](https://github.com/petalo/legal-markdown-js/commit/0ddca47)),
  closes [#108](https://github.com/petalo/legal-markdown-js/issues/108)

## <small>3.2.2 (2025-09-25)</small>

- fix: process Roman numerals (%R, %r) in all cross-reference levels (#105)
  ([27de7cd](https://github.com/petalo/legal-markdown-js/commit/27de7cd)),
  closes [#105](https://github.com/petalo/legal-markdown-js/issues/105)

## <small>3.2.1 (2025-09-01)</small>

- fix: enable variable processing inside code blocks by default (#88)
  ([b5bf890](https://github.com/petalo/legal-markdown-js/commit/b5bf890)),
  closes [#88](https://github.com/petalo/legal-markdown-js/issues/88)

## 3.2.0 (2025-08-28)

- feat: dynamic CLI version reading from package.json (#87)
  ([559dc67](https://github.com/petalo/legal-markdown-js/commit/559dc67)),
  closes [#87](https://github.com/petalo/legal-markdown-js/issues/87)

## <small>3.1.7 (2025-08-07)</small>

- fix: resolve ESLint and Prettier quote conflict
  ([f21fe68](https://github.com/petalo/legal-markdown-js/commit/f21fe68))

## <small>3.1.6 (2025-08-07)</small>

- perf: improve test timeout handling for CI environments
  ([e706417](https://github.com/petalo/legal-markdown-js/commit/e706417))
- docs: clean up install script output by removing decorative completion message
  ([5f82602](https://github.com/petalo/legal-markdown-js/commit/5f82602))

## <small>3.1.5 (2025-08-07)</small>

- fix: Show relative paths in interactive file selector for cleaner UI (#67)
  ([679efb6](https://github.com/petalo/legal-markdown-js/commit/679efb6)),
  closes [#67](https://github.com/petalo/legal-markdown-js/issues/67)

## <small>3.1.4 (2025-08-07)</small>

- fix: reduce PDF Generator verbosity by replacing console.log with logger (#66)
  ([c787d06](https://github.com/petalo/legal-markdown-js/commit/c787d06)),
  closes [#66](https://github.com/petalo/legal-markdown-js/issues/66)

## <small>3.1.3 (2025-08-06)</small>

- fix: resolve test concurrency and Chrome detection issues for npm deployment
  (#64) ([51ef397](https://github.com/petalo/legal-markdown-js/commit/51ef397)),
  closes [#64](https://github.com/petalo/legal-markdown-js/issues/64)

## <small>3.1.2 (2025-08-06)</small>

- fix: resolve macOS PDF generation and Homebrew installation issues (#63)
  ([10a9db2](https://github.com/petalo/legal-markdown-js/commit/10a9db2)),
  closes [#63](https://github.com/petalo/legal-markdown-js/issues/63)

## <small>3.1.1 (2025-08-06)</small>

- fix: resolve FTUX configuration validation issues
  ([4e180d0](https://github.com/petalo/legal-markdown-js/commit/4e180d0))
- Enhanced FTUX with macOS installer and improved config validation (#62)
  ([279770b](https://github.com/petalo/legal-markdown-js/commit/279770b)),
  closes [#62](https://github.com/petalo/legal-markdown-js/issues/62)

## 3.1.0 (2025-08-06)

- feat: enhance interactive CLI with force commands automation and optimizations
  (#61) ([7085d14](https://github.com/petalo/legal-markdown-js/commit/7085d14)),
  closes [#61](https://github.com/petalo/legal-markdown-js/issues/61)

## <small>3.0.3 (2025-08-02)</small>

- fix: prevent indented headers from becoming code blocks in HTML/PDF (#50)
  ([1a92de1](https://github.com/petalo/legal-markdown-js/commit/1a92de1)),
  closes [#50](https://github.com/petalo/legal-markdown-js/issues/50)

## <small>3.0.2 (2025-08-02)</small>

- fix: correctly handle empty string vs undefined in header level definitions
  (#49) ([bed33e1](https://github.com/petalo/legal-markdown-js/commit/bed33e1)),
  closes [#49](https://github.com/petalo/legal-markdown-js/issues/49)
- docs: add missing v3.0.0 changelog entry with breaking changes
  ([3f305af](https://github.com/petalo/legal-markdown-js/commit/3f305af))

## <small>3.0.1 (2025-08-02)</small>

- fix: use temp directories in interactive CLI tests instead of creating
  test-fixtures in root (#48)
  ([9172b1c](https://github.com/petalo/legal-markdown-js/commit/9172b1c)),
  closes [#48](https://github.com/petalo/legal-markdown-js/issues/48)
- chore: update version to 3.0.0 and fix semantic-release configuration
  ([20657e6](https://github.com/petalo/legal-markdown-js/commit/20657e6))

## 3.0.0 (2025-08-02)

### ⚠ BREAKING CHANGES

- **remark migration**: Internal processing pipeline migrated to AST-based
  remark system
- **API changes**: Some internal APIs have changed for enhanced performance
- **field tracking**: Field tracking implementation updated for better accuracy

### Features

- **remark integration**: Complete remark migration with enhanced features and
  modern architecture (#47)
  ([a4dae11](https://github.com/petalo/legal-markdown-js/commit/a4dae11))
- **CLI integration**: Add --headers flag for auto-populating YAML front matter
- **remark processor**: Implement complete Legal Markdown processor using
  unified/remark
- **plugin architecture**: Export centralized plugin registry for consistent
  imports
- **API extensions**: Export processLegalMarkdownWithRemark for public API
- **enhanced testing**: Add comprehensive noIndent integration tests and
  enhanced coverage
- **documentation**: Update core system architecture and processing pipeline
  documentation

### Performance Improvements

- **AST processing**: Modern AST-based document processing with remark
- **single pipeline**: Combine all Legal Markdown plugins in single processing
  pipeline
- **field tracking**: Automatic field tracking integration with clearing
- **debugging**: Include debugging capabilities and error handling

### Documentation

- **architecture**: Complete remark integration architecture guide
- **processing**: Enhanced processing pipeline documentation
- **migration**: Comprehensive migration guide for remark system

## <small>2.16.3 (2025-07-31)</small>

- fix: unify archive directory behavior to be project-relative (#46)
  ([c7db8f5](https://github.com/petalo/legal-markdown-js/commit/c7db8f5)),
  closes [#46](https://github.com/petalo/legal-markdown-js/issues/46)
- ⚡ Optimize test performance by 60% with threading and smart timeouts (#44)
  ([3d0941e](https://github.com/petalo/legal-markdown-js/commit/3d0941e)),
  closes [#44](https://github.com/petalo/legal-markdown-js/issues/44)

## <small>2.16.2 (2025-07-31)</small>

- Merge branch 'fix/webpack-umd-export-configuration'
  ([70036a5](https://github.com/petalo/legal-markdown-js/commit/70036a5))
- fix: resolve webpack UMD export configuration for native browser compatibility
  ([0f0ab2e](https://github.com/petalo/legal-markdown-js/commit/0f0ab2e))

## <small>2.16.1 (2025-07-31)</small>

- fix: resolve playground compatibility issues with
  processLegalMarkdownWithRemark functions
  ([5eea375](https://github.com/petalo/legal-markdown-js/commit/5eea375))

## 2.16.0 (2025-07-31)

- feat: implement First-Time User Experience (FTUX) for interactive CLI (#43)
  ([cd6e440](https://github.com/petalo/legal-markdown-js/commit/cd6e440)),
  closes [#43](https://github.com/petalo/legal-markdown-js/issues/43)

## 2.15.0 (2025-07-31)

- fix: comprehensive CLI interactive fixes - duplicated output, imports,
  archiving
  ([b06cd54](https://github.com/petalo/legal-markdown-js/commit/b06cd54))
- fix: correct CLI path references in test files after ESM migration
  ([2b7d5d4](https://github.com/petalo/legal-markdown-js/commit/2b7d5d4))
- fix: correct JSDoc violations in src/ files to comply with
  DEVELOPMENT-GUIDELINES.md
  ([775a420](https://github.com/petalo/legal-markdown-js/commit/775a420))
- fix: correct JSDoc violations in tests/ files to comply with
  DEVELOPMENT-GUIDELINES.md
  ([01c05c8](https://github.com/petalo/legal-markdown-js/commit/01c05c8))
- fix: correct web playground and browser entry point ESM compatibility
  ([96e8684](https://github.com/petalo/legal-markdown-js/commit/96e8684))
- fix: resolve CLI test failures and deprecated callback usage
  ([52fb577](https://github.com/petalo/legal-markdown-js/commit/52fb577))
- fix: resolve ESM compatibility issues in build scripts
  ([dd88934](https://github.com/petalo/legal-markdown-js/commit/dd88934))
- fix: resolve ESM compatibility issues in build scripts
  ([3975503](https://github.com/petalo/legal-markdown-js/commit/3975503))
- fix: resolve highlight.css embedding regression in ESM builds
  ([94880ee](https://github.com/petalo/legal-markdown-js/commit/94880ee))
- fix: update CSS classes for remark migration compatibility
  ([e6cf3c2](https://github.com/petalo/legal-markdown-js/commit/e6cf3c2))
- feat: add comprehensive remark-based Legal Markdown processor
  ([ce5e54a](https://github.com/petalo/legal-markdown-js/commit/ce5e54a))
- feat: enhance build system with ESM-compatible scripts and dual build support
  ([fc91ab2](https://github.com/petalo/legal-markdown-js/commit/fc91ab2))
- feat: implement comprehensive remark plugin architecture for Legal Markdown
  ([c0afc8f](https://github.com/petalo/legal-markdown-js/commit/c0afc8f))
- feat: implement ESM migration foundation with dual ESM/CJS build support
  ([39124b2](https://github.com/petalo/legal-markdown-js/commit/39124b2))
- feat: migrate from Jest to Vitest for improved ESM compatibility and
  performance
  ([e0956b1](https://github.com/petalo/legal-markdown-js/commit/e0956b1))
- feat: migrate to remark ecosystem and Vitest for AST-based processing (#42)
  ([3f081d3](https://github.com/petalo/legal-markdown-js/commit/3f081d3)),
  closes [#42](https://github.com/petalo/legal-markdown-js/issues/42)
- feat: reorganize utilities and enhance type system for remark migration
  ([e0aa0bb](https://github.com/petalo/legal-markdown-js/commit/e0aa0bb))
- feat: update legacy processors with ESM compatibility and improved
  documentation
  ([1ca0771](https://github.com/petalo/legal-markdown-js/commit/1ca0771))
- style: fix Prettier formatting in esm-utils.ts
  ([dde948a](https://github.com/petalo/legal-markdown-js/commit/dde948a))
- refactor: address GitHub Copilot security and architecture feedback
  ([75c5fb3](https://github.com/petalo/legal-markdown-js/commit/75c5fb3))
- docs: add markdownlint directive to disable specific rule in features guide
  ([91121d2](https://github.com/petalo/legal-markdown-js/commit/91121d2))
- docs: add missing comma in markdownlint configuration
  ([35529ac](https://github.com/petalo/legal-markdown-js/commit/35529ac))
- docs: enhance generate-readmes.js with comprehensive JSDoc documentation
  ([7bf1ba5](https://github.com/petalo/legal-markdown-js/commit/7bf1ba5))
- docs: major documentation reorganization and comprehensive migration guide
  ([f55f6a8](https://github.com/petalo/legal-markdown-js/commit/f55f6a8))
- docs: reorganize ARCHITECTURE.md into modular structure
  ([9b54a84](https://github.com/petalo/legal-markdown-js/commit/9b54a84))
- docs: update CLI-REFERENCE.md with missing options and frontmatter merging
  ([8c8d9c9](https://github.com/petalo/legal-markdown-js/commit/8c8d9c9))
- chore: add .htmlhintignore configuration
  ([4070f0d](https://github.com/petalo/legal-markdown-js/commit/4070f0d))
- chore: add markdownlint configuration for sibling headers
  ([341957b](https://github.com/petalo/legal-markdown-js/commit/341957b))
- chore: update .gitignore with additional exclusion patterns
  ([791e369](https://github.com/petalo/legal-markdown-js/commit/791e369))

## <small>2.14.2 (2025-07-29)</small>

- fix: prevent malformed frontmatter comments from appearing as H1 headers (#40)
  ([e54125c](https://github.com/petalo/legal-markdown-js/commit/e54125c)),
  closes [#40](https://github.com/petalo/legal-markdown-js/issues/40)

## <small>2.14.1 (2025-07-29)</small>

- fix: prevent duplicate success messages in interactive CLI (#39)
  ([7bf6253](https://github.com/petalo/legal-markdown-js/commit/7bf6253)),
  closes [#39](https://github.com/petalo/legal-markdown-js/issues/39)

## 2.14.0 (2025-07-29)

- feat: add automatic cross-references metadata generation (#38)
  ([0286339](https://github.com/petalo/legal-markdown-js/commit/0286339)),
  closes [#38](https://github.com/petalo/legal-markdown-js/issues/38)

## 2.13.0 (2025-07-29)

- feat: add support for uppercase Roman numerals (%R) (#37)
  ([5031f59](https://github.com/petalo/legal-markdown-js/commit/5031f59)),
  closes [#37](https://github.com/petalo/legal-markdown-js/issues/37)
- docs: improve JSDoc documentation and eliminate TypeDoc warnings (#36)
  ([efa46b8](https://github.com/petalo/legal-markdown-js/commit/efa46b8)),
  closes [#36](https://github.com/petalo/legal-markdown-js/issues/36)

## <small>2.12.1 (2025-07-29)</small>

- fix: improve CLI console output formatting and eliminate duplicates (#35)
  ([68bb465](https://github.com/petalo/legal-markdown-js/commit/68bb465)),
  closes [#35](https://github.com/petalo/legal-markdown-js/issues/35)

## 2.12.0 (2025-07-28)

- feat: separate field tracking from highlighting and restore dual output
  generation (#34)
  ([79fe2cd](https://github.com/petalo/legal-markdown-js/commit/79fe2cd)),
  closes [#34](https://github.com/petalo/legal-markdown-js/issues/34)
- test: add smart test execution to pre-commit hooks
  ([cd619d1](https://github.com/petalo/legal-markdown-js/commit/cd619d1))

## 2.11.0 (2025-07-28)

- feat: implement frontmatter merging system for imports (#33)
  ([2cdaefe](https://github.com/petalo/legal-markdown-js/commit/2cdaefe)),
  closes [#33](https://github.com/petalo/legal-markdown-js/issues/33)

## 2.10.0 (2025-07-28)

- Merge pull request #32 from petalo/feat/store-processed-documents
  ([282fe4c](https://github.com/petalo/legal-markdown-js/commit/282fe4c)),
  closes [#32](https://github.com/petalo/legal-markdown-js/issues/32)
- fix: add null safety checks for archive result paths
  ([dcf0640](https://github.com/petalo/legal-markdown-js/commit/dcf0640))
- fix: remove PDF/HTML generation from archive integration tests
  ([f7f0652](https://github.com/petalo/legal-markdown-js/commit/f7f0652))
- feat: implement smart archiving system for source files
  ([50a6232](https://github.com/petalo/legal-markdown-js/commit/50a6232))

## 2.9.0 (2025-07-28)

- feat: improve .env discovery and add user-friendly setup tools (#31)
  ([06d632b](https://github.com/petalo/legal-markdown-js/commit/06d632b)),
  closes [#31](https://github.com/petalo/legal-markdown-js/issues/31)

## <small>2.8.1 (2025-07-28)</small>

- Merge pull request #30 from petalo/hotfix/dotenv-dependency
  ([5d22ef6](https://github.com/petalo/legal-markdown-js/commit/5d22ef6)),
  closes [#30](https://github.com/petalo/legal-markdown-js/issues/30)
- fix: move dotenv from devDependencies to dependencies
  ([9b515b6](https://github.com/petalo/legal-markdown-js/commit/9b515b6))

## 2.8.0 (2025-07-28)

- Merge branch 'main' into feat/interactive-cli
  ([63a9e81](https://github.com/petalo/legal-markdown-js/commit/63a9e81))
- Merge pull request #29 from petalo/feat/interactive-cli
  ([424d932](https://github.com/petalo/legal-markdown-js/commit/424d932)),
  closes [#29](https://github.com/petalo/legal-markdown-js/issues/29)
- refactor: address Copilot review suggestions
  ([c209f73](https://github.com/petalo/legal-markdown-js/commit/c209f73))
- feat: add interactive CLI with guided prompts and comprehensive testing
  ([d471ede](https://github.com/petalo/legal-markdown-js/commit/d471ede))

## 2.7.0 (2025-07-27)

- Merge branch 'main' into docs/playground-styles
  ([6c2cc3e](https://github.com/petalo/legal-markdown-js/commit/6c2cc3e))
- Merge pull request #28 from petalo/docs/playground-styles
  ([70c3016](https://github.com/petalo/legal-markdown-js/commit/70c3016)),
  closes [#28](https://github.com/petalo/legal-markdown-js/issues/28)
- feat: include all commit types in changelog when version bumps
  ([ced8181](https://github.com/petalo/legal-markdown-js/commit/ced8181))
- docs(build): improve build script logging for deployment status
  ([168ddd8](https://github.com/petalo/legal-markdown-js/commit/168ddd8))

## [2.6.4](https://github.com/petalo/legal-markdown-js/compare/v2.6.3...v2.6.4) (2025-07-27)

### Bug Fixes

- **playground:** address Copilot security and error handling suggestions
  ([df5ed04](https://github.com/petalo/legal-markdown-js/commit/df5ed04ea05cac7af155b2aa42533d1963bdb7bc))

## [2.6.3](https://github.com/petalo/legal-markdown-js/compare/v2.6.2...v2.6.3) (2025-07-27)

### Bug Fixes

- resolve CSS paths relative to STYLES_DIR environment variable
  ([#26](https://github.com/petalo/legal-markdown-js/issues/26))
  ([80c25d1](https://github.com/petalo/legal-markdown-js/commit/80c25d17111ad8028edcab0c2a1e673b811d01bf))

## [2.6.2](https://github.com/petalo/legal-markdown-js/compare/v2.6.1...v2.6.2) (2025-07-27)

### Bug Fixes

- preserve HTML spans in code blocks when field tracking is enabled
  ([#25](https://github.com/petalo/legal-markdown-js/issues/25))
  ([8cdec2d](https://github.com/petalo/legal-markdown-js/commit/8cdec2da7033cb06f601cbd4dea9478a83b3e566))

## [2.6.1](https://github.com/petalo/legal-markdown-js/compare/v2.6.0...v2.6.1) (2025-07-27)

### Bug Fixes

- use DEFAULT_INPUT_DIR and DEFAULT_OUTPUT_DIR environment variables in CLI
  ([f625ebc](https://github.com/petalo/legal-markdown-js/commit/f625ebc8ae89dcea2ee0a9d43f0eaf473afc6452))
- use DEFAULT_INPUT_DIR and DEFAULT_OUTPUT_DIR environment vars
  ([5009627](https://github.com/petalo/legal-markdown-js/commit/500962716b640577555ff6eb3f9b376c27c1677a)),
  closes [#24](https://github.com/petalo/legal-markdown-js/issues/24)

# [2.6.0](https://github.com/petalo/legal-markdown-js/compare/v2.5.0...v2.6.0) (2025-07-27)

### Features

- add Spanish date format to DateFormats
  ([e8de026](https://github.com/petalo/legal-markdown-js/commit/e8de0261ed48a6f1fce34874ef85b69403b4acfc)),
  closes [#23](https://github.com/petalo/legal-markdown-js/issues/23)
- add Spanish date format to DateFormats
  ([3d22281](https://github.com/petalo/legal-markdown-js/commit/3d2228126ba9e305259b5fb04ffd21175148f7fa))

# [2.5.0](https://github.com/petalo/legal-markdown-js/compare/v2.4.0...v2.5.0) (2025-07-27)

### Features

- implement modern pipeline architecture with AST-based processing
  ([0a9d04e](https://github.com/petalo/legal-markdown-js/commit/0a9d04eee41504cd05ee157287fc4cff17718ce8))
- implement modern pipeline architecture with AST-based processing
  ([#20](https://github.com/petalo/legal-markdown-js/issues/20))
  ([3147475](https://github.com/petalo/legal-markdown-js/commit/3147475ebbc437a52f70d078cf9c33638c8a63b1))

# [2.4.0](https://github.com/petalo/legal-markdown-js/compare/v2.3.0...v2.4.0) (2025-07-26)

### Bug Fixes

- correct double periods in cross-reference test expectations
  ([65ef15b](https://github.com/petalo/legal-markdown-js/commit/65ef15b91575bb4ce2e3633b313a90c5b5f5c46d))

### Features

- reimplement cross-references to match Ruby specification
  ([2ac491e](https://github.com/petalo/legal-markdown-js/commit/2ac491e3b781f34ad518fff59b003e3e9deec095))

# [2.3.0](https://github.com/petalo/legal-markdown-js/compare/v2.2.0...v2.3.0) (2025-07-26)

### Features

- implement complete template loops with dot notation support
  ([076de84](https://github.com/petalo/legal-markdown-js/commit/076de84107d9c008c138542a71d5bc06ebda8b73))

# [2.2.0](https://github.com/petalo/legal-markdown-js/compare/v2.1.0...v2.2.0) (2025-07-26)

### Features

- implement environment-based path configuration system
  ([#18](https://github.com/petalo/legal-markdown-js/issues/18))
  ([9af1007](https://github.com/petalo/legal-markdown-js/commit/9af1007ca2bbdf61b20be8d3e5c48a174b91bad9))

# [2.1.0](https://github.com/petalo/legal-markdown-js/compare/v2.0.1...v2.1.0) (2025-07-26)

### Features

- complete PDF logo system with external URL support
  ([#17](https://github.com/petalo/legal-markdown-js/issues/17))
  ([68b8f52](https://github.com/petalo/legal-markdown-js/commit/68b8f52d3c17ac3ab355eb0a5b8d4d718d9b3a02))

## [2.0.1](https://github.com/petalo/legal-markdown-js/compare/v2.0.0...v2.0.1) (2025-07-26)

### Bug Fixes

- correct workflow triggers for release and package upload jobs
  ([6a00a92](https://github.com/petalo/legal-markdown-js/commit/6a00a92277b469a7ed9b333a67f9542a831dc909))

# [2.0.0](https://github.com/petalo/legal-markdown-js/compare/v1.5.1...v2.0.0) (2025-07-26)

### Bug Fixes

- configure semantic-release for protected branch compatibility
  ([20870d5](https://github.com/petalo/legal-markdown-js/commit/20870d57cafd009dc1b7f314176e3055ac10d276))
- disable footer-max-line-length rule for semantic-release compatibility
  ([7368a03](https://github.com/petalo/legal-markdown-js/commit/7368a03b03b771f75d466fc6511b9385b8d0f7ce))
- resolve CLI module path resolution errors
  ([1cd3a56](https://github.com/petalo/legal-markdown-js/commit/1cd3a566522ed8f142ebe932c80fb60618e708fd))

### Features

- implement force_commands for document-driven configuration
  ([#14](https://github.com/petalo/legal-markdown-js/issues/14))
  ([6505f8d](https://github.com/petalo/legal-markdown-js/commit/6505f8db21b3b76b6e7670a54ea9c823778683ed))

### BREAKING CHANGES

- Documents can now override CLI options via force_commands

## [1.5.1](https://github.com/petalo/legal-markdown-js/compare/v1.5.0...v1.5.1) (2025-07-18)

### Bug Fixes

- resolve ESLint warnings in parseHelperArguments function
  ([b952985](https://github.com/petalo/legal-markdown-js/commit/b952985381527a03a5e03887b82d6e0d917cb116))

# [1.5.0](https://github.com/petalo/legal-markdown-js/compare/v1.4.0...v1.5.0) (2025-07-18)

### Features

- implement field tracking control system
  ([e07fc1f](https://github.com/petalo/legal-markdown-js/commit/e07fc1f1b8205dadb1271ce3a54ec85de87b3393))

# [1.4.0](https://github.com/petalo/legal-markdown-js/compare/v1.3.0...v1.4.0) (2025-07-18)

### Bug Fixes

- resolve ESLint warnings and CLI import functionality bug
  ([96428cb](https://github.com/petalo/legal-markdown-js/commit/96428cb26aac667f42216d0c6e6bed649ae0736e))
- resolve multiple critical bugs in core processing
  ([4e5f6fc](https://github.com/petalo/legal-markdown-js/commit/4e5f6fc11c7fc1de46057f8767128e6e79aba650))

### Features

- update playground with corrected features demo content
  ([af36ec0](https://github.com/petalo/legal-markdown-js/commit/af36ec0481b2afee90debf345f8e1071398ddd1b))

# [1.3.0](https://github.com/petalo/legal-markdown-js/compare/v1.2.0...v1.3.0) (2025-07-17)

### Features

- add repository link to playground header
  ([3d24408](https://github.com/petalo/legal-markdown-js/commit/3d24408288f0ceceb7df83995cf4f1372a7f6f12))

# [1.2.0](https://github.com/petalo/legal-markdown-js/compare/v1.1.1...v1.2.0) (2025-07-17)

### Features

- add GitHub Pages deployment for Legal Markdown playground
  ([25b14c9](https://github.com/petalo/legal-markdown-js/commit/25b14c9ac8e4967417cfc6d6f1f1e043f123e343))

## [1.1.1](https://github.com/petalo/legal-markdown-js/compare/v1.1.0...v1.1.1) (2025-07-17)

### Bug Fixes

- update Node.js version requirements and CI matrix
  ([c5acf3a](https://github.com/petalo/legal-markdown-js/commit/c5acf3a98076aa90eaf3794c276f1df905150763))

# [1.1.0](https://github.com/petalo/legal-markdown-js/compare/v1.0.1...v1.1.0) (2025-07-17)

### Features

- enhance package discoverability with additional keywords
  ([3e4cc5f](https://github.com/petalo/legal-markdown-js/commit/3e4cc5f0cc4fbc174e1e96dc83f6c1cfc2398847))

## [1.0.1](https://github.com/petalo/legal-markdown-js/compare/v1.0.0...v1.0.1) (2025-07-17)

### Bug Fixes

- update package description and force republication with correct metadata
  ([f000935](https://github.com/petalo/legal-markdown-js/commit/f000935a51b3b27dd8aa23d5f9ae6d370f52d8ad))

# 1.0.0 (2025-07-17)

### Bug Fixes

- add ESLint disable comments for remaining quote and indent issues
  ([3be2487](https://github.com/petalo/legal-markdown-js/commit/3be24870859fabddbec330630e105f2fc337d041))
- add ESLint disable comments to prevent quote formatting conflicts
  ([dc28c3e](https://github.com/petalo/legal-markdown-js/commit/dc28c3e873e8419c446d0ae2be404e33142eafe9))
- configure ESLint switch case indentation and VSCode TypeScript formatting
  ([a5e7a47](https://github.com/petalo/legal-markdown-js/commit/a5e7a47cc9b1bf34b5bf8d846d8edbdf75e95763))
- downgrade chalk to v4.1.2 for CommonJS compatibility
  ([7b10f6e](https://github.com/petalo/legal-markdown-js/commit/7b10f6eb1016866b43fd303ad0e66ccf296ec507))
- increase commitlint body-max-line-length for semantic-release compatibility
  ([2bff400](https://github.com/petalo/legal-markdown-js/commit/2bff4008f0bbca2346e2dfed8f81eff0b90d3623))
- resolve all ESLint formatting issues
  ([e68f5fa](https://github.com/petalo/legal-markdown-js/commit/e68f5fae694e4d788e652785e1b30d90d9b07858))
- resolve all ESLint formatting issues
  ([b18fec2](https://github.com/petalo/legal-markdown-js/commit/b18fec27ba1c80bcf29a1bb26548236bcb5fd158))
- update Node.js version to 20 for semantic-release compatibility
  ([0a72b14](https://github.com/petalo/legal-markdown-js/commit/0a72b14ace0150f6eded5cc1aa8d2021354211d2))
- upgrade [@typescript-eslint](https://github.com/typescript-eslint) to support
  TypeScript 5.8.3 and resolve all formatting issues
  ([bf5d0d0](https://github.com/petalo/legal-markdown-js/commit/bf5d0d00566b30dc536d2fc39e5682f94b469e34))

### Features

- enable automatic npm publishing with semantic-release
  ([4f100ff](https://github.com/petalo/legal-markdown-js/commit/4f100ff6bd5891f4481bda2d99b5a5418fa1870f))
- initial release of legal-markdown-js v1.0.0 - Node.js port of LegalMarkdown
  ([fa97a4e](https://github.com/petalo/legal-markdown-js/commit/fa97a4ed246289757cee43977c1a2c393ba7bd9d))

# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2025-07-17

### Added

- Initial implementation of LegalMarkdown JS with complete feature parity
- YAML front matter parsing and processing
- Header numbering system with automatic formatting
- Optional clauses processing with boolean logic
- Cross-references support for internal document linking
- Import functionality for modular document composition
- Metadata export capabilities for document analysis
- Command-line interface with comprehensive options
- Web interface with CSS editor and live preview
- TypeScript support with full type definitions
- Node.js API for programmatic usage
- Multiple output formats (HTML, PDF, Markdown)
- Template loops for array iteration
- Mixin system for helper functions
- Comprehensive test suite with unit, integration, and E2E tests
- CI/CD pipeline with GitHub Actions
- Automated releases with semantic-release
- Validation and error handling throughout the pipeline

### Features

- Complete compatibility with original LegalMarkdown Ruby implementation
- Browser-compatible UMD bundle for CDN usage
- Puppeteer-based PDF generation
- Extensible parser system with fallback support
- Field tracking for document analysis
- Batch processing capabilities
- LaTeX and RestructuredText parsing extensions
