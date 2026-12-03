# Headers and Numbering

A legal header is a line that starts with `l.`. It is numbered automatically, and the number
follows the level: `l.` is level 1, `ll.` level 2, up to `lllllllll.` (nine `l`) for level 9.

Every example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`).

## Syntax

One header per line, the marker, a space and the title. The title is the rest of the line.

```markdown
l. Services

ll. Scope of work

lll. Deliverables

ll. Performance

l. Compensation

ll. Fees
```

```text
# 1. Services

##   1. Scope of work

###     1. Deliverables

##   2. Performance

# 2. Compensation

##   1. Fees
```

- The number restarts when a header of a higher level appears: `Fees` is the first header of its
  level under `Compensation`.
- Every `l.` is numbered, whatever its title says: `l. J. Smith` and `l. Section 2 overview` get
  a number as any other.
- Only the header line is the header. The next line is a paragraph, even when it follows with no
  blank line. `l. ll. B` on one line is a single header whose title is `ll. B`.
- Emphasis, links and code in the title are kept.
- A `#` heading is not a legal header: it is not numbered.
- The marker has a space after the period (`l.Title` is text), can be preceded by up to three
  spaces, and in a code block, with four spaces, is code.
- A level that the document skips takes no number of its own: a `lll.` straight after a `l.` is
  numbered 1 under it.

```markdown
l. The **Provider** and [the site](https://example.com)

ll. *Scope* of `code`
```

```text
# 1. The **Provider** and [the site](https://example.com)

##   1. *Scope* of `code`
```

### Levels 1 to 6 and levels 7 to 9

Levels 1 to 6 are Markdown headings (`#` to `######`) and print as `<h1>` to `<h6>` in HTML.
Levels 7 to 9 are numbered paragraphs: in Markdown the number and the title in a line of their
own, in HTML a `<p class="legal-header-level-7">` (and `-8`, `-9`). The HTML of every level has the
class `legal-header-level-N`; see [CSS classes](../output/css-classes.md).

```markdown
l. Article

lllllll. Level seven

llllllll. Level eight

lllllllll. Level nine
```

```text
# 1. Article

1\. Level seven

1\. Level eight

1\. Level nine
```

## Formats

Every level prints its number as `%n.` unless the frontmatter gives another format with the keys
`level-1` to `level-9` (also written `level-one`... or `level_one`...).

```markdown
---
level-1: "Article %n."
level-2: "Section %l1.%l2"
level-3: "(%n)"
---

l. Definitions

ll. Terms

lll. Affiliate

l. Services

ll. Scope
```

```text
# Article 1. Definitions

##   Section 1.1 Terms

###     (1) Affiliate

# Article 2. Services

##   Section 2.1 Scope
```

A format is text with tokens. A token is `%` and letters; text without `%` is printed as it is.

| Token                  | Prints                                                                                         | For the third header of its level |
| ---------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------- |
| `%n`                   | the number                                                                                     | `3`                               |
| `%o`                   | the number (the same as `%n`)                                                                  | `3`                               |
| `%a`, `%c`             | a lowercase letter                                                                             | `c`                               |
| `%A`                   | an uppercase letter                                                                            | `C`                               |
| `%r`                   | a lowercase Roman numeral                                                                      | `iii`                             |
| `%R`                   | an uppercase Roman numeral                                                                     | `III`                             |
| `%02n`                 | the number with leading zeros (`%03n`...)                                                      | `03`                              |
| `%l1` ... `%l9`        | the number of that level (`%02l1` pads it)                                                     | `%l1` is the number of level 1    |
| `%s`, `%t`, `%f`, `%i` | the number of the level 1, 2, 3, 4 above this one; left as written when there is no such level |                                   |

Tokens written together mean consecutive levels, and the last one is the level of the header: in a
level 5 header `%n%a%r` is the number of level 3, the letter of level 4 and the Roman numeral of
level 5.

```markdown
---
level-1: "%R."
level-2: "%l1.%l2"
level-3: "(%l3)"
level-4: "(%l3%a)"
level-5: "(%l3%a%r)"
---

l. First

ll. A

lll. B

llll. C

lllll. D

l. Second

ll. E
```

```text
# I. First

##   1.1 A

###     (1) B

####       (1a) C

#####         (1ai) D

# II. Second

##   2.1 E
```

Letters, numbers and Roman numerals in the other forms:

```markdown
---
level-1: "%o."
level-2: "%a)"
level-3: "%A."
level-4: "%r."
level-5: "%c"
---

l. A

ll. B

lll. C

llll. D

lllll. E

l. F

ll. G

ll. H
```

```text
# 1. A

##   a) B

###     A. C

####       i. D

#####         a E

# 2. F

##   a) G

##   b) H
```

More ready-made formats (academic, contracts, per language) are in
[Custom header formats](../advanced/custom-headers.md).

## Options

- `--no-reset` numbers every level continuously: the number does not restart under a new parent.
- `--no-indent` writes the Markdown headings without the two spaces per level. HTML is not indented.
- `--no-headers` leaves the headers (`l.` lines) as written.

The same words as keys in the frontmatter (`no-reset: true`) do nothing.

<!-- options: {"noReset": true} -->

```markdown
l. Parent

ll. Child

l. Next

ll. Child
```

```text
# 1. Parent

##   1. Child

# 2. Next

##   2. Child
```

## Cross-references and tracing

A header can carry a key, `l. |payment| Payment terms`, and the rest of the document can cite it
by that key. See [Cross-references](cross-references.md).

## `--headers`: a starting set of formats

`legal-md --headers contract.md` prints the source (or writes it to the output file you name) with
the frontmatter filled with the nine formats at their default value, keeping the ones the document
already has. The source file is not changed. It works with a file and with `--stdin`. It also
writes `no-indent`, `no-reset` and `level-style` with an empty value: they have no effect, as the
words `no-reset` and `no-indent` in the frontmatter never do.

## See also

- [Custom header formats](../advanced/custom-headers.md)
- [Cross-references](cross-references.md)
- [CSS classes](../output/css-classes.md)
