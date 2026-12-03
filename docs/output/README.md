# Output Formats Overview

A Legal Markdown file can be written as Markdown, HTML, PDF or DOCX. HTML, PDF and
DOCX are made from the same HTML, and each can have a review variant with the
values highlighted.

## Available Output Formats

### [HTML Generation](html-generation.md)

A complete HTML page with its stylesheet embedded.

```bash
legal-md contract.md --html
```

### [PDF Generation](pdf-generation.md)

A PDF printed by a browser (Chrome, Chromium, Edge, Brave, Arc) or by
WeasyPrint. Needs one of them; see the page for the setup.

```bash
legal-md contract.md --pdf
```

### [DOCX Generation](docx-generation.md)

A Word document, with the stylesheet turned into Word styles.

```bash
legal-md contract.md --docx
```

### [Field Highlighting](field-highlighting.md)

The review variant: blue for a value from the data, red for a missing one, yellow
for a computed result.

```bash
legal-md contract.md --html --highlight
```

### [CSS Classes](css-classes.md)

The classes in the HTML, to style them.

## Files written

Output goes to the current directory (`paths.output`), named after the input.
The command lists each file with its full path; the lists in these pages write
`/path/to/` for the directory where you run it. `--highlight` adds the review variant of
each format you ask for:

```bash
legal-md contract.md --html --pdf --docx --highlight
```

```text
   HTML:
   /path/to/contract.html
   /path/to/contract.HIGHLIGHT.html

   PDF:
   /path/to/contract.pdf
   /path/to/contract.HIGHLIGHT.pdf

   DOCX:
   /path/to/contract.docx
   /path/to/contract.HIGHLIGHT.docx
```

| File                    | Content                                                 |
| ----------------------- | ------------------------------------------------------- |
| `contract.html` etc.    | The document as it is sent: no review markup            |
| `contract.HIGHLIGHT.*`  | The same document with the review markup and its styles |
| `contract.processed.md` | Only with `--to-markdown`                               |

`legal-md contract.md build/final.pdf --pdf` names the output and creates the
directories.

The title of the document is `--title`, then the `title` of the front matter, then
the file name, in HTML, PDF and DOCX. The page size, the
header, the footer and the logo are different in PDF and in DOCX: see
[PDF Generation](pdf-generation.md#header-footer-and-logo) and
[DOCX Generation](docx-generation.md#header-footer-and-logo).

## Programmatic Generation

```typescript
import {
  generateDocx,
  generateDocxVersions,
  generateHtml,
  generatePdf,
  generatePdfVersions,
  processLegalMarkdown,
} from 'legal-markdown-js';

const html = await generateHtml(content, { title: 'Service Agreement' });
const pdf = await generatePdf(content, 'contract.pdf', { format: 'A4' });
const docx = await generateDocx(content, 'contract.docx', { basePath: '.' });

// normal and review variants: contract.pdf and contract.HIGHLIGHT.pdf
const pdfs = await generatePdfVersions(content, 'contract.pdf');
const docxs = await generateDocxVersions(content, 'contract.docx');
console.log(pdfs.highlighted.length, docxs.highlighted.length);
```

`generateHtml` returns a string; `generatePdf` and `generateDocx` write the file and
return a `Buffer`.

### Field report

The field report comes from `processLegalMarkdown`, not from the generators. This
prints the share of the used fields that found a value:

```typescript
const result = await processLegalMarkdown(content, {
  enableFieldTracking: true,
});

const used = [...(result.fieldReport?.fields.values() ?? [])].filter(
  field => field.status !== 'declared'
);
const found = used.filter(field => field.status !== 'empty').length;

console.log(
  `Document ${used.length === 0 ? 100 : (found / used.length) * 100}% complete`
);
```

See [Field Tracking](../processing/field-tracking.md) for the report.

## Navigation

- [← Back to Documentation](../README.md)
- [Features →](../features/README.md)
- [Helper Functions →](../helpers/README.md)
- [Advanced Topics →](../advanced/README.md)

## See Also

- [Features Overview](../features/README.md)
- [Helper Functions](../helpers/README.md)
- [Smart Archiving](../features/smart-archiving.md)
- [Force Commands](../features/force-commands.md)
