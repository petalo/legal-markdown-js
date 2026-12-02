# Date Helpers

Helpers that print and move calendar dates. Every example on this page is run by the docs test
(`tests/unit/docs/docs-outputs.test.ts`): each example prints the output shown below it. The test
sets the clock to 2025-10-26, so `@today` is that day here.

## Dates have no time zone

A date in the frontmatter (`start: 2025-01-15`) is a day of the calendar. It prints the same day
wherever the document is processed. Without a format it prints as ISO (`2025-01-15`).

```markdown
---
start: 2025-01-15
---

Starts on {{start}}.
```

```text
Starts on 2025-01-15.
```

`@today` is the local date of whoever runs the tool. As the whole value of a field, quoted or not,
it is that date too (`signed: @today`). The `timezone` key does not exist.

## `formatDate`

```handlebars
{{formatDate date format locale}}
```

- **`date`**: a date from the frontmatter, `@today`, or the result of `addYears`, `addMonths` or
  `addDays`. A text such as `"2025-01-15"` also works.
- **`format`**: a named format or a pattern (below). Without one, the date prints in its own
  format.
- **`locale`**: optional, for the month names (`"es"`, `"de"`...). Without one, the `locale` of the
  document, or English.

An empty `date` prints nothing. A missing one leaves the expression as written and counts as
unresolved.

### Named formats

The name can be in any case.

| Format                 | Prints for 2025-10-26 |
| ---------------------- | --------------------- |
| `"ISO"`                | 2025-10-26            |
| `"US"`                 | 10/26/2025            |
| `"EU"`                 | 26/10/2025            |
| `"legal"` and `"long"` | October 26, 2025      |
| `"medium"`             | Oct 26, 2025          |
| `"short"`              | Oct 26, 25            |

```markdown
---
d: 2025-10-26
---

{{formatDate d "ISO"}}
{{formatDate d "US"}}
{{formatDate d "EU"}}
{{formatDate d "legal"}}
{{formatDate d "long"}}
{{formatDate d "medium"}}
{{formatDate d "short"}}
```

```text
2025-10-26
10/26/2025
26/10/2025
October 26, 2025
October 26, 2025
Oct 26, 2025
Oct 26, 25
```

A name that is not one of these, and a pattern with no date token, is an error: the name of the
format never prints in place of a date.

```markdown
---
d: 2025-10-26
---

{{formatDate d "nonsense"}}
```

```text
Error: Unknown date format "nonsense"
```

### Patterns

| Token  | Prints                   |
| ------ | ------------------------ |
| `YYYY` | 2025                     |
| `YY`   | 25                       |
| `MMMM` | October (follows locale) |
| `MMM`  | Oct (follows locale)     |
| `MM`   | 10                       |
| `M`    | 10                       |
| `DD`   | 05                       |
| `D`    | 5                        |
| `Do`   | 5th                      |
| `dddd` | Sunday (always English)  |
| `ddd`  | Sun (always English)     |

```markdown
---
d: 2025-10-05
---

{{formatDate d "MMMM D, YYYY"}}
{{formatDate d "dddd, MMMM Do, YYYY"}}
{{formatDate d "DD.MM.YY"}}
```

```text
October 5, 2025
Sunday, October 5th, 2025
05.10.25
```

### Month names in other languages

The third argument, or the `locale` of the document, sets the language of `MMMM` and `MMM`. The
weekday names stay in English.

```markdown
---
d: 2025-03-14
locale: de
---

{{formatDate d "D MMMM YYYY"}}
{{formatDate d "D MMMM YYYY" "es"}}
```

```text
14 März 2025
14 marzo 2025
```

## `date-format`: how every date of the document prints

`date-format` in the frontmatter is the format of every date that has no format of its own: a date
printed as `{{start}}`, and the result of `addYears`, `addMonths` and `addDays`. It takes the same
names and patterns as `formatDate`, and `locale` sets the language.

