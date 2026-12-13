# Signature Lines

A run of 10 or more underscores is a line to sign on. It is marked with the CSS class
`signature-line`, so the stylesheet can draw it the same in every document.

Every example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`).

## Syntax

```markdown
**Client Representative**

Signature: __________________________

Date: ____________________
```

```text
**Client Representative**

Signature: <span class="signature-line">__________________________</span>

Date: <span class="signature-line">____________________</span>
```

The Markdown output wraps each run in `<span class="signature-line">`. HTML, PDF and DOCX use the same
element, and the default stylesheet gives it a line to write on ([CSS classes](../output/css-classes.md)).

- Fewer than 10 underscores in a line of text are text, not a signature line.
- A line with nothing but 10 or more underscores is a signature line, not a horizontal rule. With
  fewer, Markdown reads it as a horizontal rule.
- Underscores in code spans and fences are left as they are.
- A line in a table cell works like any other text.

## A block for two parties

```markdown
---
provider: Acme
client: Beta
---

| Provider | Client |
| --- | --- |
| ____________________ | ____________________ |
| Name: {{provider}} | Name: {{client}} |
```

```text
| Provider                                                 | Client                                                   |
| -------------------------------------------------------- | -------------------------------------------------------- |
| <span class="signature-line">____________________</span> | <span class="signature-line">____________________</span> |
| Name: Acme                                               | Name: Beta                                               |
```

## See also

- [CSS classes](../output/css-classes.md)
