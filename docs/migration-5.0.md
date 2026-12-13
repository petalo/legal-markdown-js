# Migrating from 4.x to 5.0

5.0 reads a document with a stricter parser, prints every value the same way and tells you when
something is wrong. A document written for 4.x does one of three things on 5.0: it prints the same,
it prints something different with no error, or it stops. This page lists every incompatible change
in that order of risk, so the first section is the one to read even if you read nothing else:

1. [Changes that alter the output with no error](#1-changes-that-alter-the-output-with-no-error)
2. [Changes that stop with an error](#2-changes-that-stop-with-an-error)
3. [What is gone](#3-what-is-gone)
4. [Output files, CLI, configuration, library and distribution](#4-output-files-cli-configuration-library-and-distribution)

Each change says what it was, how it shows on 5.0 (a warning, an error with its exit code, or a
silent difference) and what to write instead. An example shows the document as it was written for
4.x, with what 5.0 does with it, and then the way to write it now. Every example is run by the docs
test (`tests/unit/docs/docs-migration.test.ts`): what the page shows, the output, the warning, the
exit code or the file, is what the code does. The templates and helpers themselves are described in the
[features](features/README.md) and [helpers](helpers/README.md) pages; the translation of the
3.x function-call syntax is in [Migrating templates to the Handlebars syntax](handlebars-migration.md).

## Before you upgrade

- Install Node 24 or later: `engines.node` is `>=24` and 5.0 is not tested on an earlier version.
- Process every document with 5.0 and compare it with what 4.x printed. The differences of section
  1 are silent by nature: only a comparison finds them.
- Run the documents with `--strict`. A field that is left unresolved is a warning on stderr (4.x
  dropped every warning), and `--strict` turns it into exit code 7 while still writing the
  document. In the library, the warnings are in `result.warnings`.
- The exit codes are 0 for success, 1 for an unclassified error, and 2 to 7 for the errors of
  section 2; they are listed in the [CLI reference](cli_reference.md#exit-codes). 4.x exited with 1
  for every error and, for most of the cases below, with 0.

## 1. Changes that alter the output with no error

### 1.1 `[{{key}}, text]` no longer prints the value

`[{{key}}text]` is an optional clause in the form of the original Legal Markdown specification: the
text is printed when `key` is true, and the value is not printed. 4.x printed the value and kept the
bracket. 5.0 warns, because the document most likely meant the value:

```markdown
---
key: Acme
---

Paid by [{{key}}, text] today.
```

```text
warning: is an optional clause and does not print the value of "key"
Paid by , text today.
```

To print the value, escape the bracket or write the clause with its condition after it:

```markdown
---
key: Acme
---

Paid by \[{{key}}, text] today. Paid by {{key}}[, text]{key} again.
```

```text
Paid by \[Acme, text] today. Paid by Acme, text again.
```

### 1.2 Cross-reference keys: `|key|` is defined at the start of the title

A key is defined only at the start of the title of a header, `l. |pay| Payment`. 4.x also took the
key at the end of the title and in a Markdown heading (`# Payment |pay|`); on 5.0 a key there defines
nothing and stays in the title, and every `|key|` that is not a definition is a reference. 5.0 warns about the references that no header defines, which stay as written (and are
fatal with `--strict`). A key has letters, digits, `_`, `.` and `-`. References in raw HTML blocks
are not replaced. A `|key|` at the end of a title also gets a warning with the file and line and the
way to write it.

```markdown
l. Payment |pay|

See |pay|.
```

```text
warning: |pay|
# 1. Payment |pay|

See |pay|.
```

```markdown
l. |pay| Payment

See |pay|.
```

```text
# 1. Payment

See 1..
```

The text of a reference is the prefix that the cited header prints, here `1.`, with the period of
the format. See [Cross-references](features/cross-references.md).

### 1.3 `|word|` no longer reads the metadata

`|word|` used to print the metadata key of the same name when no header defined it. Metadata are
printed with `{{word}}` only:

```markdown
---
title: Services Agreement
---

This is the |title|.
```

```text
warning: |title|
This is the |title|.
```

```markdown
---
title: Services Agreement
---

This is the {{title}}.
```

```text
This is the Services Agreement.
```

### 1.4 `{{field}}` prints text and `{{{field}}}` prints inline Markdown

The value of `{{field}}` is literal text, in the document, in helpers and in loops. In the document
itself 4.x already printed it that way, but in a loop or as the result of a helper it read the value
as Markdown and as a template: a `{{field}}` inside a value was replaced, `**bold**` was emphasis
and `l. Item header` became a numbered header. 5.0 prints the characters as they are. To print a
value that holds emphasis, links or code, write three braces; the value is then read as inline
Markdown, and it never creates headers, references, imports or templates, nor HTML.

```markdown
---
other: OTHER
name: "*Acme*"
items:
  - "**bold** {{other}}"
  - "l. Item header"
---

{{#each items}}
{{this}}

{{/each}}

{{concat name " and " "**Co**"}}
```

```text
\*\*bold\*\* {{other}}

l. Item header

\*Acme\* and \*\*Co\*\*
```

```markdown
---
name: "*Acme*"
---

{{{name}}} and {{{concat name " and " "**Co**"}}}
```

```text
*Acme* and *Acme* and **Co**
```

### 1.5 Empty and missing values

An empty text prints nothing and counts as filled, at the top level too. An absent or null value
stays as `{{field}}` and counts as unresolved, in the document, in helpers and in loops, and inside
a loop a field is read from the current item only: it no longer falls back to the document. A helper
with a missing or null operand stays as written instead of printing `NaN` or aborting the document.
So do the absent items of a loop, `@key` outside a loop, an object, and a list that holds an object
or a null.
A value in the form `[TEXT]` is a normal value and is printed; 4.x took it for pending and left the
field as written. It counts as unresolved only with `--bracketed-as-pending`.

```markdown
---
empty: ""
name: Root
parties:
  - name: Ana
  - {}
---

[{{empty}}] [{{absent}}] {{multiply price quantity}}

{{#each parties}}{{name}}; {{/each}}
```

```text
warning: Unresolved field: {{absent}}
\[] \[{{absent}}] {{multiply price quantity}}

Ana; {{name}};
```

To read a field of the document inside a loop, go up one level with `{{../name}}`:

```markdown
---
name: Root
parties:
  - name: Ana
  - {}
---

{{#each parties}}{{name}}/{{../name}}; {{/each}}
```

```text
warning: Unresolved field: {{name}}
Ana/Root; {{name}}/Root;
```

### 1.6 Dates are calendar dates

A date of the frontmatter is a day of the calendar with no time and no zone. The `timezone` key is
ignored. 4.x built a `Date` at midnight UTC, so a document processed west of UTC printed the day
before: `2025-01-15` came out as January 14 in Los Angeles. Without a format, a date prints as ISO
(`2025-01-15`) or with `date-format`, also in loops and from `addYears`, `addMonths` and `addDays`,
which 4.x printed as a JavaScript `Date`.

```markdown
---
start: 2025-01-15
timezone: America/New_York
date-format: "MMMM D, YYYY"
---

{{start}} / {{formatDate start "ISO"}} / {{addDays start 30}}
```

```text
January 15, 2025 / 2025-01-15 / February 14, 2025
```

`legal` prints `October 26, 2025`, so `{{@today[legal]}}` loses the ordinal ("October 26th, 2025").
Write `date-format: "MMMM Do, YYYY"` for the ordinal. `@today` is the local date of whoever runs
the command and is read only as the whole value of a field, quoted or not, or in `{{@today}}`.

```markdown
Signed on {{@today[legal]}}.
```

```text
Signed on October 26, 2025.
```

```markdown
---
signed: "@today"
date-format: "MMMM Do, YYYY"
---

Signed on {{signed}}.
```

```text
Signed on October 26th, 2025.
```

### 1.7 Headers

Every `l.` takes a number: the title is not read. A title that looks numbered (`J. Smith`,
`Section 2`) was left without a number by 4.x. The numbering changes with it for the documents that
have one.

```markdown
l. J. Smith

l. Section 2 overview

l. Plain
```

```text
# 1. J. Smith

# 2. Section 2 overview

# 3. Plain
```

Other changes of the numbering, all described in [Headers and numbering](features/headers-numbering.md):

- Format tokens written together are consecutive levels: `(%n%a)` in level 4 is the number of level
  3 and the letter of level 4. A level that the document skips counts as 0, so a level 4 header
  straight after a level 1 prints `(0a)`.
- Letters go on after `z` with `aa`, `ab`; 4.x printed `{`.
- Zero padding in a format (`%02n`) is at most 20 digits.
- Levels 7 to 9 are numbered paragraphs, with no `#`, and have their own CSS class.

```markdown
---
level-1: "Article %n."
level-3: "(%n)"
level-4: "(%n%a)"
---

l. Definitions

llll. Control
```

```text
# Article 1. Definitions

####       (0a) Control
```

```markdown
---
level-1: "Article %n."
level-2: "Section %n."
level-3: "(%n)"
level-4: "(%n%a)"
---

l. Definitions

ll. Terms

lll. Affiliate

llll. Control
```

```text
# Article 1. Definitions

##   Section 1. Terms

###     (1) Affiliate

####       (1a) Control
```

A hard break ends a header: the lines after it are the text that follows, not part of the title.
4.x glued them onto the title (`# 1. Partiesthe rest`).

```markdown
l. Parties\
the rest
```

```text
# 1. Parties

the rest
```

### 1.8 Optional clauses `[text]{condition}` are evaluated

The condition is evaluated like the one of `{{#if}}`: expressions, paths with dots and a list that is
empty (false) work, and inside a loop the condition reads the item. 4.x understood only a plain
field (an empty list counted as true) and dropped the text of every other condition, `plan.tier ==
"gold"` and the `vip` of the item included. A clause whose condition cannot be evaluated is an
error (section 2.2), not a missing text. A header whose whole title is a removed clause disappears.

```markdown
---
plan:
  tier: gold
n: 3
list: []
items:
  - name: A
    vip: true
  - name: B
    vip: false
---

[Gold plan.]{plan.tier == "gold"} [More than two.]{n > 2} [Never.]{list}

{{#each items}}{{name}}: [VIP]{vip}; {{/each}}
```

```text
Gold plan. More than two.

A: VIP; B: ;
```

### 1.9 Imports

The frontmatter of an imported file is merged for real: the main document wins, then the first import
in order of appearance, nested ones included, and the merge is by leaf. The imported text goes
through the same template pass as the main document, so its `{{fields}}` are resolved with the
merged metadata. In 4.x neither the imported text nor the main one could use a key that only the
import defined: the fields stayed as `{{party}}`.

<!-- file: parts/party.md -->

```markdown
---
title: Imported title
party: Acme
---

Services for {{party}}.
```

```markdown
---
title: Main title
---

@import parts/party.md

{{title}} / {{party}}
```

```text
Services for Acme.

Main title / Acme
```

`@import` is a directive only on a line that holds nothing else. In a sentence, a list item, a
quote or a clause it is text: 4.x imported the file there, and 5.0 prints it as written, with a
warning and exit 0.

```markdown
Services for @import parts/party.md in a sentence.
```

```text
Services for @import parts/party.md in a sentence.

warning: is not alone on its line
```

### 1.10 Code and `\{{ }}` are literal

Fields, clauses and imports are not read inside a fenced block or inline code, and `\{{field}}`
prints `{{field}}`. 4.x replaced the field inside the code and printed a placeholder for the escape.

````markdown
---
field: Acme
---

Code `{{field}}` and \{{field}} and {{field}}.

```
{{field}}
```
````

````text
Code `{{field}}` and {{field}} and Acme.

```
{{field}}
```
````

### 1.11 Numbers

Helpers read a text amount without guessing. `"1.500"` could be one and a half or one thousand five
hundred, and 4.x read it as 1.5: `{{formatCurrency "1.500" "USD"}}` printed `$1.50`. 5.0 stops with
exit code 6 (section 2.2). `inputFormat="en"` or `inputFormat="eu"` declares the format. Rounding is
now the same in `round`, `formatNumber`, `formatCurrency`, `formatEuro`, `formatDollar`,
`formatPound`, `formatPercent` and the cents of `numberToWords`: half away from zero, on the decimal
value as written. 4.x rounded the binary approximation, so `round -2.5` printed `-2` and
`1.005` rounded to `1.00`. Also in 5.0: `and` and `or` take any number of operands and the decimals
argument of the currency and percent helpers is passed through. See [Number helpers](helpers/number-helpers.md).

```markdown
{{round 2.5}} {{round -2.5}} {{formatCurrency 1.005 "USD"}}
```

```text
3 -3 $1.01
```

```markdown
{{formatCurrency "1.500" "USD" inputFormat="eu"}} / {{formatCurrency "1.500,25" "USD" inputFormat="eu"}}
```

```text
$1,500.00 / $1,500.25
```

### 1.12 `@include` is text and `--no-mixins` leaves the fields alone

`@include name` is no longer expanded: it prints as written. Use `@import`. `--no-mixins` means "do
not substitute `{{fields}}`", as in the original specification: it leaves fields, `{{#if}}` and
`{{#each}}` blocks, helpers and `{{@today}}` as written. In 4.x it only skipped `@include`.

<!-- options: {"noMixins": true} -->

```markdown
---
field: Acme
---

Hello {{field}} on {{@today}}. @include parts/party.md
```

```text
Hello {{field}} on {{@today}}. @include parts/party.md
```

### 1.13 Generated HTML, Markdown and the head of the page

- The `<head>` has `<meta>` tags only for `author`, `description`, `date` and `keywords`, plus
  `<title>` and the `lang` attribute, and every value is escaped. 4.x wrote a `<meta>` for every
  key of the frontmatter, `version`, `title` and your own fields included. Export the rest with
  `--export-yaml` or `--export-json`, which no longer write keys that start with an underscore.
- Legal headers carry `legal-header-level-N` classes. Only the highlighted variant has the
  `legal-field` and `data-field` spans. Code blocks are escaped. A signature line is
  `span.signature-line` also when it is alone in a line. Footnotes are in `div.footnotes`. See
  [CSS classes](output/css-classes.md).
- In Markdown, an escaped underscore keeps its escape, and bare e-mail addresses and URLs keep their
  form; in the other outputs they are links, but an address printed by a field is text: write
  `[{{contact.email}}](mailto:{{contact.email}})`. The inline code of a title stays code. Links, images and escapes of a title are kept.
- In Markdown, emphasis and bold are always written with asterisks, also when one is inside the other.
- The footer of a PDF with the version and the page number is printed by the command only when the
  document has a `version`; the library (`generatePdf` with `puppeteer`) prints `Pg: 1 / 1` and no
  version either way. There is no header or footer from the browser. Without a `--logo-filename` the default
  stylesheet does not ask for a logo from the network.
- The Markdown that is written next to an HTML, PDF or DOCX is indented by level, unless
  `--no-indent`. 4.x wrote it flat.
- The title of the HTML, PDF and DOCX is `--title`, then the `title` of the frontmatter, then the
  name of the file, also in `legal-md ui`. The command of 4.x never read the frontmatter.
- The PDF of the command prints the logo of `--logo-filename`, with every connector. 4.x printed it
  only from the library with `puppeteer`.
- A dot that is not a document extension is part of the name: `"v1.2" --html` writes `v1.2.html`, not `v1.html`. The list of written files includes the metadata.
- `--highlight` puts no tracking spans in a Markdown output; `--enable-field-tracking` does.
- `--html --stdout --highlight` prints the highlighted variant, without writing a file.

<!-- file: contract.md -->

```markdown
l. Services

ll. Scope
```

```bash
legal-md contract.md --html --to-markdown
```

```text
file: contract.html
file has: contract.processed.md | ##   1. Scope
```

```bash
legal-md contract.md --html --to-markdown --no-indent
```

```text
file has: contract.processed.md | ## 1. Scope
```

The HTML generator no longer looks for front matter in the text it receives. 4.x took a text that
starts with a `---` line as front matter and dropped everything up to the next `---` line, so a
document that began with a thematic break lost the text between its first two breaks in the
HTML.

<!-- file: breaks.md -->

```markdown
---
title: Terms
---

---

Kept in 5.0.

---

Final text.
```

```bash
legal-md breaks.md --html
```

```text
file has: breaks.html | Kept in 5.0.
```

A value used as the target of a link keeps its scheme, `javascript:`, `vbscript:` and `data:`
included, in `[x]({{u}})` and in `{{{m}}}`. 4.x gave no live link with the value in either form.
The values are still escaped as text, and the HTML that the author writes is still not
sanitized. See [Security](reference/security.md#output).

<!-- file: link.md -->

```markdown
---
u: "javascript:alert(1)"
m: "[x](javascript:alert(1))"
---

A [x]({{u}}) B

C {{{m}}} D

E {{m}} F
```

```bash
legal-md link.md --html
```

```text
file has: link.html | <p>A <a href="javascript:alert(1)">x</a> B</p>
file has: link.html | <p>C <a href="javascript:alert(1)">x</a> D</p>
file has: link.html | <p>E [x](javascript:alert(1)) F</p>
```

The title of the frontmatter and the highlighted variant on stdout:

<!-- file: titled.md -->

```markdown
---
title: Services Agreement
client: Acme
---

Services for {{client}}.
```

```bash
legal-md titled.md --html --stdout --highlight
```

```text
output has: <title>Services Agreement</title>
output has: data-field="client"
```

```bash
legal-md titled.md --html --stdout --title titled
```

```text
output has: <title>titled</title>
```

## 2. Changes that stop with an error

### 2.1 Front matter and imports

| Document                                                                                                         | 4.x                                         | 5.0                                                                            |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------ |
| Invalid YAML in the frontmatter, of the document or of an import                                                 | printed the document without it             | exit 5 with the file and the line; the library rejects with `YamlParsingError` |
| Blank lines next to both `---` lines, or before the first one, around text that is or tries to be a YAML mapping | dropped the block, or printed it as text    | exit 5                                                                         |
| `@import` of a file that does not exist or cannot be read                                                        | printed `@import file`                      | exit 3                                                                         |
| `@import file#Section` of a section that does not exist                                                          | imported the whole file                     | exit 3                                                                         |
| A circular import, or more than 10 nested imports                                                                | printed `@import file`                      | exit 3                                                                         |
| `@import` outside the directory of the document and the allowed roots                                            | read the file                               | exit 3 (see 4.1)                                                               |
| `@import path` followed by more text on the line                                                                 | imported the file in the middle of the line | exit 6                                                                         |
| `date-format` that is not a named format or a pattern with a date token                                          | ignored it                                  | exit 5                                                                         |
| A date that does not exist, such as `2025-02-30`                                                                 | moved it to the next month (March 2)        | exit 5 with the file and the line                                              |

A date that is not on the calendar is an error. 4.x rolled it over to the next month, so
`2025-02-30` printed `2025-03-02`:

```markdown
---
signed: 2025-02-30
---

{{signed}}
```

```text
Error (exit 5): Invalid date: 2025-02-30
```

The `---` fences of the frontmatter must be lines of their own.

```markdown
---
title: [unclosed
---

Text
```

```text
Error (exit 5): Invalid YAML Front Matter
```

A document that starts with blank lines before the `---` block exits with 5 if the block is, or
tries to be, YAML. Remove the blank lines, or write `***` for a thematic break:

```markdown

---
title: Padded
---

Text
```

```text
Error (exit 5): there are blank lines before the first "---" line
```

Padded text that is not YAML is not front matter. 4.x dropped it when the document started with
two `---` lines; 5.0 keeps it as text between two thematic breaks:

```markdown
---

Padded text, not YAML.

---

More text
```

```text
---

Padded text, not YAML.

---

More text
```

```markdown
Text

***

More text
```

```text
Text

---

More text
```

```markdown
@import parts/party.md extra
```

```text
Error (exit 6): @import
```

### 2.2 Templates

| Document                                                                                                                                                                      | 4.x                                                                            | 5.0                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| A key of a cross-reference defined twice                                                                                                                                      | numbered both headers                                                          | exit 6 naming the two lines                                  |
| A `[` with no pair in front of an optional clause in the same paragraph, or one that starts a paragraph and has the form of a clause of several                               | paired the `[` with the clause; a false condition dropped text, silently       | exit 6; write `\[` for a bracket that is text                |
| A `]{condition}` with no `[` left for it, after another bracket or clause that is closed in the same paragraph, or after one that starts a paragraph when it ends a later one | printed the text and `]{condition}`                                            | exit 6; write `\]` for a bracket that is text                |
| A clause whose condition cannot be evaluated                                                                                                                                  | removed its text                                                               | exit 6                                                       |
| A chained comparison, `a > b > c`, in a block or in a clause                                                                                                                  | compared `true` or `false` with `c` in a block; removed the text of the clause | exit 6; write `a > b && b > c` (`(a > b) == c` is as before) |
| A condition that is not one expression, an unknown helper, a partial, an inline helper used as a block                                                                        | ran or not depending on the branch that was taken                              | exit 6, also in a branch that does not run                   |
| Arithmetic with a text that is not a number                                                                                                                                   | printed `NaN`                                                                  | exit 6                                                       |
| An ambiguous number such as `"1.500"`                                                                                                                                         | read it as 1.5                                                                 | exit 6                                                       |
| `formatDate` with a format that has no date token                                                                                                                             | printed the format                                                             | exit 6 (exit 5 in the frontmatter)                           |
| `addDays`, `addMonths` or `addYears` with an amount that is not a number                                                                                                      | printed `Invalid Date`                                                         | exit 6                                                       |

```markdown
l. |same| One

l. |same| Two
```

```text
Error (exit 6): the reference key "same" is already defined
```

```markdown
A [ stray bracket before [an optional clause]{x} here.
```

```text
Error (exit 6): has no pair in front of the optional clause
```

```markdown
---
x: 1
---

A \[ stray bracket before [an optional clause]{x} here.
```

```text
A \[ stray bracket before an optional clause here.
```

```markdown
A [clause with a stray ] bracket]{x} here.
```

```text
Error (exit 6): has no pair: another "]" closes the bracket
```

```markdown
---
x: 1
y: 1
---

[One]{x} and the second one without its bracket]{y}.
```

```text
Error (exit 6): has no pair: another "]" closes the bracket
```

```markdown
---
x: 1
y: 1
---

A [clause with a stray \] bracket]{x} here. [One]{x} and [the second one]{y}.
```

```text
A clause with a stray ] bracket here. One and the second one.
```

```markdown
---
x: 1
---

[Broken.]{(x ===}
```

```text
Error (exit 6): cannot evaluate the condition
```

```markdown
---
a: 3
b: 2
c: 5
---

{{#if a > b > c}}Decreasing.{{/if}}
```

```text
Error (exit 6): comparisons cannot be chained; write "a > b && b > c"
```

```markdown
---
a: 3
b: 2
c: 5
---

{{#if a > b && b > c}}Decreasing.{{else}}Not decreasing.{{/if}} [Grouped by hand.]{(a > b) == (c > b)}
```

```text
Not decreasing. Grouped by hand.
```

```markdown
{{formatCurrency "1.500" "USD"}}
```

```text
Error (exit 6): Ambiguous number "1.500"
```

```markdown
---
start: 2025-01-15
---

{{addDays start "abc"}}
```

```text
Error (exit 6): addDays needs a number
```

### 2.3 Input and output

| Command                                                                                                   | 4.x                          | 5.0                                                                                    |
| --------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------- |
| Any error                                                                                                 | exit 1                       | exit 2 to 6 according to the table in the [CLI reference](cli_reference.md#exit-codes) |
| `.tex` and `.rst` input                                                                                   | read as Markdown             | exit 3                                                                                 |
| A missing source file                                                                                     | exit 1                       | exit 3                                                                                 |
| An output, a metadata export or an archive that resolves to the source file, also by symlink or hard link | overwrote the source         | exit 4, nothing is written                                                             |
| `--stdin` with two positional arguments                                                                   | took the first as the output | exit 2                                                                                 |
| `--archive-source` into the directory of the source                                                       | archived beside it           | exit 2                                                                                 |
| `config set` with an unknown key or an invalid value                                                      | wrote it                     | exit 2                                                                                 |
| `--strict` with fields left unresolved                                                                    | unknown option               | exit 7; the document is generated                                                      |
| An explicit `--css` that cannot be read, a metadata export that cannot be written                         | went on without it           | exit 3 and exit 4                                                                      |

The case with most to lose is the first of the output rows. In 4.x `--to-markdown` took the name of
the source, so `legal-md contract.md --html --to-markdown` replaced `contract.md` with the processed
text. 5.0 writes `contract.processed.md` and refuses to write over the input:

<!-- file: contract.md -->

```markdown
l. Services

ll. Scope
```

```bash
legal-md contract.md --to-markdown
```

```text
file: contract.processed.md
file has: contract.md | l. Services
```

```bash
legal-md contract.md contract.md
```

```text
exit 4
output has: OUTPUT_COLLISION
```

<!-- file: contract.tex -->

```tex
Not Markdown.
```

```bash
legal-md contract.tex --stdout
```

```text
exit 3
output has: UNSUPPORTED_INPUT
```

<!-- file: draft.md -->

```markdown
Services for {{client}}.
```

```bash
legal-md draft.md --stdout --strict
```

```text
exit 7
output has: Services for {{client}}.
output has: UNRESOLVED_FIELDS
```

```bash
legal-md config set bogus.key 1
```

```text
exit 2
output has: unknown configuration key
```

## 3. What is gone

| Gone                                                                                             | Instead                                                                                                 |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Node below 24                                                                                    | Use Node 24 or later. `engines.node` is `>=24`.                                                         |
| The CommonJS entry `dist/index.cjs` and its types                                                | The package is ESM only. On Node 24, `require('legal-markdown-js')` still works through `require(esm)`. |
| `@include`                                                                                       | `@import`, section 1.12.                                                                                |
| The `fieldPatterns` option and the `_field_mappings` metadata key                                | Nothing replaces them: fields are `{{field}}`.                                                          |
| The `timezone` key                                                                               | Dates are calendar dates, section 1.6.                                                                  |
| `--throwOnYamlError` and the `throwOnYamlError` option                                           | An invalid YAML is always an error, section 2.1.                                                        |
| `--validate-import-types` and `validateImportTypes`                                              | Nothing: imports are always checked as described in section 2.1.                                        |
| The `postinstall` script and the browser that was installed on the first PDF                     | `legal-md install-browser`, section 4.2.                                                                |
| `force_commands` for `--output-path`, `--export-yaml`, `--export-json` and the `Legal` page size | Pass the flag, section 4.3.                                                                             |
| A `[[list[0]]]` placeholder for the empty items of a list                                        | The item stays as `{{field}}` and counts as unresolved.                                                 |
| The `legal-md-ui` executable                                                                     | `legal-md ui`.                                                                                          |
| The three zip packages of a release, `install-from-npm-osx.sh` and `standalone.html`             | npm, the macOS binaries with `install.sh`, or Homebrew; section 4.5.                                    |
| `--disable-frontmatter-merge` printing the frontmatter of an import                              | It only stops the merge.                                                                                |

The library no longer exports these names; `processLegalMarkdown` does the work of the first three
and the tree functions have no replacement:

<!-- removed-exports -->

```text
processMixins
processTemplateLoops
detectSyntaxType
resolvePath
parseContentToAST
processMixinAST
classifyMixinType
detectBracketValues
unescapeBracketLiteral
fieldTracker
_applyDomTransformations
_applyFieldTrackingToOutput
_createLegalMarkdownProcessor
_escapeTemplateUnderscores
_findTemplateLoopRanges
_formatDateForYaml
_parseArguments
_preprocessConditionalComparisons
_preprocessConditionalExpression
_preprocessSimpleVariableMixins
_processDateReferencesInYaml
_processWithHandlebars
_registerVariableFallbackHelper
_removeYamlFrontmatter
_resolveConditional
_resolveHelper
_resolvePath
_splitAtTopLevelOperator
_stripOuterParentheses
_unescapeStructuralTags
```

`remarkImports`, `applyForceCommands`, `CliService.processContent` and the `applyFieldTracking` method of
`FieldTracker` are gone too. `@include`, section 1.12, is printed as text:

```markdown
@include parts/party.md
```

```text
@include parts/party.md
```

## 4. Output files, CLI, configuration, library and distribution

### 4.1 Where a document reads and writes

A document does not read or write outside its own directory unless you say so. An `@import`, a DOCX
image or a stylesheet named by `force_commands` outside the directory of the document exits with
3, and a `meta-*` output outside it exits with 4, unless the directory is in `paths.imports`, in
`--import-root` (repeatable) or in the `importRoots` option of the library. The error names the
file, the line and the key to add. `force_commands` can no longer turn on the metadata export.
Relative DOCX images are resolved from the directory of the document, not of the output; `meta-*`
outputs without `--output-path`, from the directory of the document and not of the cwd.

<!-- file: shared/clause.md -->

```markdown
Shared clause.
```

<!-- file: contracts/main.md -->

```markdown
@import ../shared/clause.md
```

```bash
legal-md contracts/main.md --stdout
```

```text
exit 3
output has: --import-root
```

```bash
legal-md contracts/main.md --stdout --import-root shared
```

```text
exit 0
output has: Shared clause.
```

An output path with a directory is respected, relative to the cwd, and the directories are created;
4.x put the file in `paths.output` (`DEFAULT_OUTPUT_DIR`) when it was set. `paths.input` and
`paths.output` apply only to names without a directory.

A logo of a PDF (`--logo-filename`) outside `paths.images`, the directory of the document and the
allowed roots is an error, in the command and in the library, as it is in a DOCX. 4.x read it from
anywhere.

<!-- file: logo/x.css -->

```css
:root {
  --logo-filename: ../logo.png;
}
```

<!-- file: logo/doc.md -->

```markdown
Text.
```

```bash
legal-md logo/doc.md logo/doc.pdf --pdf --css logo/x.css
```

```text
exit 3
output has: --import-root
```

The path of `--output-path` (`-o`), or of `exportPath` in the library, is the one that is written.
4.x used it for the YAML only: `--export-json -o x.json` wrote `metadata.json`, and with
`--export-yaml --export-json` only the YAML was written. Now the two formats are written, a file wins
over the `meta-json-output` or `meta-yaml-output` of the document, and one file for the two formats,
or for the export and the document, is a usage error. So is the path without `--export-yaml` or
`--export-json` in the command: 4.x ignored it and printed the document. An existing directory is a directory, also
with a dot in its name. A format that is not asked for is not written, whatever the document names.

<!-- file: meta.md -->

```markdown
---
title: Services
meta-json-output: other.json
---

Text.
```

```bash
legal-md meta.md out.md --export-json -o x.json
```

```text
file: x.json
file has: x.json | Services
```

```bash
legal-md meta.md out.md --export-yaml --export-json -o exported
```

```text
file: exported/metadata.yaml
file: exported/other.json
```

```bash
legal-md meta.md out.md --export-yaml --export-json -o x.json
```

```text
exit 2
output has: Give a directory
```

```bash
legal-md meta.md -o out.json
```

```text
exit 2
output has: add --export-yaml or --export-json
```

### 4.2 Chrome and PDF

Installing the package no longer prepares a browser, and nothing installs one while a PDF is made.
The dependency is `puppeteer-core`; `import 'puppeteer'` needs your own. Run
`legal-md install-browser`, install Chrome, or use WeasyPrint (`--pdf-connector weasyprint`).
Chrome runs with its sandbox. In a container as root, pass `--no-sandbox` or set
`LEGAL_MD_NO_SANDBOX=1`. See [PDF generation](output/pdf-generation.md).
The `puppeteer` connector no longer starts Chrome with `--single-process` and `--no-zygote`, with which 4.x made no PDF with Google Chrome 158 on Linux.
The headings of a DOCX have the styles Heading 1 to 6 of Word, instead of Heading 1 Legal to Heading 6 Legal, and a logo or local image that cannot be used is left out with a warning.
An ordered list of a DOCX has its own numbers and its `start` (4.x went on with those of the list before), and its links look as the stylesheet says and work for mail and inside the document too.
Nested ordered lists of a DOCX are `1.` at every level, as in HTML and PDF, instead of `a.` and `i.`, lists are indented by level, and after `z` come `aa` and `ab`.
A DOCX has what the HTML has where 4.x lost or joined it: the content of cells, items, quotes and sections, merged cells, captions and headers of signatures, checkboxes, lines of code, no-break spaces, and what is hidden stays out.
The default stylesheet keeps the alignment of a Markdown column in HTML, PDF and DOCX, and the review colors of a DOCX are on what the HTML marks, not on braces that are text.
The default stylesheet, now on HTML and PDF by default, prints a legal header of level 2 or below (`ll.`) as a clause, in the size of the text and indented by level, and lets the page break between clauses; level 1 is a bold heading, and the DOCX looks the same with the styles Heading 1 to 6.
A landscape DOCX has a page wider than it is high, and a `@page` size of a stylesheet no longer sets the paper of a PDF, which is that of `--format` and `--landscape`.

### 4.3 Configuration and `force_commands`

- `config set` rejects unknown keys and invalid values (exit 2) and writes the file in effect.
  Configuration is searched in the parent directories too, and `legalmd.config.js` and
  `legalmd.config.ts` found there are not run.
- The keys `pdf.format`, `logging.level`, `processing.highlight`, `processing.enableFieldTracking`,
  `processing.astFieldTracking` and `processing.logicBranchHighlighting` are now read as defaults. A
  value in an old file that was ignored starts to apply: a `false` that 4.x `init` wrote for the last two turns the marks of the branches off.
- `--archive-source` without a directory moves the source to `./processed`: 4.x renamed it beside the
  source as `<name>.ORIGINAL.md`.
- Without a `locale` in the document or `processing.locale`, amounts, dates and ordinals are in English: 4.x used the language of the machine or the browser. An unknown `locale` is English too, with a warning.
- `formatDollar`, `formatEuro` and `formatPound` follow the `locale` of the document, as `formatCurrency` does.
- `processing.validationMode` and `LEGAL_MD_VALIDATION_MODE` are gone: nothing read them. In an old file the key is ignored, as any unknown one.
- `pdf.margin.*` (0, or a number and `in`, `cm`, `mm`, `px` or `pt`) and `processing.locale` are checked: an invalid value is an error. An invalid configuration, in a file or in `config set`, exits with 2: 4.x exited with 1.
- `--pdf --stdout` is a usage error (exit 2), as `--docx --stdout` is: 4.x wrote the PDF and printed nothing.
- `legal-md playground` takes `--help` and `--port 3000`; an option it does not know is a usage error (exit 2) and no longer ignored.
- `force_commands` are honored by the CLI only, with paths inside the roots of section 4.1. The
  library ignores them unless the caller passes `honorForceCommands`. `--output-name` works now. Using
  an option that `force_commands` replaces prints a warning. What it asks of an output that is not written is listed as ignored.
- `--headers` with a file writes the populated source, without the `no-indent`, `no-reset` and `level-style` of 4.x, keeps the formats it already has, and an
  invalid frontmatter is an error instead of being replaced with defaults.
- `--to-markdown` with no name writes `<name>.processed.md` (with `--stdout` it only prints), and Markdown is never written to a file
  named `.pdf` or `.docx`.
- `init` asks before it replaces a configuration and exits with 2 with no terminal; `--yes` writes
  the defaults.
- New flags: `--no-force-commands` leaves the `force_commands` of the document out, and
  `--no-highlight` turns off the `processing.highlight` of the configuration for one run (a
  `--highlight` in `force_commands` still wins).

<!-- file: contract.md -->

```markdown
l. Services
```

```bash
legal-md contract.md out.md --archive-source
```

```text
file: processed/contract.ORIGINAL.md
file: out.md
```

```bash
legal-md contract.md out.md --archive-source .
```

```text
exit 2
output has: archive directory
```

### 4.4 The command and the library

- `legal-md`, and the new `legal-markdown-js` that `npx legal-markdown-js` runs, point to the router,
  so `legal-md ui` and `legal-md playground` work from every channel. The playground is served by
  Node, on `127.0.0.1`, with no Python.
- Errors are printed as `[error] CODE: message`, with the stack only under `--debug`.
- `legal-md ui [document]` is new. It shows a summary of the run (formats, highlighting, stylesheet,
  page, what the document asks for, unresolved fields, the files it writes and whether they exist)
  and the `legal-md` command that does the same, and generates exactly that. It sets no option of
  its own but the format when nothing asks for one: `ui.format` (`auto`, PDF when a PDF can be made
  and DOCX otherwise, or `pdf`, `docx`, `html`). It asks before using `force_commands` (Yes
  preselected) and before overwriting (No preselected). It no longer archives the source, exports
  metadata, renames a Markdown output named as the source, or offers debug options: use the command
  it shows and add the flag. Without a terminal (or with `TERM=dumb`) it exits with 2; Ctrl-C exits
  with 130; it prints the written files on stdout, one per line.
- `processLegalMarkdown` rejects with `LegalMarkdownError` subclasses (`YamlParsingError`,
  `FileNotFoundError`, `ImportProcessingError`, `TemplateError`, `OutputCollisionError`,
  `UnresolvedFieldsError`...), each with a `code`, instead of a plain `Error` with an `originalError`.
  It returns `result.warnings` with what is not fatal.
- In `fieldReport`, a field inside `#with` or `#each` is under its path in the data (`client.name`, `items.0.name`) instead of the name it has there, and a field that only decides a condition, a clause or a block is `logic` instead of `declared`.
- `result.metadata` has no `_cross_references`; `result.stats.crossReferencesFound` is how many keys the document defines.
- Metadata dates and the results of the date helpers are `CalendarDate`, not `Date`, and `@today`
  gives a `CalendarDate`, not a string.
- `parseYamlFrontMatter` takes the name of the source as its second parameter.
- The generators take `result.ast`: `generateHtml`, `generatePdf` and `generateDocx` of the generator
  objects. `generatePdfVersions` and `generateDocxVersions` process the document once. The browser
  bundle has `renderHtmlBody(ast, options)` instead of `markdownToHtmlBody(markdown)`. In the tree,
  `data.legalHeader` replaces `data.isLegalHeader`.
- The playground interface (react, radix-ui and the rest), `jszip` and `tsx` moved to
  `devDependencies`: a project that relied on them being installed with the package has to add them.

### 4.5 Distribution and contributing

- A release has the two macOS binaries, `install.sh` and `SHA256SUMS`. `install.sh` checks the
  binary against the checksum before it installs it.
- `npm test` runs the suite once; `npm run test:watch` watches. The `commit` script that pointed to
  a missing `cz` is gone: commit with git.
- The golden fixtures of the specification are written by hand and `UPDATE_GOLDEN` does not apply to
  them; see [the testing guide](development/testing-guide.md).
