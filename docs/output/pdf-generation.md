# PDF Generation

Generate a PDF from a Legal Markdown file. The PDF is made from the same HTML
the `--html` output writes (see [HTML Generation](html-generation.md)), printed
by a browser or by WeasyPrint.

## Table of Contents

- [Command Line](#command-line)
- [Choosing the PDF backend](#choosing-the-pdf-backend)
- [Setting up a browser](#setting-up-a-browser)
- [Page size and margins](#page-size-and-margins)
- [Header, footer and logo](#header-footer-and-logo)
- [Programmatic Usage](#programmatic-usage)
- [Troubleshooting](#troubleshooting)

## Command Line

```bash
legal-md contract.md --pdf
```

```text
[ok] Files generated successfully!

📄 Generated files:
   /path/to/contract.pdf
```

The file is written in the current directory, named after the input. With
`--highlight` the review variant is written next to it:

```bash
legal-md contract.md --pdf --highlight
```

```text
   PDF:
   /path/to/contract.pdf
   /path/to/contract.HIGHLIGHT.pdf
```

`contract.HIGHLIGHT.pdf` has the colored review markup; see
[Field Highlighting](field-highlighting.md). Other options:

```bash
# Your own stylesheet instead of the default
legal-md contract.md --pdf --css ./styles/contract.css

# Name the file
legal-md contract.md build/contract-v2.pdf --pdf

# Letter instead of A4
legal-md contract.md --pdf --format Letter
```

`--html`, `--pdf` and `--docx` can be combined: the HTML is made once and the
other formats start from it.

## Choosing the PDF backend

There are three backends. `--pdf-connector` picks one:

| Connector       | What it needs                                                                  |
| --------------- | ------------------------------------------------------------------------------ |
| `puppeteer`     | The `puppeteer-core` package (installed with legal-markdown-js) and a Chrome   |
| `system-chrome` | Chrome, Chromium, Edge, Brave or Arc installed on the machine                  |
| `weasyprint`    | The `weasyprint` program (`brew install weasyprint`, `pip install weasyprint`) |
| `auto`          | The default. The first of the three above that is available, in that order     |

`puppeteer` runs the Chrome it finds on the system and, if there is none, the one
in Puppeteer's cache (see [Setting up a browser](#setting-up-a-browser)). It never
downloads a browser by itself.

The choice can come from three places; the command line wins:

```bash
# Command line
legal-md contract.md --pdf --pdf-connector system-chrome

# Environment
LEGAL_MD_PDF_CONNECTOR=system-chrome legal-md contract.md --pdf
```

```yaml
# .legalmdrc.yaml
pdf:
  connector: system-chrome
```

`puppeteer` is available only when it finds a Chrome. A connector you ask for by name
that is not available is an error:

```text
[error] PIPELINE_ERROR: Requested PDF connector "weasyprint" is not available on this system. Install it, or use --pdf-connector auto.
```

With `auto` and no backend at all, the error lists what to install.

## Setting up a browser

Installing legal-markdown-js does not download a browser, and neither does making
a PDF. Pick one:

1. **Use the browser you already have.** If Chrome, Chromium, Edge, Brave or Arc is
   installed:

   ```bash
   legal-md contract.md --pdf --pdf-connector system-chrome
   ```

2. **Download one for Puppeteer, once.** This is the only command that downloads a
   browser, and it runs only when you run it:

   ```bash
   legal-md install-browser
   ```

   Chrome goes to the Puppeteer cache (`PUPPETEER_CACHE_DIR`, by default
   `~/.cache/puppeteer-global`). After that `--pdf` works with the `puppeteer`
   connector.

3. **Use WeasyPrint** and pass `--pdf-connector weasyprint`.

### Chrome does not start

In a container that runs as root, or on a kernel without unprivileged user
namespaces, Chrome cannot start its sandbox. Ubuntu 24.04 restricts them, so the
Chrome of `install-browser` cannot start it there and an installed Google Chrome
can. Chrome's sandbox is on by default; turn it off for the run:

```bash
legal-md contract.md --pdf --no-sandbox
# or
LEGAL_MD_NO_SANDBOX=1 legal-md contract.md --pdf
```

This turns off a security layer of the browser. Do it only for documents you
trust. The error of a Chrome that fails to start suggests it.

macOS also has a [PDF setup page](../MACOS_PDF_SETUP.md).

## Page size and margins

`--format` is `A4` (the default) or `Letter`. The configuration has the same
setting, and the margins:

```yaml
# .legalmdrc.yaml
pdf:
  format: Letter
  margin:
    top: 1in
    bottom: 1in
    left: 1in
    right: 1in
```

The margins above are the defaults. `legal-md config show` lists the values in
use.

A `@page` rule with a `margin` in a stylesheet of yours wins over `pdf.margin` with
`puppeteer` and `weasyprint`; `system-chrome` always uses `pdf.margin`. The `size` of a
`@page` rule never wins: the size and the orientation are those of `--format` and
`--landscape`. The default stylesheet has no `@page` rule: an HTML printed from a
browser takes the paper and the margins of the print dialog.

## Header, footer and logo

What a PDF carries depends on how you make it.

### From the command line

| Part   | What you get                                                                             |
| ------ | ---------------------------------------------------------------------------------------- |
| Header | The logo, at the right, if the stylesheet names one; otherwise none                      |
| Footer | Only when the front matter has `version`: `v1.2.0` on the left, `Pg: 1 / 3` on the right |

A document without `version` has no footer. A custom header or footer template
cannot be given on the command line.

```markdown
---
version: 1.2.0
---

# Title
```

```bash
legal-md contract.md --pdf
```

The pages of `contract.pdf` end with `v1.2.0` and `Pg: 1 / 1`, with the
`puppeteer` and `system-chrome` connectors. `weasyprint` draws the same footer
with page rules. The logo is on every page, with the three connectors; the top
margin must leave room for it (its height is 40 px).

### From the API

`generatePdf` and `generatePdfVersions` do not behave like the command line, and
the connector matters:

| Connector                        | Header         | Footer                       | Margins                            |
| -------------------------------- | -------------- | ---------------------------- | ---------------------------------- |
| `puppeteer`                      | Empty, or logo | `Pg: 1 / 3`, with no version | 3 cm top and bottom, 1 cm sides    |
| `system-chrome` and `weasyprint` | Empty, or logo | None                         | 1 cm; with a logo, 3 cm at the top |

The `headerTemplate` and `footerTemplate` options of `generatePdf` are accepted by
the type but have no effect on a PDF today. To print your own header and footer,
call the generator directly and ask for them:

```typescript
import { pdfGenerator, processLegalMarkdown } from 'legal-markdown-js';

const result = await processLegalMarkdown(content);

await pdfGenerator.generatePdf(result.ast, 'contract.pdf', {
  displayHeaderFooter: true,
  headerTemplate: '<div style="font-size:10px">ACME</div>',
  footerTemplate: '<div style="font-size:10px">Confidential</div>',
  margin: { top: '2cm', bottom: '2cm', left: '1cm', right: '1cm' },
});
```

With no templates, `pdfGenerator.generatePdf` makes the automatic ones: the logo
header and the `Pg: n / total` footer, with `v<version>` on the left when you pass
`version`.

### Logo

The logo is a stylesheet property:

```css
:root {
  --logo-filename: logo.png;
}
```

It goes in the stylesheet of `--css` (`cssPath` in the API); the default stylesheet
has none, and without one nothing is requested from the network. The file is looked
up in `paths.images` (the current directory by default), or it is an `http://` or
`https://` URL, which is downloaded. It must be a PNG of at most 500 KB. A logo that
fails these checks is left out with a warning and the PDF is still written.

A local logo must be in `paths.images`, in the directory of the document (in the
API, `basePath`, or the directory of the output) or in an allowed directory
(`--import-root`, `paths.imports`, `importRoots`). Outside them it is an error, as
in [DOCX](docx-generation.md#header-footer-and-logo), and the exit code is 3.

`system-chrome` needs Chrome 131 or later to print the logo. An earlier one leaves
it out, with a warning.

## Programmatic Usage

```typescript
import { generatePdf, generatePdfVersions } from 'legal-markdown-js';

const buffer = await generatePdf(content, 'contract.pdf', {
  title: 'Service Agreement',
  format: 'A4',
  landscape: false,
  cssPath: './styles/legal.css',
  pdfConnector: 'auto',
});

// contract.pdf and contract.HIGHLIGHT.pdf
const { normal, highlighted } = await generatePdfVersions(content, 'contract.pdf');
```

| Option                | Type                                                         | Default                 | Description                             |
| --------------------- | ------------------------------------------------------------ | ----------------------- | --------------------------------------- |
| `title`               | string                                                       | `title` of front matter | The title of the document               |
| `format`              | `'A4'`, `'Letter'` or `'Legal'`                              | `'A4'`                  | Page size                               |
| `landscape`           | boolean                                                      | `false`                 | Orientation                             |
| `pdfConnector`        | `'auto'`, `'puppeteer'`, `'system-chrome'` or `'weasyprint'` | `'auto'`                | Backend                                 |
| `cssPath`             | string                                                       | the default stylesheet  | Replaces the default stylesheet         |
| `highlightCssPath`    | string                                                       | the review stylesheet   | Replaces the review stylesheet          |
| `includeHighlighting` | boolean                                                      | `false`                 | The review variant (`generatePdf` only) |

The function returns the PDF as a `Buffer` and writes it to `outputPath`, whose
directory is created. All the
`processLegalMarkdown` options are accepted too. `'Legal'` works with the API; the
command line accepts `A4` and `Letter`.

## Troubleshooting

**`No PDF backend is available`.** None of the three backends is there. Follow
[Setting up a browser](#setting-up-a-browser).

**`No browser was found to generate the PDF`.** The `puppeteer` connector has no
Chrome. Run `legal-md install-browser`, or use `--pdf-connector system-chrome`.

**Chrome fails to start in Docker.** Use `--no-sandbox`; see above.

**The PDF is stuck.** `system-chrome` and `weasyprint` are stopped after 60
seconds and report an error.

**My logo is missing.** Read the warning on stderr: the file must be a PNG under
500 KB, and `system-chrome` needs Chrome 131 or later. Check that the stylesheet
names it and is passed with `--css`.

**Layout problems.** Check the HTML first with `--html`; the PDF is printed from it.
Use `@media print` rules in your stylesheet.

## See Also

- [HTML Generation](html-generation.md)
- [DOCX Generation](docx-generation.md) - header, footer and logo in Word
- [Field Highlighting](field-highlighting.md)
- [macOS PDF Setup](../MACOS_PDF_SETUP.md)
