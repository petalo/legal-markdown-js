# Mixed Header Styles

Demonstrates mixing legal headers (`l.`, `ll.`) and Markdown headings (`#`,
`##`) in the same document.

## 📋 What this example demonstrates

- Mixed header syntax support
- Legal headers are numbered, Markdown headings are not
- Style consistency (the same CSS for both in HTML)
- Header formats (`level-one`...`level-five`)

## 📁 Files

- **document.md** - Document with mixed header styles
- **document.output.md** - Legal headers numbered, Markdown headings as written
- **document.output.html** - Both kinds as headings of the same levels

## 🚀 Usage

```bash
./run.sh
```

## 🔍 Key features shown

1. **Mixed Syntax**: Legal headers and Markdown headings in one document
2. **Numbering**: Only the legal headers (`l.`) take a number
3. **Flexibility**: Accommodating different input styles
4. **Levels**: `l.` is `#`, `ll.` is `##` in the output

## 💡 Learn more

- [Header Syntax Guide](../../../docs/features/headers-numbering.md)
- [Custom Headers](../../../docs/advanced/custom-headers.md)
