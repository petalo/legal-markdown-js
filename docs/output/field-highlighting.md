# Field Highlighting

The review variant of a document shows, field by field, what the template
printed: a value from the data, a computed result, or a hole where data is
missing. It is meant for the person who checks the document before it is sent.

## Table of Contents

- [Getting the review variant](#getting-the-review-variant)
- [What the colors mean](#what-the-colors-mean)
- [What is in each variant](#what-is-in-each-variant)
- [Styling the highlights](#styling-the-highlights)
- [Review workflow](#review-workflow)
- [Troubleshooting](#troubleshooting)

## Getting the review variant

`--highlight` asks for the review variant next to the normal one, for every
format you request:

```bash
legal-md contract.md --html --highlight
```

```text
[ok] Files generated successfully!

📄 Generated files:

   HTML:
   /path/to/contract.html
   /path/to/contract.HIGHLIGHT.html
[WARN] 1 unresolved field: client.email
```

`contract.html` is the document as it is sent. `contract.HIGHLIGHT.html` is the
same document with the review markup and the highlight stylesheet. The same
holds for `--pdf` (`contract.pdf`, `contract.HIGHLIGHT.pdf`) and `--docx`
(`contract.docx`, `contract.HIGHLIGHT.docx`). `--highlight` without
`--html`, `--pdf` or `--docx` writes no extra file.

`processing.highlight: true` in the configuration makes `--highlight` the
default.

## What the colors mean

| Color  | Class            | Meaning                                                          |
| ------ | ---------------- | ---------------------------------------------------------------- |
| Blue   | `imported-value` | The field has a value from the document data                     |
| Red    | `missing-value`  | The field has no value: its `{{name}}` is printed as written     |
| Yellow | `highlight`      | A helper result, a cross-reference, or the `#if` branch that won |

For this document:

```markdown
---
title: Service Agreement
author: Jane Doe
version: 1.2.0
client:
  name: Acme Corp
amount: 50000
---

l. Parties

Client: {{client.name}}. Email: {{client.email}}. Fee: {{formatCurrency amount "USD"}}.
```

the paragraph of `contract.HIGHLIGHT.html` is

```html
<p>
  Client: <span class="legal-field imported-value" data-field="client.name">Acme Corp</span>.
  Email: <span class="legal-field missing-value" data-field="client.email">{{client.email}}</span>.
  Fee: <span class="legal-field highlight" data-field="amount">$50,000.00</span>.
</p>
```

(wrapped here to read; the file has it on one line). The Client is blue, the
Email red and the Fee yellow. The meaning of `data-field` and the full list of
spans is in [Field Tracking](../processing/field-tracking.md).

Only values the template prints are highlighted. Text in code blocks and plain
text of the document are not.

## What is in each variant

| File                                | Tracking markup | Highlight stylesheet |
| ----------------------------------- | --------------- | -------------------- |
| `contract.html`, `.pdf`, `.docx`    | No              | No                   |
| `contract.HIGHLIGHT.html` and so on | Yes             | Yes                  |

The normal variant of `contract.html` has the same paragraph with no spans:

```html
<p>Client: Acme Corp. Email: {{client.email}}. Fee: $50,000.00.</p>
```

In DOCX the highlights are native Word formatting: font color plus the nearest
color of Word's fixed highlight palette, with no run borders or shading. See
[DOCX Generation](docx-generation.md).

## Styling the highlights

The review stylesheet is embedded from the package (`src/styles/highlight.css`)
and colors everything through CSS variables:

| Variable                      | Default   |
| ----------------------------- | --------- |
| `--highlight-imported-border` | `#0066cc` |
| `--highlight-imported-bg`     | `#e6f3ff` |
| `--highlight-imported-text`   | `#004085` |
| `--highlight-missing-border`  | `#dc3545` |
| `--highlight-missing-bg`      | `#fff5f5` |
| `--highlight-missing-text`    | `#dc3545` |
| `--highlight-logic-border`    | `#ffc107` |
| `--highlight-logic-bg`        | `#f9f3df` |
| `--highlight-logic-text`      | `#856404` |

A `--css` file replaces the default document stylesheet, but the review
stylesheet is always added after it. A plain `:root` rule in your file is
therefore overridden by the review stylesheet's own `:root`. Give your rule a
higher specificity:

```css
html:root {
  --highlight-missing-bg: #ffe0e0;
  --highlight-missing-border: #b00020;
}
```

From the API you can instead replace the review stylesheet with
`highlightCssPath`. The classes you can target are in
[CSS Classes](css-classes.md).

In print the highlights keep their colors (`print-color-adjust: exact`), so a
`.HIGHLIGHT.pdf` shows them.

## Review workflow

1. Generate both variants and read the warnings.

   ```bash
   legal-md contract.md --pdf --highlight
   ```

   Missing data is listed on stderr: `[WARN] 1 unresolved field: client.email`.
   The exit code is 0.

2. Open `contract.HIGHLIGHT.pdf` and look for red.

3. Fill the data in the front matter, and generate again. To make an unresolved
   field a failure, for example in CI, add `--strict`:

   ```bash
   legal-md contract.md --html --strict
   ```

   ```text
   [error] UNRESOLVED_FIELDS: 1 unresolved field: client.email
   ```

   The files are still written, and the exit code is 7.

4. Send `contract.pdf`, the normal variant.

To check completeness from code, use the field report: see
[Field Tracking](../processing/field-tracking.md#a-completeness-check).

## Troubleshooting

**There is no `.HIGHLIGHT` file.** Pass `--highlight` together with `--html`,
`--pdf` or `--docx`.

**My colors are ignored.** The review stylesheet comes after your `--css` file.
Use a more specific selector, such as `html:root`, as shown above.

**A field in a code block is not highlighted.** Code is printed as written and is
not a field.

## See Also

- [Field Tracking](../processing/field-tracking.md) - the markup and the report
- [CSS Classes](css-classes.md) - class reference
- [PDF Generation](pdf-generation.md), [HTML Generation](html-generation.md),
  [DOCX Generation](docx-generation.md)
