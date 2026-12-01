# Golden fixtures

Golden fixtures send whole documents through `processLegalMarkdown` (exported
from `src/index.ts`, the library seam) and compare the result with a file on
disk. There are two kinds, kept in separate directories:

| Directory             | Runner              | What `expected.md` means                               | `UPDATE_GOLDEN`         |
| --------------------- | ------------------- | ------------------------------------------------------ | ----------------------- |
| `spec/`               | `spec.test.ts`      | The correct output, written and reviewed by hand       | Refused: the run aborts |
| `snapshots/markdown/` | `snapshots.test.ts` | What the code outputs today, defects included          | Allowed, diff justified |
| `snapshots/html/`     | `html.test.ts`      | Today's HTML `<body>` for five plain Markdown snippets | Allowed, diff justified |

The product decisions the spec expectations follow are in section 2 of
`docs/audits/fix-plan-2026-12-01.md`.

## How a fixture is compared

`harness.ts` holds the shared code. For each fixture directory it reads
`input.md` as is, applies `config.yaml`, calls
`processLegalMarkdown(input, { ...options, basePath: <fixtureDir> })` with the
clock fixed at `2026-03-04T12:00:00Z`, and checks:

- `expected.md` byte for byte. Line endings, trailing spaces and the final
  newline are part of the expectation; nothing is normalised. An output with a
  stray `\r` fails.
- `expected-metadata.yaml`, when present, against `result.metadata`. Dates are
  compared by value (as ISO strings): change a date in the file and the test
  turns red.

`.gitattributes` marks `spec/` and `snapshots/` as `-text` so Git never rewrites
their line endings (`124-crlf-input/input.md` is CRLF on purpose).
`.prettierignore` keeps Prettier away from both directories.

## Fixture layout

```text
tests/golden/spec/NN-category-name/
├── input.md                  # required
├── expected.md               # required
├── config.yaml               # optional
├── expected-metadata.yaml    # optional
└── imports/                  # optional, for @import cases
```

`snapshots/markdown/` uses the same layout. There is no `expected.html`: the
HTML generated from the AST, and its hand-written expectations, arrive with T45.

Name fixtures `NN-category-name`, with a number not used by another fixture of
the same directory. A snapshot that records today's output for a spec fixture
uses the same name as the spec fixture (its twin).

## `config.yaml`

```yaml
options: # passed to processLegalMarkdown (processor option keys only)
  enableFieldTracking: true
  noIndent: true

metadata: # merged over the input's frontmatter before processing
  key: value

expectedError: # the fixture expects processLegalMarkdown to reject
  pattern: 'some regex'

skip: # skip the fixture
  reason: 'why'

expectedFailure: # spec/ only: the expectation is right, the code is not yet
  task: T41
  reason: 'what is wrong today (audit and backlog IDs)'
```

Unknown keys are an error.

## Adding or changing a spec fixture

1. Create `spec/NN-category-name/` with `input.md`.
2. Write `expected.md` by hand from the decisions in the plan, not from the
   output. If the code does not produce it yet, add `expectedFailure` with the
   task that will fix it, and add the fixture to the list below.
3. Run `npx vitest run tests/golden/spec.test.ts`.
4. When a change to the code changes a spec output, edit `expected.md` by hand
   in the same PR and say in the PR why the new output is the correct one.

`expectedFailure` runs the test with `it.fails`: it stays green while the output
differs and turns red as soon as it matches. The task named in it must then
delete the `expectedFailure` block, and delete the snapshot twin if there is
one.

## Regenerating snapshots

```bash
UPDATE_GOLDEN=1 npx vitest run tests/golden/snapshots.test.ts tests/golden/html.test.ts
```

Snapshots are characterisation: they catch unintended changes, they do not say
the output is right. A PR that regenerates one shows the diff and explains it.
Never point `UPDATE_GOLDEN` at `spec.test.ts`; it refuses to run.

## Expected failures

Each of these spec fixtures has a hand-written expectation the code does not
meet yet. The task in the second column turns it green and removes the marker.

