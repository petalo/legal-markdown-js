# Template Loops

Array iteration and loops in templates using the `{{#each list}}...{{/each}}`
syntax.

## 📋 What this example demonstrates

- Template loops `{{#each items}}...{{/each}}`
- A list of objects as a table, a list of parties and a sentence
- Conditional blocks within loops (`{{#if rush}}`, `{{#if @last}}`)
- An object as a loop (`@key`) and `../` to reach the document

## 📁 Files

- **items-list.md** - Document with template loops
- **items-list.output.md** - Document with expanded loops
- **items-list.output.html** - HTML with rendered arrays

## 🚀 Usage

```bash
./run.sh
```

## 🔍 Key features shown

1. **Loop Syntax**: `{{#each variable}}...{{/each}}` format
2. **Array Iteration**: Processing lists and arrays
3. **Conditional Loops**: Logic within loop blocks
4. **Dynamic Content**: Generating content from data

## 💡 Learn more

- [Template Loops Guide](../../../docs/features/template-loops.md)
- [Variables & Mixins](../../../docs/features/mixins-variables.md)
