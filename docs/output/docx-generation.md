# DOCX Generation

Generate a Word document (`.docx`) from a Legal Markdown file. It opens in
Microsoft Word and LibreOffice. The DOCX is made from the same HTML as the
`--html` output (see [HTML Generation](html-generation.md)), so the three formats
start from the same document.

## Table of Contents

- [Command Line](#command-line)
- [Page size and margins](#page-size-and-margins)
- [Images and the files a document can reach](#images-and-the-files-a-document-can-reach)
- [Header, footer and logo](#header-footer-and-logo)
- [How CSS becomes Word styles](#how-css-becomes-word-styles)
- [Programmatic Usage](#programmatic-usage)
- [Troubleshooting](#troubleshooting)

## Command Line

```bash
legal-md contract.md --docx
```

```text
[ok] Files generated successfully!

📄 Generated files:
   /path/to/contract.docx
```

The file is written in the current directory, named after the input. With
`--highlight` the review variant is written next to it:

```bash
legal-md contract.md --docx --highlight
```

```text
   DOCX:
   /path/to/contract.docx
   /path/to/contract.HIGHLIGHT.docx
```

`contract.HIGHLIGHT.docx` carries the review colors (see
[Field Highlighting](field-highlighting.md)); `contract.docx` has none. More:

```bash
# Your own stylesheet
legal-md contract.md --docx --css ./styles/legal.css

# From standard input: a DOCX must be written to a file
cat contract.md | legal-md --stdin --docx out/contract.docx
```

A DOCX is binary, so `--docx --stdout` is refused:

```text
[error] USAGE_ERROR: --docx cannot be used with --stdout: DOCX is a binary format. Give an output file path in
```

and the exit code is 2.

A document can ask for DOCX itself with `force_commands: --docx --highlight` in
its front matter; see [Force Commands](../features/force-commands.md).

## Page size and margins

`--format` is `A4` (the default) or `Letter`; the API also takes `Legal`.
`pdf.format` and `pdf.margin` of the configuration apply to DOCX as they do to
PDF, with margins of 1 inch by default. See
[PDF Generation](pdf-generation.md#page-size-and-margins). There is no
command-line option for the margins.

## Images and the files a document can reach

A document does not read files outside its own directory unless you allow it. For
DOCX this applies to:

- Local images in the document (`![x](pic.png)`) and in header and footer
  templates.
- The logo named in the stylesheet (`--logo-filename`).

A local file must be inside the directory of the document or inside a directory
you add with `--import-root` (repeatable) or `paths.imports`. Anything else stops
the run, names the file and the line, and tells you what to add:

```bash
legal-md doc/a.md --docx
```

```text
[error] INPUT_READ_ERROR: Cannot read image "../outside/pic.png": doc/a.md:3: "../outside/pic.png" is outside the directory of the document. To allow it, add "/path/to/outside" to paths.imports in the configuration, or pass it with --import-root
```

The exit code is 3. Allow the directory and it works:

```bash
legal-md doc/a.md --docx --import-root outside
```

Other images:

- `data:image/...` images are embedded as they are.
- `http://` and `https://` images are downloaded, with a limit of 10 seconds for
  each. One that fails is left out, with a warning.
- A local image inside the allowed directories that does not exist or cannot be read
  is left out, with a warning.

## Header, footer and logo

Without custom templates, every DOCX has:

| Part   | Content                                                                                       |
| ------ | --------------------------------------------------------------------------------------------- |
| Header | The logo, at the right, if the stylesheet names one; otherwise empty                          |
| Footer | `v<version>` at the left, if the front matter has `version`; and `Pg: n / total` at the right |

The page numbers are always there. This differs from PDF, where the command line
prints a footer only when there is a `version`.

### Logo

Name the logo in the stylesheet you pass with `--css`:

```css
:root {
  --logo-filename: logo.png;
}
```

```bash
legal-md contract.md --docx --css ./styles/legal.css
```

The default stylesheet has no logo. A local name is looked up in `paths.images`
(the current directory by default), and must be inside the allowed directories
above; an `http://` or `https://` URL is downloaded. The logo must be a PNG of at
most 500 KB. A logo that is not a PNG, is too big, does not exist or cannot be
downloaded is left out with a warning, and the DOCX is written with an empty header.

### Custom templates (API)

`headerTemplate` and `footerTemplate` replace the defaults. They exist in the API
only, not on the command line. See [Programmatic Usage](#programmatic-usage).

## How CSS becomes Word styles

Word does not run CSS. When the file is built, the stylesheet (the default one, or
the one you pass) is read and its rules are turned into Word styles and numbering:

- Selectors for tags and classes are mapped to paragraph, run and table styles.
- Headings of levels 1 to 6 are the styles Heading 1 to Heading 6 of Word, so they are
  in its navigation pane and in a table of contents. Levels 7 to 9 are paragraphs.
- The style Heading N is what the stylesheet says of `hN`. What it says of the class
  `legal-header-level-N` and differs from that style (size, weight, color, alignment,
  margins, indent, `break-after`) is the formatting of the paragraph of a legal header,
  which keeps the style Heading N. With the default stylesheet, a legal header of
  level 1 is bold and left-aligned; one of level 2 or below is text in the size and
  color of the body, justified, indented from level 3, and not kept with the next
  paragraph (`break-after: auto` turns `keepNext` off).
- CSS variables (`var(--color-primary)`) are resolved.
- `@media`, `:hover` and other browser-only rules are ignored for the look.
- `!important` is accepted in color values.
- `list-style-type` is mapped to the numbering of lists: `decimal`,
  `lower-alpha`, `upper-alpha`, `lower-roman`, `upper-roman` (and the `latin`
  spellings) for ordered lists, `disc`, `circle`, `square` and `dash` for bullets,
  and `none` for no marker.
- Every ordered list numbers on its own, from its `start`, with the `value` and the
  `type` of the HTML. With no `type` and no `list-style-type`, every level is `1.`.
- With no `list-style-type`, the bullets are those of a browser: a disc, a circle, and a
  square from the third level. Lists are indented 480 twips (32px) for each level.
- Cells, items of a list, quotes, sections and banners keep their paragraphs, format,
  lists and code, and a table its caption, its `colspan` and `rowspan` and the alignment
  of its columns, unless the stylesheet aligns the cells.
- Checkboxes are `☐` and `☒`.
- What the HTML does not show, by `hidden` or `display: none` in the document or in the
  stylesheet, is left out. Rules in `@media` count for `screen` and `all`.
- A link (`http`, `https`, `mailto`, `tel`, or `#id` of something in the document) has
  the style Hyperlink, with the color and the underline of the rule for `a`. One that
  goes to a file or to nothing is plain text.
- In the review variant, the highlights are font color plus Word's highlight. Word
  has a fixed palette, so a CSS background becomes the nearest of its colors.

The classes that have an effect in DOCX are in
[CSS Classes](css-classes.md#in-docx). The result is close to the HTML in meaning
and look, not identical: scripts, responsive rules and browser layout do not
carry over.

## Programmatic Usage

```typescript
import { generateDocx, generateDocxVersions } from 'legal-markdown-js';

await generateDocx(content, './out/contract.docx', {
  title: 'Contract',
  cssPath: './styles/legal.css',
  basePath: './docs',
  format: 'A4',
  landscape: false,
});

// out/contract.docx and out/contract.HIGHLIGHT.docx
const { normal, highlighted } = await generateDocxVersions(
  content,
  './out/contract.docx'
);
```

Both return the file as a `Buffer` and write it to the path. The options are those
of `processLegalMarkdown` plus:

| Option                | Type                            | Description                                                                                              |
| --------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `title`               | string                          | The title in the file properties                                                                         |
| `cssPath`             | string                          | A stylesheet that replaces the default                                                                   |
| `highlightCssPath`    | string                          | A stylesheet that replaces the review one                                                                |
| `includeHighlighting` | boolean                         | The review variant (`generateDocx` only)                                                                 |
| `format`              | `'A4'`, `'Letter'` or `'Legal'` | Page size                                                                                                |
| `landscape`           | boolean                         | Orientation                                                                                              |
| `basePath`            | string                          | The directory of the document; where its images are looked up. Default: the directory of the output file |
| `importRoots`         | string[]                        | Other directories the document may reach                                                                 |
| `headerTemplate`      | string                          | HTML for the header                                                                                      |
| `footerTemplate`      | string                          | HTML for the footer                                                                                      |

### Header and footer templates

A template is HTML, converted with the same converter as the body, so classes such
as `text-center` and images work:

```typescript
await generateDocx(content, './out/contract.docx', {
  basePath: './out',
  headerTemplate:
    '<p class="text-center">ACME <img src="logo.png" width="18" height="18" /></p>',
  footerTemplate: '<p class="text-center text-muted">Confidential</p>',
});
```

A template replaces the default header or footer, page numbers included. Its images
follow the rule for images above: relative to `basePath`, inside the allowed
directories.

## Troubleshooting

**`is outside the directory of the document`.** The image or logo is in another
directory. Move it, or pass `--import-root <dir>`.

**The logo is missing.** It must be a PNG of at most 500 KB, named in the
stylesheet you pass with `--css`. A logo that cannot be used is left out: read the
warning on stderr.

**An image is missing.** A remote image that did not download is left out with a
warning; so is a local one that does not exist.

**A list shows the wrong marker.** Check `list-style-type` on the `ul` or `ol`; it
must be one of the values above.

## See Also

- [Output Overview](README.md)
- [CSS Classes](css-classes.md)
- [Field Highlighting](field-highlighting.md)
- [PDF Generation](pdf-generation.md)
- [Force Commands](../features/force-commands.md)
- [CLI Reference](../cli_reference.md)
