# Helper Functions

Using helper functions for data formatting including dates, currency, and string
manipulation.

## 📋 What this example demonstrates

- Helper calls in templates: `{{helper arg1 arg2}}`
- Date formatting functions
- Currency formatting
- String manipulation helpers
- Subexpressions (nested helper calls)

## 📁 Files

- **formatted-contract-handlebars.md** - Contract that calls helpers with
  subexpressions
- **formatted-contract.md** - Contract using variables and conditionals
- **formatted-contract.output.md**, **.output.html** - Processed contract
- **formatted-contract-handlebars.output.md**, **.output.html** - Processed
  contract with helpers

## 🚀 Usage

```bash
./run.sh
```

Or process individual files:

```bash
legal-md formatted-contract-handlebars.md formatted-contract-handlebars.output.html --html
legal-md formatted-contract.md formatted-contract.output.md
```

## 🔍 Key features shown

1. **Helper Functions**: Built-in formatting functions
2. **Date Formatting**: Various date display formats (`formatDate`, `addYears`,
   `addMonths`, `addDays`)
3. **Currency Formatting**: Money and number formatting (`formatCurrency`,
   `formatPercent`, `numberToWords`)
4. **String Helpers**: Text manipulation and formatting (`titleCase`, `upper`,
   `lower`, `initials`, etc.)
5. **Subexpressions**: Nested helper calls like
   `{{formatDate (addYears @today 2) "YYYY-MM-DD"}}`

## 📝 Syntax Example

```markdown
**Date:** {{formatDate @today "MMMM Do, YYYY"}} **Amount:**
{{formatCurrency amount "USD"}} **Client:** {{titleCase client_name}} **Due
Date:** {{formatDate (addDays @today 30) "YYYY-MM-DD"}}
```

The call syntax `{{helper(arg1, arg2)}}` is not supported.

## 💡 Learn more

- [Helpers Reference](../../../docs/features/helpers-reference.md) - Complete
  reference with 30+ helpers