| Fixture                               | Task | What is wrong today                                                                   |
| ------------------------------------- | ---- | ------------------------------------------------------------------------------------- |
| `83-bom-utf8-handling`                | T31  | A leading BOM hides the frontmatter: YAML printed in the body, fields unresolved      |
| `93-helpers-number`                   | T33  | `numberToWords` prints a doubled space before "and"                                   |
| `50-frontmatter-import-single`        | T40  | Imported frontmatter never reaches the template pass                                  |
| `51-frontmatter-import-nested`        | T40  | Same, plus the nested import fuses the document into one line                         |
| `52-frontmatter-conflict-source-wins` | T40  | Imported frontmatter is not merged by leaf                                            |
| `53-frontmatter-nested-objects`       | T40  | Imported frontmatter is not merged by leaf                                            |
| `54-frontmatter-arrays-atomic`        | T40  | Imported frontmatter is not merged                                                    |
| `55-frontmatter-type-mismatches`      | T40  | Imported frontmatter is not merged                                                    |
| `56-frontmatter-force-commands`       | T40  | Imported frontmatter is not merged                                                    |
| `61-frontmatter-reserved-fields`      | T40  | Imported frontmatter is not merged                                                    |
| `124-crlf-input`                      | T40  | CRLF input: legal headers not converted, `\r` leaks into the output                   |
| `13-optional-clauses-subs`            | T41  | A nested clause leaves `\[...]{show_outer}` as literal text                           |
| `67-large-document-stress`            | T41  | `[...]{true}` deletes the clause                                                      |
| `101-helpers-case-converters`         | T41  | Fields inside code spans are substituted and wrapped in tracking spans                |
| `122-field-escape-and-code`           | T41  | `\{{party}}` leaks `**LMESC_0**`; fields in inline code and fences are substituted    |
| `123-clause-expressions`              | T41  | Every non-flat condition deletes its clause; `[{{key}}text]` is printed literally     |
| `121-markdown-escapes-and-email`      | T45  | `snake\_case` loses its escape; an email address becomes a link                       |
| `36-headers-with-crossrefs`           | T47  | `l. \|key\| Title` is not a key definition (and breaks the header's level and format) |
| `65-crossrefs-body-text`              | T47  | `l. \|key\| Title` is not a key definition                                            |
| `66-mixed-features-combo`             | T47  | `l. \|key\| Title` is not a key definition                                            |
| `99-integration-all-features`         | T47  | Needs T40 (imported frontmatter) and T47 (key definitions); green after both          |
| `105-crossref-misplaced-key`          | T47  | Key definition position, reference prefix and the in-document warning badge           |

## Classification of the 34 fixtures that pinned defective output

Audit finding C79 (backlog F48) found 34 of the 64 fixtures recording a defect
as the expected output. For each one: what section 2 of the plan says the output
must be, which task fixes it, and where the fixture lives now. "Twin" means a
spec fixture with that output plus a snapshot of today's output under the same
name.

| Fixture                                | Defect pinned (audit ID)                                                                               | Correct output per section 2                                                                                                                                                                                                                                                                     | Task     | Now                                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `13-optional-clauses-subs`             | Nested clause leaves `\[Outer ...]{show_outer}` (C84)                                                  | `Outer starts  and continues.`: the inner clause is removed, the outer kept, no brackets                                                                                                                                                                                                         | T41      | Twin, expected failure                                                                                                                |
| `20-headers-basic`                     | Headers on one run-on line (C88)                                                                       | One header per line: `Article 1.`, `Section 1.`, `(1)`, `(2)`, `Section 2.`, ...                                                                                                                                                                                                                 | T05      | Spec, rewritten, green                                                                                                                |
| `21-headers-no-indent`                 | Same (C88)                                                                                             | One header per line, no indentation with `noIndent`                                                                                                                                                                                                                                              | T05      | Spec, rewritten, green                                                                                                                |
| `25-headers-no-reset`                  | Same (C88)                                                                                             | One header per line; with `noReset` level 2 runs 1, 2, 3, 4 across articles                                                                                                                                                                                                                      | T05      | Spec, rewritten, green                                                                                                                |
| `30-headers-leader-types`              | Same, and no leader token at all (C88)                                                                 | One header per line, with `%R`, `%A`, `%a`, `%r` formats                                                                                                                                                                                                                                         | T05      | Spec, rewritten, green                                                                                                                |
| `36-headers-with-crossrefs`            | Same, plus the warning badge in a heading (C88, C81)                                                   | Key defined as `l. \|key\| Title`; references print the cited prefix (`Article 1.`); no badge                                                                                                                                                                                                    | T47      | Twin, expected failure                                                                                                                |
| `40-combo-headers-and-mixins`          | Headers on one line (C88)                                                                              | One header per line with fields resolved                                                                                                                                                                                                                                                         | T05      | Spec, rewritten, green                                                                                                                |
| `42-combo-headers-clauses-and-mixins`  | Same, plus a dangling `lll.` after a removed clause (C88, C84)                                         | One header per line; clauses in the body and inside a title are kept or removed by their condition                                                                                                                                                                                               | T05      | Spec, rewritten, green. Open: what a header whose whole title is a removed clause becomes is not decided in section 2; T41 should ask |
| `50-frontmatter-import-single`         | `Jurisdiction: {{jurisdiction}}` (C10)                                                                 | `Jurisdiction: Chile`; the main document wins on `author`                                                                                                                                                                                                                                        | T40      | Twin, expected failure                                                                                                                |
| `51-frontmatter-import-nested`         | Fused blocks and unresolved imported fields (C3, C10); the fixture imported a path that does not exist | `Layer two body.` / `Layer one body.` as separate paragraphs; `Client: Example Client Region: LATAM`, `Currency: CLP`. The spec twin fixes the import path; the snapshot keeps the original                                                                                                      | T40      | Twin, expected failure                                                                                                                |
| `52-frontmatter-conflict-source-wins`  | `{{party.counterparty}}` unresolved (C10); metadata date compared as `{}` (C91)                        | Main wins on `title`, `date`, `party.name`; leaf merge brings `party.counterparty: Imported Counterparty`                                                                                                                                                                                        | T40      | Twin, expected failure; snapshot metadata date written by hand                                                                        |
| `53-frontmatter-nested-objects`        | Imported nested fields unresolved (C10)                                                                | `Industry: Finance`, `Phone: 555-0101`, `Storage: 500`; main wins on the rest                                                                                                                                                                                                                    | T40      | Twin, expected failure                                                                                                                |
| `54-frontmatter-arrays-atomic`         | `{{extra_items.0}}` unresolved (C10)                                                                   | `Extra: alpha`; arrays from the main document are not merged with imported ones                                                                                                                                                                                                                  | T40      | Twin, expected failure                                                                                                                |
| `55-frontmatter-type-mismatches`       | `{{currency}}` unresolved (C10)                                                                        | `Currency: USD`; main values win whatever the imported type                                                                                                                                                                                                                                      | T40      | Twin, expected failure                                                                                                                |
| `56-frontmatter-force-commands`        | `{{output_mode}}` unresolved (C10)                                                                     | `Output mode: print`; the main `force_commands` wins                                                                                                                                                                                                                                             | T40      | Twin, expected failure                                                                                                                |
| `61-frontmatter-reserved-fields`       | `{{author}}` unresolved (C10)                                                                          | `Author: Imported Author`; reserved keys (`level-one`, `no-reset`) are filtered, so `{{level-one}}` stays literal and counts as unresolved                                                                                                                                                       | T40      | Twin, expected failure                                                                                                                |
| `63-date-processing-format`            | All metadata lost from `effective_date: "@today"`; `date-format: US` ignored (C6, C38)                 | `@today` is recognised quoted or not, so every key survives and `Stored effective` prints today's date; `date-format` applies to dates printed without an explicit format. The exact text (US format, and whether `"@today[long]"` counts as a whole-value `@today`) is for T31 and T32 to write | T31, T32 | Snapshot only                                                                                                                         |
| `65-crossrefs-body-text`               | `\|Definitions\|` never defined: fixture error                                                         | `l. \|definitions\| Definitions`; the reference prints `1.`                                                                                                                                                                                                                                      | T47      | Twin, expected failure (input rewritten in both)                                                                                      |
| `66-mixed-features-combo`              | `\|Services\|` never defined: fixture error                                                            | `l. \|services\| Services` in the import; the reference prints `Article 2.`                                                                                                                                                                                                                      | T47      | Twin, expected failure (input rewritten in both)                                                                                      |
| `67-large-document-stress`             | `[Advance payment required]{true}` deleted (C4)                                                        | The clause is kept: `Advance payment required` under `# 3. Payment`                                                                                                                                                                                                                              | T41      | Twin, expected failure                                                                                                                |
| `70-circular-import-self`              | Blocks fused around the failed import (C3)                                                             | Paragraphs stay separate; the cycle is reported. Whether a cycle is fatal, and with which exit code, is for T40 (section 2.2 lists only missing and out-of-root imports)                                                                                                                         | T40      | Snapshot only                                                                                                                         |
| `71-circular-import-pair`              | Same (C3)                                                                                              | Same as 70                                                                                                                                                                                                                                                                                       | T40      | Snapshot only                                                                                                                         |
| `72-deep-import-chain`                 | Blocks fused; `@import level-11.md` left literal (C3)                                                  | Paragraphs stay separate; either all twelve levels or an error at the depth limit. T40 sets the limit                                                                                                                                                                                            | T40      | Snapshot only                                                                                                                         |
| `80-headers-default-no-yaml`           | Headers on one line (C88)                                                                              | One header per line with the default `%n.` at every level                                                                                                                                                                                                                                        | T05      | Spec, rewritten, green                                                                                                                |
| `81-headers-default-with-other-yaml`   | Same (C88)                                                                                             | Same                                                                                                                                                                                                                                                                                             | T05      | Spec, rewritten, green                                                                                                                |
| `82-combo-headers-default-with-mixins` | Same (C88)                                                                                             | Same, with fields resolved in titles                                                                                                                                                                                                                                                             | T05      | Spec, rewritten, green                                                                                                                |
| `83-bom-utf8-handling`                 | YAML printed into the body, fields unresolved (C70)                                                    | Identical to the same document without the BOM                                                                                                                                                                                                                                                   | T31      | Twin, expected failure                                                                                                                |
| `87-all-nine-header-levels`            | Levels 7 to 9 as `####### 1. ...` text (C44)                                                           | Levels 7 to 9 numbered with their formats and emitted as paragraphs with their own CSS class. Their Markdown form is not fixed by section 2; T46 writes it                                                                                                                                       | T46      | Snapshot only                                                                                                                         |
| `91-real-employment-contract`          | Levels 7 to 9 (C44); references print `Article 1.` where the header prints `1.` (C9)                   | Levels 7 to 9 as in 87; keys defined at the start of the title; references print `1.` and `2.`                                                                                                                                                                                                   | T46, T47 | Snapshot only                                                                                                                         |
| `97-helpers-combined`                  | Literal `## l. Term` headings: fixture error                                                           | `l. Term` lines numbered `# 1.` to `# 5.`                                                                                                                                                                                                                                                        | T05      | Spec, rewritten, green                                                                                                                |
| `99-integration-all-features`          | Headers on one line, unresolved imported field, warning badge (C88, C10, C81)                          | One header per line, `Service tier: Gold`, reference prints `Article 1.`                                                                                                                                                                                                                         | T40, T47 | Twin, expected failure (input rewritten in both)                                                                                      |
| `101-helpers-case-converters`          | Tracking spans inside code spans (C46)                                                                 | Code spans stay literal: `` `{{camelCase field_name}}` ``                                                                                                                                                                                                                                        | T41      | Twin, expected failure                                                                                                                |
| `105-crossref-misplaced-key`           | `Article 1.` reference text and the warning badge (C9, C81)                                            | Key at the start of the title; reference prints the header prefix; a `\|key\|` elsewhere in a title is a reference, left literal when undefined; no badge                                                                                                                                        | T47      | Twin, expected failure (spec input uses the new syntax)                                                                               |
| `106-loop-missing-value-placeholders`  | `[Other Party]` rendered as missing; empty loop items as `[[...]]` with `data-field="."` (C83, C85)    | `[Other Party]` is an ordinary value; an empty string prints nothing and counts as filled, in loops too. Tracking markup for it is T43/T44's to write                                                                                                                                            | T44      | Snapshot only                                                                                                                         |

Two more fixtures pin output that is wrong or undecided, outside the 34:

| Fixture                  | Issue                                                                                 | Task      | Now                    |
| ------------------------ | ------------------------------------------------------------------------------------- | --------- | ---------------------- |
| `93-helpers-number`      | `numberToWords` doubled space (C37)                                                   | T33       | Twin, expected failure |
| `103-helpers-power-trim` | Unrounded floats (`1.1576250000000001`); section 2 does not say whether helpers round | Undecided | Snapshot only          |

## Known limits

- The clock is fixed at 12:00 UTC. In `TZ=Pacific/Auckland` that is already the
  next day, so the fixtures that print `@today` (`66`, `67`, `104`) fail there.
  T32 makes "today" a local calendar date and adds the timezone matrix.
- Tracking markup (`<span class="legal-field ...">`) in `95`, `98`, `101` and
  `107` is pinned as documented today. T43 replaces the tracker; if the markup
  changes, it rewrites those expectations by hand.
- The C79 check (`grep` for `{{field}}`, `@import `, `cross-ref not extracted`
  and mid-line `ll.` in every `expected.md`) is due at the end of wave 4. Some
  spec fixtures contain `{{...}}` on purpose (`61`, `122`, `101`): an unresolved
  field must stay literal, and escaped or code text must stay as written.
