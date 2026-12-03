# Field Tracking System

Field tracking lets a reviewer see which parts of a document came from a template: each printed value is marked, and a report lists every field with its status. It is off by default and costs nothing when off.

## Overview

Tracking has two parts that work together:

- the **tracker** (`FieldTracker`, `src/extensions/tracking/field-tracker.ts`) records which fields the template printed. There is one tracker per call of `processLegalMarkdown`, so documents processed at once never see each other's fields
- the **spans** mark where each value is in the output. A span is described by a `ValueSpan` (`src/core/pipeline/value-table.ts`) and travels in the value table; `remarkValues` turns it into nodes of the review tree

Both are decided in step 6 (the template) and realised in step 8 (`remarkValues`); see `03_processing_pipeline.md`.

## Options

| Option                          | CLI flag                      | Effect                                                                          |
| ------------------------------- | ----------------------------- | ------------------------------------------------------------------------------- |
| `enableFieldTracking`           | (implied by `--highlight`)    | Record fields and make the tree of the review variant                           |
| `enableFieldTrackingInMarkdown` | `--enable-field-tracking`     | Also write the spans in the Markdown output. It turns on the first              |
| `astFieldTracking`              | `--ast-field-tracking`        | Allow the template to mark branches; with `logicBranchHighlighting`, it does    |
| `logicBranchHighlighting`       | `--logic-branch-highlighting` | Mark the winning branch of `{{#if}}` and `{{#unless}}`                          |
| `highlight`                     | `--highlight`                 | Write a review variant of the HTML, PDF and DOCX; implies `enableFieldTracking` |

The two branch options default to `true` and do nothing without tracking; see [the options](../processing/field-tracking.md#options). `resolveOptions` applies the other implications in one place (`src/core/options/resolve-options.ts`), so the CLI, the interactive UI and the library behave the same. The configuration keys `processing.enableFieldTracking`, `processing.astFieldTracking`, `processing.logicBranchHighlighting` and `processing.highlight` give the defaults.

## What a Span Looks Like

With `--enable-field-tracking`, this document:

```markdown
---
client: Acme
paid: true
---

Client: {{client}}. Missing: {{absent}}.

{{#if paid}}Paid in full.{{/if}}
```

gives this Markdown:

```text
Client: <span class="legal-field imported-value" data-field="client">Acme</span>. Missing: <span class="legal-field missing-value" data-field="absent">{{absent}}</span>.

<span class="legal-field highlight" data-field="logic.branch.1" data-logic-helper="if" data-logic-result="true">Paid in full.</span>
```

A span has a class `legal-field` plus one of:

| Kind        | Class            | Meaning                                               |
| ----------- | ---------------- | ----------------------------------------------------- |
| `imported`  | `imported-value` | A field that had a value                              |
| `missing`   | `missing-value`  | A field without a value; it stays literal in the text |
| `highlight` | `highlight`      | A conditional branch or other marked stretch          |
| `crossref`  | `highlight`      | A resolved cross-reference                            |

`data-field` names the field; extra attributes (`data-logic-helper`, `data-logic-result`) describe a branch. Without tracking, the same document prints no spans.

## Where Spans Go

A span is never written as a string into the text. It is a `trackedSpan` node, or a `spanStart` and `spanEnd` pair around a stretch that crosses nodes (`src/plugins/remark/nodes.ts`):

- code, a link destination, an `alt`, a title and a table cell get no span, because a tag there would be text or break the structure
- a span never covers a line break at the edge of its text
- `stringifyMarkdown` writes the nodes as inline HTML (`fieldSpanStart`, `FIELD_SPAN_END` in `src/extensions/tracking/field-span.ts`)
- the tree of the result has none of them; they are in its `data.highlighted`, made from the same reading of the Markdown, which is what `renderHtmlBody` writes for the review variant (`highlight: true`)

The clean and review HTML therefore never differ in anything but the spans.

## Status Classification

`FieldStatus` (`src/core/tracking/field-state.ts`):

| Status     | Meaning                                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| `filled`   | The field was printed with a value                                                                                     |
| `empty`    | The field has no value (an empty text is a value)                                                                      |
| `logic`    | A found cross-reference, or a field of the front matter that a condition, a clause or a block reads and nothing prints |
| `declared` | The front matter declares it and nothing reads it                                                                      |

`FieldTracker.trackField` decides `logic` for a field with `hasLogic` or a `conditional`, `helper` or `loop` mixin, `empty` for an absent or `null` value, and `filled` otherwise.

## The Report

With tracking on, the result has a `fieldReport`:

- `totalFields`: how many times a field was printed
- `uniqueFields`: how many different fields there are
- `fields`: a `Map` from name to `TrackedField` (`name`, `status`, `value`, `originalValue`, `hasLogic`, `mixinUsed`)

After the template, `processLegalMarkdown` adds an entry for every front matter key that was not printed (keys that start with `_` are skipped): `logic` if the template reads it, `declared` if not. What the template reads, and the path of each field in the data, come from the scopes of its blocks (`src/extensions/template-scopes.ts`). Names and values pass through `restore`, so a field name that held code or an escape is reported as the author wrote it.

`unresolvedFields` and `warnings` do not need tracking: they are always filled. `--strict` turns a non-empty `unresolvedFields` into exit code 7.

## Playground

The playground turns on `enableFieldTracking` from its options popover and calls `renderHtmlBody(result.ast, { highlight })`, so what it shows is what `--highlight` writes. See `06_web_interface.md`.