```markdown
---
start: 2025-01-15
date-format: legal
---

Starts on {{start}} and ends on {{addYears start 2}}.
```

```text
Starts on January 15, 2025 and ends on January 15, 2027.
```

A `date-format` that is not a format is an error.

## `addYears`, `addMonths`, `addDays`

```handlebars
{{addYears date amount}}
{{addMonths date amount}}
{{addDays date amount}}
```

The amount is a whole number, negative to go back. A number written as text (`"5"`) adds as a
number: 5 years, never the text "20255". The result is a date: print it with `formatDate`, or let
it print in the `date-format` of the document, or in ISO.

```markdown
---
start: 2025-01-15
term: "5"
---

{{addYears start term}}
{{formatDate (addYears start 2) "legal"}}
{{formatDate (addMonths start -3) "ISO"}}
{{formatDate (addDays start 30) "MMMM D, YYYY"}}
```

```text
2030-01-15
January 15, 2027
2024-10-15
February 14, 2025
```

`addMonths` keeps the day of the month and moves to the last day when the month is shorter:
January 31 plus one month is February 28 (29 in a leap year). `addYears` from February 29 lands on
March 1 of a year that is not a leap year.

```markdown
---
d: 2025-01-31
leap: 2024-02-29
---

{{addMonths d 1}}
{{addMonths d 13}}
{{addYears leap 1}}
```

```text
2025-02-28
2026-02-28
2025-03-01
```

An empty date or amount prints nothing. A missing one leaves the expression as written and counts
as unresolved.

## `formatBasicDate`

`{{formatBasicDate date}}` prints a date in ISO. It takes no format: use `formatDate`.

## `@today`

`@today` is the local date of the machine that runs the tool. It prints in the `date-format` of
the document, or in ISO. In `{{ }}` it takes a format in brackets and arithmetic.

| Syntax               | Prints (today is 2025-10-26) |
| -------------------- | ---------------------------- |
| `{{@today}}`         | 2025-10-26                   |
| `{{@today[legal]}}`  | October 26, 2025             |
| `{{@today[US]}}`     | 10/26/2025                   |
| `{{@today+30d}}`     | 2025-11-25                   |
| `{{@today-90d}}`     | 2025-07-28                   |
| `{{@today+1y}}`      | 2026-10-26                   |
| `{{@today+2m}}`      | 2025-12-26                   |
| `{{@today+1y+6m}}`   | 2027-04-26                   |
| `{{@today+30d[US]}}` | 11/25/2025                   |

```markdown
{{@today}}
{{@today[legal]}}
{{@today[US]}}
{{@today+30d}}
{{@today-90d}}
{{@today+1y}}
{{@today+2m}}
{{@today+1y+6m}}
{{@today+30d[US]}}
```

```text
2025-10-26
October 26, 2025
10/26/2025
2025-11-25
2025-07-28
2026-10-26
2025-12-26
2027-04-26
11/25/2025
```

The units are `d` (days, the default when there is none), `m` (months) and `y` (years). Several
steps chain with their signs (`+1y+6m`). A format in brackets goes last.

```markdown
Effective {{@today[legal]}}, renewal on {{@today+1y[legal]}}, notice by {{@today+30d[US]}}.
Chained: {{@today+1y+6m}}.
```

```text
Effective October 26, 2025, renewal on October 26, 2026, notice by 11/25/2025.
Chained: 2027-04-26.
```

For anything else, use a helper: `{{formatDate (addDays @today 45) "legal"}}` prints
`December 10, 2025`.

```markdown
{{formatDate (addDays @today 45) "legal"}}
```

```text
December 10, 2025
```

In the frontmatter `@today` is a value. It must be the whole value of the field:

```markdown
---
signed: @today
---

{{signed}} {{formatDate signed "legal"}}
```

```text
2025-10-26 October 26, 2025
```

## See also

- [Special values](special-values.md): the loop variables
- [Number helpers](number-helpers.md)
- [YAML frontmatter](../features/yaml-frontmatter.md): `date-format` and `locale`
