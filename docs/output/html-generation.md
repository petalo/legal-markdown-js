# HTML Generation

Generate a complete HTML document, with its stylesheet embedded, from a Legal
Markdown file. PDF and DOCX are made from this same HTML, so what is described
here is what those formats start from.

## Table of Contents

- [Command Line](#command-line)
- [The Document](#the-document)
- [Programmatic Usage](#programmatic-usage)
- [CSS](#css)
- [What the HTML Step Changes](#what-the-html-step-changes)
- [Troubleshooting](#troubleshooting)

## Command Line

```bash
legal-md contract.md --html
```

```text
[ok] Files generated successfully!

📄 Generated files:
   /path/to/contract.html
```

The file is written in the current directory (`paths.output`, `.` by default),
named after the input, whatever the directory of the input is. Give an output
name with a directory to put it elsewhere; the directories are created:

```bash
legal-md docs/contract.md build/final.html --html
```

This writes `build/final.html`. More options:

```bash
# Review variant next to the normal one: contract.html and contract.HIGHLIGHT.html
legal-md contract.md --html --highlight

# Your own stylesheet instead of the default
legal-md contract.md --html --css ./styles/contract.css

# Print the HTML on stdout instead of writing a file
legal-md contract.md --html --stdout
```

`--html --stdout` prints the normal variant, or the review variant with
`--highlight` (also from `processing.highlight` or `force_commands`); no file is written.

## The Document

The page has a `<head>` with the viewport and the title, and a `<body>` with the
document:

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>contract</title>
    <meta name="author" content="Jane Doe" />
    <style>
      /* the stylesheet */
    </style>
  </head>
  <body>
    <h1 class="legal-header-level-1">1. Parties</h1>
    <p>Client: Acme Corp. Email: {{client.email}}. Fee: $50,000.00.</p>
  </body>
</html>
```

### Title

The `<title>` is `--title`, then the `title` of the front matter, then the name of
the file (`contract` for `contract.md`):

```bash
legal-md contract.md --html --title "Service Agreement" --stdout
```

In the API, the last one is `Legal Document`, because there is no file name. The
value is escaped, and an empty one counts as absent.

### Metadata in the head

Only a short list of front matter keys reaches the `<head>`:

| Front matter key | Becomes                          |
| ---------------- | -------------------------------- |
| `lang`           | The `lang` attribute of `<html>` |
| `author`         | `<meta name="author">`           |
| `description`    | `<meta name="description">`      |
| `date`           | `<meta name="date">`             |
| `keywords`       | `<meta name="keywords">`         |

The values are escaped. `lang` is `en` when absent. A list of strings in
`keywords` is joined with commas. Nothing else of the front matter is in the HTML:
to publish all of it, export it with `--export-yaml` or `--export-json`.

### Normal and review variants

The normal variant has no tracking markup. The review variant
(`contract.HIGHLIGHT.html`, with `--highlight`) wraps each printed value in a
`<span>` and includes the review stylesheet. See
[Field Highlighting](field-highlighting.md).

## Programmatic Usage

```typescript
import { generateHtml } from 'legal-markdown-js';
import { writeFileSync } from 'node:fs';

const html = await generateHtml(content, {
  title: 'Service Agreement',
  cssPath: './styles/legal.css',
  includeHighlighting: true,
});

writeFileSync('contract.html', html);
```

`generateHtml(content, options)` takes the Legal Markdown text and resolves to the
HTML as a string. Its options are all the `processLegalMarkdown` options (for
example `basePath` and `importRoots`) plus:

| Option                | Type    | Default                 | Description                                   |
| --------------------- | ------- | ----------------------- | --------------------------------------------- |
| `title`               | string  | `title` of front matter | The `<title>`; `Legal Document` if neither    |
| `cssPath`             | string  | the default stylesheet  | A stylesheet that replaces the default        |
| `highlightCssPath`    | string  | the review stylesheet   | Replaces the review stylesheet                |
| `includeHighlighting` | boolean | `false`                 | The review variant: markup and its stylesheet |

`includeHighlighting: false` returns the normal variant, and `true` the review
variant. `generateHtml` always processes the document with tracking on; the
markup is removed from the normal variant when the HTML is written.

If you already have the result of `processLegalMarkdown`, use its tree:

```typescript
import { htmlGenerator, processLegalMarkdown } from 'legal-markdown-js';

const result = await processLegalMarkdown(content);
const html = await htmlGenerator.generateHtml(result.ast, {
  title: 'Service Agreement',
  metadata: result.metadata,
});
```

## CSS

The default stylesheet (`src/styles/default.css`) is embedded in the package and
in every HTML file. It is made for legal documents: a Markdown heading is a title,
a legal header of level 1 a bold heading, and the levels below it numbered clauses
that read as text and may break across pages (see
[CSS Classes](css-classes.md#legal-header-classes)). `--css` (`cssPath`) **replaces** it: your file is embedded
instead, and nothing else of the default stays. The review stylesheet
(`src/styles/highlight.css`) is added after either one in the review variant.

A stylesheet that cannot be read is an error and the exit code is 3; there is no
silent fallback to the default.

The classes in the HTML you can style are in [CSS Classes](css-classes.md).

## What the HTML Step Changes

The HTML is built from the document tree, and then a few things are adapted:

- A list of four items or fewer gets the class `no-break`.
- Each table is wrapped in `<div class="table-responsive">`.
- An image without `alt` gets `alt=""`.
- An element with the class `page-break` also gets `page-break-before`.
- A list item with one paragraph loses the `<p>`.
- Footnotes end up in `<div class="footnotes">`, with no title and no back arrows.

Code is escaped. HTML that you write in the document is kept as written.

## Troubleshooting

**My stylesheet is not applied.** Check the path: it is relative to the working
directory, or to `paths.styles` when that is set. An unreadable stylesheet is
reported as an error, so the file you got did use it.

**The title is the file name.** The document has no `title` in the front matter. Add
it, or pass `--title`.

**A `{{field}}` is printed as is.** The field has no value; the CLI says so with
`[WARN] 1 unresolved field: client.email`. Use `--strict` to make it fail.

## See Also

- [PDF Generation](pdf-generation.md) - the PDF made from this HTML
- [DOCX Generation](docx-generation.md) - the DOCX made from this HTML
- [Field Highlighting](field-highlighting.md) - the review variant
- [CSS Classes](css-classes.md) - the classes in the HTML
