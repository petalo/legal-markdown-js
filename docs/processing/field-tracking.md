# Field Tracking

Field tracking records what each `{{field}}`, helper call and cross-reference
printed: a value from the document data, a value computed by a helper, or
nothing because the data is missing. It has two products:

- **Tracking markup**: a `<span>` around each printed value, used by the review
  (`.HIGHLIGHT`) variant of the outputs. See
  [Field Highlighting](../output/field-highlighting.md) for how a reviewer reads
  it.
- **The field report**: `result.fieldReport`, a summary you read from code.

## Table of Contents

- [Where tracking is on](#where-tracking-is-on)
- [The markup](#the-markup)
- [The field report](#the-field-report)
- [Options](#options)
- [Troubleshooting](#troubleshooting)

## Where tracking is on

| Output                                              | Tracking markup                           |
| --------------------------------------------------- | ----------------------------------------- |
| Markdown (CLI or `processLegalMarkdown`)            | Only with `--enable-field-tracking`       |
| HTML, PDF, DOCX normal variant (`<name>.html` ...)  | Never: the normal variant has no markup   |
| HTML, PDF, DOCX review variant (`<name>.HIGHLIGHT`) | Always                                    |
| `generateHtml`, `generatePdf`, `generateDocx`       | Process with tracking on, as the CLI does |

The review variant exists only when you ask for it with `--highlight` (or
`processing.highlight` in the configuration). The normal variant is the same
document without the markup, so it can be sent as it is.

Markdown output stays clean by default, so it can go to other tools:

```bash
legal-md contract.md --stdout
```

```text
# 1. Parties

Client: Acme Corp. Email: {{client.email}}. Fee: $50,000.00.
```

With `--enable-field-tracking` the same Markdown carries the spans:

```bash
legal-md contract.md --enable-field-tracking --stdout
```

```text
# 1. Parties

Client: <span class="legal-field imported-value" data-field="client.name">Acme Corp</span>. Email: <span class="legal-field missing-value" data-field="client.email">{{client.email}}</span>. Fee: <span class="legal-field highlight" data-field="amount">$50,000.00</span>.
```

Both commands print `[WARN] 1 unresolved field: client.email` to stderr. Tracking
never changes the text: it only adds the spans.

Text in code (fences and inline code) is not a field: `{{in_code}}` inside a
code block is printed as written and is not tracked.

## The markup

Every tracked value is wrapped in `<span class="legal-field KIND" data-field="NAME">`.

| Kind class       | When                                                                  |
| ---------------- | --------------------------------------------------------------------- |
| `imported-value` | A field that has a value, printed from the document data              |
| `missing-value`  | A field or helper call that could not be resolved; printed literally  |
| `highlight`      | The result of a helper, a cross-reference, or the winning `#if` block |

`data-field` is the name of the field:

- For a field, its path as it is written: `client.name`; `name` inside `{{#with client}}`.
- For a helper call, the path of its argument when it has exactly one field
  argument, otherwise the name of the helper.
- For a cross-reference, `crossref.` followed by the key.
- For an `{{#if}}` or `{{#unless}}` block, `logic.branch.N`.
- For `{{this}}`, the current item of an `{{#each}}`, `.`.

```markdown
{{titleCase p.contact.name}} {{max 10 25}} {{concat code "-" suffix}}
```

```html
<span class="legal-field highlight" data-field="p.contact.name">Jane Doe</span>
<span class="legal-field highlight" data-field="max">25</span>
<span class="legal-field highlight" data-field="concat">AB-7</span>
```

(The real output is on one line; it is wrapped here to read.)

### Logic branches

The branch of an `{{#if}}` or `{{#unless}}` that prints is wrapped too, with three
more attributes:

```html
<span
  class="legal-field highlight"
  data-field="logic.branch.1"
  data-logic-helper="if"
  data-logic-result="true"
  >Yes</span
>
```

`data-logic-helper` is `if` or `unless`. `data-logic-result` is the value of the
condition. Only the branch that printed is wrapped; the one that did not print
leaves nothing.

## The field report

`processLegalMarkdown` returns `fieldReport` when tracking is on, and `undefined`
otherwise.

```typescript
import { processLegalMarkdown } from 'legal-markdown-js';

const result = await processLegalMarkdown(content, {
  enableFieldTracking: true,
});

console.log(result.fieldReport?.totalFields); // times a field was printed
console.log(result.fieldReport?.uniqueFields); // distinct names, declared ones included
```

```typescript
interface FieldReport {
  totalFields: number; // occurrences printed in the document
  uniqueFields: number; // entries in `fields`
  fields: Map<string, TrackedField>; // by name
}

interface TrackedField {
  name: string;
  status: 'filled' | 'empty' | 'logic' | 'declared';
  value?: YamlValue; // the data behind it
  originalValue?: YamlValue; // what the template wrote, such as '{{client.email}}'
  hasLogic: boolean;
  mixinUsed?: string;
}
```

| Status     | Meaning                                                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `filled`   | Printed a value. An empty string counts as a value                                                                                       |
| `empty`    | No value in the data: the field stays `{{field}}` in the output                                                                          |
| `logic`    | A cross-reference that found its header, or a field in the front matter that is not printed and decides a condition, a clause or a block |
| `declared` | In the front matter but never used in the document                                                                                       |

`fields` has one entry per name: a name used twice is counted twice in
`totalFields` and once in `uniqueFields`. A field that is only read, and not printed,
is not counted in `totalFields`.

The name is the path in the data of the document, wherever the field is read:
`{{name}}` is `client.name` inside `{{#with client}}`, and `items.0.name`,
`items.1.name` inside `{{#each items}}`, whose list is `logic`. The same goes for
`../`, `@root`, `this`, the names of `as |item|` and the arguments of a helper. What a
helper gives to a block, as in `{{#with (default a b)}}`, has no path and is not in the
report. A condition on a field that the data does not have adds nothing.

A field that stays literal is also in `result.unresolvedFields` and, as a
sentence, in `result.warnings`. The CLI prints those as the `[WARN]` line and exits
with code 7 under `--strict`.

### A completeness check

This is the quality gate for a CI job: the share of the fields the document uses
that found a value.

```typescript
const result = await processLegalMarkdown(content, {
  enableFieldTracking: true,
});

const used = [...(result.fieldReport?.fields.values() ?? [])].filter(
  field => field.status !== 'declared'
);
const found = used.filter(field => field.status !== 'empty').length;
const percent = used.length === 0 ? 100 : (found / used.length) * 100;

console.log(`Document ${percent.toFixed(0)}% complete`);
```

For a document with one filled and one missing field it prints
`Document 50% complete`.

## Options

| Option                    | Type    | Default | Effect                                                    |
| ------------------------- | ------- | ------- | --------------------------------------------------------- |
| `enableFieldTracking`     | boolean | `false` | Adds the spans to `content` and returns `fieldReport`     |
| `astFieldTracking`        | boolean | `true`  | `false` turns the `logic.branch.N` spans off              |
| `logicBranchHighlighting` | boolean | `true`  | `false` turns the `logic.branch.N` spans off, too         |
| `bracketedAsPending`      | boolean | `false` | A value such as `[TBD]` counts as `empty` and stays as is |

The same settings exist on the command line (`--enable-field-tracking`,
`--ast-field-tracking`, `--logic-branch-highlighting`, `--bracketed-as-pending`)
and in the configuration as `processing.enableFieldTracking`,
`processing.astFieldTracking`, `processing.logicBranchHighlighting` and
`processing.bracketedAsPending`. See the [CLI reference](../cli_reference.md). There
are no environment variables for them.

The two branch options do nothing without tracking. With it, the branches are marked when both
are `true`, as they are by default; a `false` in the library or in the configuration turns the
marks off. On the command line, `--logic-branch-highlighting` (also in `force_commands`) turns
both on and marks the branches whatever the configuration says. `--ast-field-tracking` overrides
only `processing.astFieldTracking`: with `processing.logicBranchHighlighting: false` the
branches stay unmarked.

## Troubleshooting

**The Markdown output has no spans.** Tracking is off unless you pass
`--enable-field-tracking`. The `.HIGHLIGHT.html`, `.HIGHLIGHT.pdf` and
`.HIGHLIGHT.docx` files always carry the markup.

**`fieldReport` is `undefined`.** Pass `enableFieldTracking: true`. Only
`processLegalMarkdown` returns it: `generateHtml` returns a string.

**A field in a code block is not tracked.** Code is not a field, on purpose.

**A cross-reference to a key nobody defined is `filled` with an empty value.** It
also appears in `unresolvedFields` as `|key|`; use that list to find it.

## See Also

- [Field Highlighting](../output/field-highlighting.md) - reading the review
  variant
- [HTML Generation](../output/html-generation.md) - the HTML outputs
- [CSS Classes](../output/css-classes.md) - styling the classes above
