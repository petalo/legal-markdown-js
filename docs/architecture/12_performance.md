# Performance Considerations

## Overview

The pipeline is built so that the expensive work happens once per document: the document is parsed once, the template runs once, the tree is built once, and every output is written from that tree.

## Where the Time Goes

| Stage                    | Cost                                                                     |
| ------------------------ | ------------------------------------------------------------------------ |
| Front matter and imports | Reading files; each imported file is read once, even when imported twice |
| Masking and clauses      | One scan of the text each; the clause scanner is linear                  |
| Template pass            | One Handlebars compile and render                                        |
| remark                   | One parse, then the plugins walk the tree                                |
| Markdown                 | One write of the tree                                                    |
| HTML                     | One conversion of a clone of the tree, plus a cheerio pass               |
| PDF                      | Starting a browser and printing: by far the largest cost                 |
| DOCX                     | Conversion of the HTML to DOCX blocks                                    |

## One Run for Every Format

`generateAllFormats` receives a `LegalMarkdownProcessorResult` and writes every format from its tree. Asking for Markdown, HTML, PDF and DOCX does not process the document four times. When HTML is requested with PDF or DOCX, the HTML is rendered once and handed to them. The normal and the review variants of a format both come from the same tree; the review spans are added to a clone and removed from another.

`renderHtmlBody` clones the tree first, so rendering never changes the result, and a caller can render it again with different options.

## Concurrency

All state of a run belongs to the call: the value table, the field tracker, the diagnostics (on the file being processed) and the processor itself. Nothing is global, so the library can process documents concurrently. PDF renders each use their own temporary directory.

## Costs to Know

- the value table grows with the number of printed values; a loop over a large list prints one marker per value
- `{{#each}}` loops stop at `MAX_LOOP_ITERATIONS` (100000 in `src/extensions/template-loops.ts`)
- an imported file chain stops at 10 levels (`MAX_IMPORT_DEPTH`)
- front matter over 1 MB, 20 levels deep or with more than 100 alias references is rejected

## Measuring

- `LOG_LEVEL=debug legal-md --debug ...` logs each step of a run and ends with its time
- `result.stats.processingTime` gives the milliseconds of a call
- `tests/integration/pipeline-3-phase.integration.test.ts` generates several formats from one processed result (it runs when a PDF backend is available)
- for a hotspot, profile with Node's `--cpu-prof` on `npx tsx src/cli/index.ts`

## Guidelines

1. Build on the result: never reprocess a document to get another format
2. Do not read text that a template produced; use the value table (it is also what keeps values from being reinterpreted)
3. Keep scans linear: no regular expression over the whole document that can backtrack
4. Measure before changing: the PDF backend dominates a run that asks for one
