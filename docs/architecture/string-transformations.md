# String Transformations

Steps 4 to 6 of the pipeline work on the assembled text, before remark sees it. They are the only steps that read text as text, so they are built to leave nothing for later steps to misread. The entry is `applyStringTransformations` in `src/core/pipeline/string-transformations.ts`.

## Why These Steps Run Before the Parser

A Markdown parser splits a document into nodes. A clause such as the following spans a heading line, a blank line and a paragraph, and in the tree it is fragmented over several nodes, so a plugin cannot match it as one pattern. A template has the same problem: `{{#each}}` opens in one block and closes in another.

```markdown
[l. **Warranties**

The seller provides warranties.]{include_warranties}
```

The text is therefore transformed first. What keeps this safe is the order and the use of markers:

1. mask what must not be read (code and escapes)
2. translate the clauses into template blocks
3. run the template, printing markers instead of values

After step 6 the text has no values in it; it has markers. A value can never be read as Markdown, a clause, an `@import` or a template, because it is not in the text when anything reads the text.

## Step 4: Masking

`maskLiteralText` (`src/core/pipeline/literal-text.ts`) scans the text once with `scanMarkdown` (`src/core/utils/markdown-scan.ts`), which asks the Markdown parser where fences and inline code are. In each of them, and in each `\{{field}}` or `\{{{field}}}` escape, every ASCII punctuation character is replaced by a private character that appears in neither the document nor its metadata.

- fences and code spans keep their length, so Markdown parses the same code in the same place
- a table cell can hold `\|` in code; it is kept
- the private characters are chosen per call; `literals.mark` and the alphabet of the value markers come from the same pool
- `literals.restoreTree` puts the characters back in a Markdown tree once the plugins have run, and `literals.restore` does it for a string (error messages, the titles that references read)

The mask is why `` `{{client.name}}` `` in a document prints the braces and why `\{{client.name}}` prints `{{client.name}}`.

## Step 5: Optional Clauses

`translateClauses` (`src/core/pipeline/optional-clauses.ts`) recognises two forms:

- `[text]{condition}`: the text appears when the condition holds
- `[{{key}}text]`: the text appears when `key` is true; the value is not printed, and one that is not a yes or a no gives a warning

The scanner goes through the text once with a stack of open brackets: a `]` closes the last `[`. It skips template tags and escaped brackets. These are ordinary Markdown and are left alone:

- the label of a reference link (`[text][label]{x}`), and `[label]{x}` when the document defines `label`
- a footnote (`[^1]{x}`)
- the box of a task item (`- [ ]{x}`)

A `[` that stays open in front of a clause may have cut it: `checkLooseBrackets` (`src/core/pipeline/unpaired-brackets.ts`) parses the text once, only when there is such a bracket, and throws `TemplateError` when both are in the same block or the bracket has the form of a clause of several blocks. In the other cases it is a warning. `checkStrayEnds` does the same with a `]{condition}` that has no `[` left, after a bracket that is closed.

Each clause becomes the block `{{#__lmClause ...}}...{{/__lmClause}}` (the helper name is `CLAUSE_HELPER`). The condition is the one that `{{#if}}` evaluates, so there is a single evaluator: comparisons, `&&`, `||` and helper calls in parentheses work the same way in both. A condition that cannot be evaluated throws `TemplateError` with the file and line of the clause, found through the source map. `--no-clauses` skips this step.

## Step 6: The Template Pass

`renderTemplate` (`src/extensions/template-loops.ts`) compiles the text with Handlebars once and renders it with the metadata of the document. The helpers (`src/extensions/helpers/`) are registered in `src/extensions/handlebars-engine.ts`.

### Printing

Every expression that prints (a field, a path, a helper call) goes through one function, `renderValue` (`src/core/pipeline/render-value.ts`), so a value gives the same text wherever it is read:

| Value                                | What it prints                       |
| ------------------------------------ | ------------------------------------ |
| absent, `null`, not a number or date | nothing to print: it is unresolved   |
| an object, or a list that holds one  | nothing to print: it is unresolved   |
| empty text                           | nothing, and it counts as filled     |
| `false`, `0`                         | `false`, `0`                         |
| a date                               | in its own format, or ISO            |
| a list                               | its items, joined by commas          |
| `[TEXT]`                             | `[TEXT]`, or pending with the option |

A value that is unresolved stays in the document as the literal `{{field}}` and is added to `unresolvedFields`. `--bracketed-as-pending` makes a value such as `[To be defined]` count as unresolved too. A text that starts with `\[` and ends with `\]` is how a field holds a value with real brackets.

`{{field}}` prints its value as literal text. `{{{field}}}` prints it as inline Markdown (emphasis, links, code); anything else a value holds, such as a heading or HTML, is text too.

### The value table

The template never writes a value into the text. It writes a marker and keeps the value in the `ValueTable` of the call (`src/core/pipeline/value-table.ts`):

- a marker is `open`, the digits of an index, `close`; all of them are private characters of the alphabet the mask reserved
- an entry is a value (with its text, whether it is Markdown and, when tracking is on, its span), the start of a tracked stretch, or its end
- markers are replaced in one pass, so a value that looks like a marker is just text
- two documents processed at once share nothing: the table belongs to the call

`remarkValues` reads the table at step 8.

### Cross-reference definitions

Before the template runs, `markDefinitions` puts a marker, which prints nothing, after each `|key|` that follows an `l.`. It records the line of the document. The lines that templates add and remove would move the others, and the error for a key defined twice needs the right line.

### Errors

A template error is a `LocatedTemplateError` with a line of the template. `applyStringTransformations` turns it into a `TemplateError` whose message starts with the file and line (`contract.md:12`), after restoring the masked text and the values in the message. A clause condition error names the clause.

## What Does Not Happen Here

- no value is ever written into the text
- no step looks inside code or an escape
- imports are not resolved here: the document is already one text (step 3)
- headers and references are not touched: they belong to the tree (step 7)
