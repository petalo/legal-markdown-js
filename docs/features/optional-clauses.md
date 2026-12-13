# Optional Clauses

An optional clause is a piece of text that is printed only when a condition holds. It can be a
phrase in a sentence, a sentence, or several paragraphs with headers.

```text
[text]{condition}
```

Every example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`).

## `[text]{condition}`

The text goes in square brackets and the condition in braces, with nothing between them. When the
condition is true the text is printed, without the brackets and the braces. When it is not, the
text is dropped.

```markdown
---
vip: true
discount: false
---

The fee is 100[, plus tax]{vip} and [a discount]{discount}.

[This sentence is only for VIP customers.]{vip} This one is for everybody.
```

```text
The fee is 100, plus tax and .

This sentence is only for VIP customers. This one is for everybody.
```

### The condition

It is the same expression as in [`{{#if}}`](conditionals.md): a field, a path with dots, a
comparison, `&&`, `||`, `!`, parentheses, or a helper in parentheses.

```markdown
---
n: 5
tier: gold
client:
  country: US
---

[Gold.]{tier == "gold"} [In the US.]{client.country == "US" && n > 3} [Not in the US.]{!(client.country == "US")}
[Helper.]{(and (gt n 3) (eq tier "gold"))}
```

```text
Gold. In the US.
Helper.
```

A field that is missing is false. The words `and` and `or` are **not** operators here: write `&&`
and `||`, or a helper in parentheses. A condition that cannot be evaluated is an error (exit code 6)
that names the line; the text is never silently dropped.

```markdown
---
vip: true
n: 5
---

[x]{vip and n}
```

```text
Error: cannot evaluate the condition "vip and n"
```

### Headers and paragraphs

A clause can span lines. Put a whole section in it, headers included; if the clause is dropped, the
section takes no number.

```markdown
---
vip: true
standard: false
---

l. Services

[l. VIP support

Support is available all day.]{vip}

[l. Standard support

Support is available in office hours.]{standard}

l. Fees
```

```text
# 1. Services

# 2. VIP support

Support is available all day.

# 3. Fees
```

Brackets inside a clause are allowed, and so are other clauses. Every `[` needs its `]`: write a lone
one as `\[` or `\]`.

### A bracket without a pair

A `]` closes the last `[`. In `A [interval [0, 10) and more]{x} B` the condition would apply only from
`[0`, and the start of the clause would be printed in any case. So a `[` that has no pair and is in
front of a clause of the same paragraph is an error (exit code 6) that names the file and the line of
both brackets. Put a backslash before the one that is plain text:

```markdown
---
x: false
---

A [interval [0, 10) and more]{x} B
```

```text
Error: has no pair in front of the optional clause
```

```markdown
---
x: false
y: true
---

A [interval \[0, 10) and more]{x} B [interval \[0, 10) and more]{y}
```

```text
A  B interval \[0, 10) and more
```

Between paragraphs (or items, cells, headers) the text alone does not say whether the bracket is a
clause that has been cut or a lone bracket, so it depends on how it is written:

- It is the same error when the `[` starts its paragraph and a later clause starts inside a paragraph
  and ends it: that is the form of a clause of several paragraphs.
- Otherwise it is a warning with the same text, on stderr and in `result.warnings`. The document is
  processed as written, and `--strict` does not count it. Read it: a clause of several paragraphs that
  starts in the middle of a line may be printed in part.

A `[` that only a `]` of another paragraph closes, with no condition after it, counts as having no
pair in its own: it is the error when a clause follows in its paragraph, and the warning when the `[`
starts the paragraph or the clause is in a later one. Brackets in code, HTML tags, HTML comments and
the address of a link do not count, and neither does a `[` with no clause after it.

### A `]` without a pair

It is the same on the other side. In `A [one ] two]{x} B` the first `]` closes the clause, and the
condition would apply to nothing. So a `]{condition}` that has no `[` left, with another bracket or
clause closed before it in the same paragraph, is an error (exit code 6) that names the file and the
line of both brackets. Put a backslash before the one that is plain text:

```markdown
---
x: false
---

A [one ] two]{x} B
```

```text
Error: has no pair: another "]" closes the bracket
```

```markdown
---
x: false
y: true
---

A [one \] two]{x} B [one \] two]{y}
```

```text
A  B one ] two
```

That includes a clause that is complete, as in `[a]{x} b]{y}`: the second text has lost its `[`.

Between paragraphs (or items, cells, headers) it is the same error when a closed bracket starts its
paragraph and the `]{condition}` ends a later one, and a warning otherwise. A `]` with no condition
after it, a `]{condition}` with no `[` before it, and the brackets of links, references, notes, tasks,
code and HTML tags do not count.

## `[{{field}}text]`: the form of the original specification

`[{{field}}text]` is also an optional clause: `field` is the condition and the text is printed when
the field is true. **It does not print the field.** The value of the field is dropped, and only the
text remains. When the value is not a yes or a no (a text, a number, a date, a list or an object) a
warning on stderr, and in `result.warnings`, names the file and the line and says how to print it.
There is none with `true`, `false`, `null` or a missing field, and `--strict` does not count it.

```markdown
---
partner: Acme
no: false
---

[{{partner}}, as representative] and [{{no}}this is dropped] and {{partner}}.
```

```text
, as representative and  and Acme.
```

So `[{{parte}}, representante]` does not print `Acme, representante`: it prints `, representante`
when `parte` is filled, and nothing when it is not. To print a value in brackets, escape the
opening bracket, `\[{{parte}}, representante]`, or put the value outside the brackets:
`{{parte}}[, representante]{parte}`.

```markdown
---
parte: Acme
---

\[{{parte}}, representante]

{{parte}}[, representante]{parte}
```

```text
\[Acme, representante]

Acme, representante
```

(In the Markdown output a literal bracket is written `\[`; HTML prints `[`.)

The form takes a simple field name; use `[text]{condition}` for a path or a comparison. A
`[{{field}}text]` followed by `(` or `[` is a link or a reference, and prints as one.

## What is not a clause

- `[text](url)` is a link and `[text][ref]` a reference link.
- `[text]` with no braces after it is plain text.
- `[text]{}` with empty braces is plain text.
- Nothing inside a code span or a fenced block is a clause.

## Without clauses

`--no-clauses` leaves `[text]{condition}` as written.

## See also

- [Conditionals](conditionals.md): the conditions, and `{{#if}}` for blocks
- [Built-in helpers](../helpers/handlebars-builtins.md): `eq`, `gt`, `and`, `or`...
