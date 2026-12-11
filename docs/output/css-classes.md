# CSS Classes Reference

The HTML output (and the PDF and DOCX made from it) carries CSS classes you can
style. They fall in three groups: classes of **legal headers**, classes of the
**review markup**, and classes of the **layout**.

Everything here can be checked on the output of `legal-md document.md --html`.

## Table of Contents

- [Legal Header Classes](#legal-header-classes)
- [Review Classes](#review-classes)
- [Layout Classes](#layout-classes)
- [Classes you write yourself](#classes-you-write-yourself)
- [Styling](#styling)
- [Stylesheets in the package](#stylesheets-in-the-package)

## Legal Header Classes

A legal header (`l.`, `ll.`, `lll.`, ... up to nine `l`) gets the class
`legal-header-level-N`, where N is its level.

| Level | Element | Class                  |
| ----- | ------- | ---------------------- |
| 1     | `<h1>`  | `legal-header-level-1` |
| 2     | `<h2>`  | `legal-header-level-2` |
| 3     | `<h3>`  | `legal-header-level-3` |
| 4     | `<h4>`  | `legal-header-level-4` |
| 5     | `<h5>`  | `legal-header-level-5` |
| 6     | `<h6>`  | `legal-header-level-6` |
| 7     | `<p>`   | `legal-header-level-7` |
| 8     | `<p>`   | `legal-header-level-8` |
| 9     | `<p>`   | `legal-header-level-9` |

Levels 7 to 9 are numbered paragraphs, because HTML has no `<h7>`. A Markdown
heading (`#`, `##`) is a plain element with no class.

The default stylesheet tells the two apart. A Markdown heading is a title: bold, a
little larger than the text (a `#` heading is centered, as a title), and kept on the page of the
text that follows it. A legal header is a provision:

| Level  | In the default stylesheet                                                                      |
| ------ | ---------------------------------------------------------------------------------------------- |
| 1      | Bold, left-aligned, a little larger than the text, no rule; kept with what follows it          |
| 2 to 9 | Like the text (size, weight, color, justified), indented 1.5em more at each level from level 3 |

The page may break before, after and inside a header of level 2 or below.

So a run of clauses (`ll.` after `ll.`) flows from one page to the next like the
paragraphs around it.

```markdown
---
level-one: 'Article %n.'
level-two: 'Section %n.'
---

l. General Provisions

ll. Definitions

lllllll. Seventh level

# A Markdown heading
```

```html
<h1 class="legal-header-level-1">Article 1. General Provisions</h1>
<h2 class="legal-header-level-2">Section 1. Definitions</h2>
<p class="legal-header-level-7">1. Seventh level</p>
<h1>A Markdown heading</h1>
```

The number formats and the header syntax are in
[Headers and Numbering](../features/headers-numbering.md).

## Review Classes

Only the review variant (`<name>.HIGHLIGHT.html`, see
[Field Highlighting](field-highlighting.md)) has them. A tracked value is wrapped
in `<span class="legal-field KIND" data-field="NAME">`:

| Class            | Meaning                                                |
| ---------------- | ------------------------------------------------------ |
| `legal-field`    | On every tracked value                                 |
| `imported-value` | The field has a value from the data                    |
| `missing-value`  | The field has no value and is printed as `{{name}}`    |
| `highlight`      | A helper result, a cross-reference or a winning branch |

`data-field`, `data-logic-helper` and `data-logic-result` are described in
[Field Tracking](../processing/field-tracking.md).

## Layout Classes

Some classes come from the HTML step, others you write in the document.

Added to the output for you:

| Class               | Added to                                                           |
| ------------------- | ------------------------------------------------------------------ |
| `no-break`          | A list with four items or fewer, so it does not split across pages |
| `table-responsive`  | A `<div>` that wraps every `<table>`                               |
| `page-break-before` | Every element that has the class `page-break`                      |
| `footnotes`         | The `<div>` with the footnotes at the end of the document          |

`<img>` elements without `alt` get `alt=""`.

Classes the default stylesheet defines, for HTML you write in the document (see
[Classes you write yourself](#classes-you-write-yourself)):

| Class                | Effect                                                       |
| -------------------- | ------------------------------------------------------------ |
| `.text-center`       | Centered text                                                |
| `.text-muted`        | Muted color                                                  |
| `.confidential`      | Full-width banner, white uppercase text on the accent color  |
| `.separator`         | Full-width banner, white uppercase text on the primary color |
| `.algorithm`         | Monospace block with an accent left border                   |
| `.table-of-contents` | Table of contents container, with no list marker             |
| `.signatures`        | Signature table layout                                       |
| `.page-break`        | A page break before the element                              |
| `.page-break-before` | A page break before the element                              |
| `.page-break-after`  | A page break after the element                               |

### In DOCX

DOCX does not run CSS. It maps these classes to Word styles when it builds the
file, so the effect is close to the HTML one, not identical:

| Class                                          | In the `.docx`                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| `legal-header-level-1` to `-6`                 | The Word heading styles, and the formatting the class adds to them |
| `legal-header-level-7` to `-9`                 | The body style, and the formatting the class adds to it            |
| `imported-value`, `missing-value`, `highlight` | Run formatting, in the review variant only                         |
| `text-center`                                  | Centered paragraph                                                 |
| `text-muted`                                   | Muted run color                                                    |
| `confidential`, `separator`, `algorithm`       | Their own paragraph styles                                         |
| `table-of-contents`                            | Container style with no list markers                               |
| `signatures` (on a table)                      | Signature table layout and borders                                 |
| `page-break`, `page-break-before`              | Page break before                                                  |
| `page-break-after`                             | Page break after                                                   |

## Classes you write yourself

The document can contain HTML, and it is kept as written. This is how you use the
layout classes:

```markdown
<div class="page-break"></div>

<p class="confidential">CONFIDENTIAL</p>
```

Signature lines have their own syntax and markup: see
[Signature Lines](../features/signature-lines.md).

## Styling

A stylesheet you pass with `--css` (`cssPath` in the API) replaces the default
one. Style the classes above as you would any HTML:

```css
.legal-header-level-1 {
  font-size: 1.6em;
  break-after: avoid;
}

/* Clauses that read as headings again */
.legal-header-level-2 {
  font-weight: 600;
}

.legal-header-level-7,
.legal-header-level-8,
.legal-header-level-9 {
  margin-left: 2em;
}

@media print {
  .no-break {
    break-inside: avoid;
  }
}
```

Colors of the review markup are CSS variables; see
[Field Highlighting](field-highlighting.md#styling-the-highlights).

## Stylesheets in the package

| File                       | Purpose                                               |
| -------------------------- | ----------------------------------------------------- |
| `src/styles/default.css`   | Default document stylesheet; embedded in every output |
| `src/styles/highlight.css` | Review stylesheet; added to the `.HIGHLIGHT` variants |

Both are embedded in the package when it is built, so they do not depend on the
current directory. A stylesheet can define `--logo-filename` for the logo of PDF
and DOCX output: see [PDF Generation](pdf-generation.md#logo) and
[DOCX Generation](docx-generation.md#header-footer-and-logo).

## See Also

- [Field Highlighting](field-highlighting.md)
- [Headers and Numbering](../features/headers-numbering.md)
- [CLI Reference](../cli_reference.md)
