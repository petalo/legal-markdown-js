# Number Helpers

Helpers for formatting currency, percentages, and numbers in legal documents.

Every example on this page is run by the test suite
(`tests/integration/docs-number-helpers.integration.test.ts`): each line in an
`Examples` block must print the matching line of the `Output` block below it.

## Decimals

Helpers that take a `decimals` argument round to that many places. Without the
argument they use their documented default (2 for currency and percent;
`round` defaults to 0). Nothing rounds beyond what you ask for
or what the default says.

All helpers share one rounding rule: a half rounds away from zero on the
value as written, so `26250.105` gives `26250.11`, `-26250.105` gives
`-26250.11` and `1.005` at 2 decimals gives `1.01`. `formatInteger` does not
round: it drops the decimal part.

## Numbers written as text

A number can arrive as text (`"1,234.56"`). The helpers do not guess:

- `"1,234.56"`, `"1.234,56"`, `"1,234,567"` and `"1234.5"` have one reading and
  are accepted.
- `"1.500"` and `"1,500"` could be 1500 or 1.5. Without a declared format they
  are a template error (exit code 6), and the message names the value.
- Declare the format with `inputFormat="en"` (`1,234.56`) or `inputFormat="eu"`
  (`1.234,56`). `inputFormat` works on every helper on this page that reads a
  number.

---

## `formatCurrency`

Formats a number as currency.

```handlebars
{{formatCurrency amount currency decimals locale inputFormat="eu"}}
```

- **`amount`** - number or text
- **`currency`** - `"USD"`, `"EUR"` or `"GBP"` (default `"EUR"`)
- **`decimals`** - optional, default 2
- **`locale`** - optional, after `decimals`: the language to write the amount in
  (`"es"`, `"de"`...)

The amount is written as in the `locale` argument, or else the `locale` of the
document, or in English.

### Examples

```handlebars
{{formatCurrency 1234.56 "USD"}}
{{formatCurrency 1234.56 "EUR"}}
{{formatCurrency 1234.56 "GBP"}}
{{formatCurrency 1234.567 "USD" 0}}
{{formatCurrency 1234.5 "USD" 3}}
{{formatCurrency "1,234.56" "USD"}}
{{formatCurrency "1.234,56" "USD"}}
{{formatCurrency "1.500,00" "USD" 0 inputFormat="eu"}}
```

### Output

```text
$1,234.56
1,234.56 €
£1,234.56
$1,235
$1,234.500
$1,234.56
$1,234.56
$1,500
```

`formatCurrency "1.500" "USD"` is an error: declare `inputFormat`.

---

## `formatDollar`, `formatEuro`, `formatPound`

Shorthands for `formatCurrency` with `USD`, `EUR` and `GBP`, in the same locale
and with the same rounding. They take the amount, optional `decimals` and
`inputFormat`.

### Examples

```handlebars
{{formatDollar 1234.56}}
{{formatDollar 1234.567 0}}
{{formatEuro 1234.56}}
{{formatEuro 1234.567 1}}
{{formatPound 1234.56}}
{{formatPound 1234.567 3}}
```

### Output

```text
$1,234.56
$1,235
1,234.56 €
1,234.6 €
£1,234.56
£1,234.567
```

---

## `formatInteger`

Formats a number as an integer with thousands separators. The decimal part is
dropped (truncated, not rounded).

```handlebars
{{formatInteger number separator inputFormat="eu"}}
```

### Examples

```handlebars
{{formatInteger 1234567}}
{{formatInteger 1234.99}}
{{formatInteger 1234567 "."}}
{{formatInteger 1234567 " "}}
{{formatInteger "1.500" inputFormat="eu"}}
```

### Output

```text
1,234,567
1,234
1.234.567
1 234 567
1,500
```

---

## `formatPercent`

Formats a decimal as a percentage (0.15 is 15%).

```handlebars
{{formatPercent value decimals}}
```

### Examples

```handlebars
{{formatPercent 0.15}}
{{formatPercent 0.085 1}}
{{formatPercent 0.2149 0}}
{{formatPercent 1.5}}
```

### Output

```text
15.00%
8.5%
21%
150.00%
```

---

## `numberToWords`

Converts a number to English words. Decimals read as cents. Supports numbers up
to 999,999,999,999; larger values print as digits.

### Examples

```handlebars
{{numberToWords 0}}
{{numberToWords 42}}
{{numberToWords 1500}}
{{numberToWords 125000.5}}
{{numberToWords -100}}
```

### Output

```text
zero
forty two
one thousand five hundred
one hundred twenty five thousand and fifty cents
negative one hundred
```

The result is lowercase; wrap it in `titleCase` or `capitalize` if needed.

---

## `round`

Rounds a number to `decimals` places (default 0).

### Examples

```handlebars
{{round 3.14159 2}}
{{round 1234.56}}
{{round 12.5}}
{{round (divide 85 2) 1}}
{{round 26250.105 2}}
{{round -26250.105 2}}
{{round 1.005 2}}
```

### Output

```text
3.14
1235
13
42.5
26250.11
-26250.11
1.01
```

---

## `ordinal`

Converts a number to its ordinal form. English by default; Spanish, French,
German, Portuguese and Italian through the document `locale`, or through a
`locale` argument: `{{ordinal 1 "fr"}}` prints `1er`.

### Examples

```handlebars
{{ordinal 1}}
{{ordinal 2}}
{{ordinal 3}}
{{ordinal 11}}
{{ordinal 15}}
{{ordinal 22}}
{{ordinal 1 "fr"}}
```

### Output

```text
1st
2nd
3rd
11th
15th
22nd
1er
```
