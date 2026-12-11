# Remark Integration

Steps 7 to 9 of the pipeline work on a Markdown tree (mdast) built with the unified ecosystem. This page covers the parser setup, the plugins and their order, the nodes they add, the plugin that puts values in the tree, and how Markdown and HTML are written from it.

## The Processor

`createLegalMarkdownProcessor` (in `src/extensions/remark/legal-markdown-processor.ts`) builds one `unified` processor per call:

```text
unified()
  .use(remarkParse)
  .use(legalMarkdownSyntax)
  .use(remarkLegalHeadersParser)      // unless --no-headers
  .use(remarkHeaderNumbers)           // unless --no-headers
  .use(remarkSignatureLines)
  .use(remarkCrossReferences)         // unless --no-references
  .use(remarkHeaders)                 // unless --no-headers
  .use(literals.restoreTree)          // the masked code and escapes come back
  .use(remarkValues)
  .use(compiler)                      // stringifyMarkdown; the tree is kept as `result.ast`
```

The processor is built for each call, with the value table, the tracker and the source map of that call. Nothing is shared between calls, so documents can be processed at once.

### The Markdown dialect

`legalMarkdownSyntax` (`src/core/pipeline/markdown-syntax.ts`) is GitHub Flavored Markdown with three changes:

- a run of ten or more underscores (`SIGNATURE_LENGTH`) is a line to sign on, never emphasis
- an e-mail address or a URL in prose is a link that keeps the way it was written: the Markdown output writes it back as it was, and the HTML, PDF and DOCX have the link. A value that a field prints is text, and so is an address in code or in braces
- a text node remembers which of its underscores were escaped, in `data.escapes`

`parseMarkdown` builds a tree with the same dialect, for the places that start from Markdown text instead of a result.

## The Plugins

All plugins live in `src/plugins/remark/` and are exported from its `index.ts`. They recognise directives by node type, not by regular expressions over the text.

| Plugin                     | What it does                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `remarkLegalHeadersParser` | A line that starts with one to nine `l`, a point and a blank is a legal header. Its title keeps its nodes (links, emphasis, code). Levels 1 to 6 become headings, 7 to 9 paragraphs; both carry `data.legalHeader` |
| `remarkHeaderNumbers`      | Computes the numbering of every legal header and leaves it in `data.legalHeader.prefix`                                                                                                                            |
| `remarkSignatureLines`     | A run of ten or more underscores becomes a `signatureLine` node with the class `signature-line`                                                                                                                    |
| `remarkCrossReferences`    | `\|key\|` at the start of a header title defines a key; anywhere else in text it prints that header's prefix                                                                                                       |
| `remarkHeaders`            | Writes the prefix before each legal header title                                                                                                                                                                   |
| `remarkValues`             | Puts the printed values in place of their markers, last                                                                                                                                                            |

### Legal headers and numbering

A `l.` line is a request for a number, so every legal header takes one, whatever its title says and whatever the output is. Any other heading takes none. The format of a level comes from `level-1`, `level-one` or `level_one` in the front matter, `%n.` by default. In a format:

- `%n` and `%o` are the number of the header; `%a` and `%c`, a lowercase letter; `%A`, an uppercase one; `%r` and `%R`, a Roman numeral
- tokens written together are consecutive levels, the last one being the header's own: `%n%a%r` in level 5 is the number of level 3, the letter of level 4 and the Roman numeral of level 5
- `%l1` to `%l9` are the number of that level; `%s`, `%t`, `%f` and `%i`, the one of 1, 2, 3 and 4 levels above; they stay as written when there is no such level
- `%02n` and `%02l1` have leading zeros

`--no-reset` makes the numbering continuous, and `--no-indent` writes the Markdown headings flat.

### Cross-references

`l. |pay| Payment` defines the key `pay`. Elsewhere, `|pay|` prints what the header prints before its title (`LegalHeader.prefix`): there is no other numbering, so the reference and the header cannot disagree. A key has letters, digits, `_`, `.` and `-`; it is defined only at the start of a title and never falls back to metadata. Only a key that is defined is replaced, and only in text: code, HTML, addresses and the values of fields stay as they are. A reference to a key that no header defines stays literal and counts as unresolved. Any other text between pipes, such as `wire | cheque | cash`, is prose. A key defined twice throws `TemplateError` with both lines.

### Signature lines

The line is a node, not a string with a tag in it. Alone in its line it is a signature line and not a thematic break.

## The Nodes Plugins Add

`src/plugins/remark/nodes.ts` defines them. A plugin never writes tags as a string; it adds a node with the properties of its HTML element (`data.hName`, `data.hProperties`), and each output writes it its own way.

| Node                   | Made by                                             | Markdown writes                | HTML writes                     |
| ---------------------- | --------------------------------------------------- | ------------------------------ | ------------------------------- |
| `signatureLine`        | `remarkSignatureLines`                              | the underscores                | `<span class="signature-line">` |
| `trackedSpan`          | `remarkValues` with field tracking                  | a `<span class="legal-field">` | the same span                   |
| `spanStart`, `spanEnd` | `remarkValues`, around a stretch that crosses nodes | the open and close tags        | `placeSpans`                    |

## Putting the Values in the Tree

`remarkValues` (`src/plugins/remark/values.ts`) runs after every other plugin, so no plugin reads a value as a directive. It splits each text node at its markers and replaces each marker with its entry of the value table. What the value becomes depends on the node its marker is in:

- in text: literal text; with field tracking on, inside a tracking span. The value of `{{{field}}}` is read as inline Markdown with a second parser that has block syntax disabled, so a heading or HTML in a value is text too
- in a link destination, a title, an `alt` or code: the text of the value alone
- in HTML: the text escaped, with a span only where one can be
- in a table cell or a link: a single line, so a value with line breaks is joined with spaces; a blank line in a value elsewhere ends the paragraph

An entry that carries a line (`markDefinitions`) prints nothing; it tells `remarkCrossReferences` where its key was defined.

## Markdown from the Tree

`stringifyMarkdown` (`src/core/pipeline/markdown-options.ts`) is `remark-stringify` with GFM and handlers for the project's nodes. Underscores are written as they were: the escaped ones are in the tree, and no other is emphasis where it stands. Emphasis and bold are written only with asterisks, also when nested: `mdast-util-to-markdown` 2.2 would choose underscores for some. The compiler stores the tree in `DocumentState` before writing, which is how `result.ast` is the same tree the Markdown was written from. Markdown with tracking spans is written from its `data.highlighted`.

## HTML from the Tree

`renderHtmlBody` (`src/core/pipeline/html-body.ts`) is the only way from a document to HTML. The HTML, PDF and DOCX outputs and the browser bundle all use it.

1. It clones the tree, so the result can be rendered again. With `highlight` the tree is its `data.highlighted`, the one of the review variant.
2. With `highlight`, `placeSpans` makes the tracking spans.
3. `remark-rehype` and `rehype-stringify` write the HTML. Code and text are escaped whatever they hold; HTML that the author wrote is kept.
4. `applyDomTransformations` adapts it to a legal document with cheerio: short lists get `no-break`, one-paragraph items are compacted, tables are wrapped in `table-responsive`, images get an empty `alt`, and footnotes become a `footnotes` block.

`HtmlGenerator` (`src/extensions/generators/html-generator.ts`) wraps the body in a document with the default stylesheet (from `package-resources.ts`) or the one the caller gives, plus the highlight stylesheet in the review variant.

## What Is Not a Plugin

- Imports: resolved before parsing (step 3)
- Optional clauses and the template: before parsing (steps 5 and 6)
- Field substitution: markers in the text and `remarkValues` on the tree

The clause plugin of earlier versions no longer exists. See `plugin-capabilities.md` for how plugin order is enforced.
