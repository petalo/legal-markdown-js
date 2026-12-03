# Office Lease Agreement

Complete office lease agreement demonstrating complex data processing and
professional document generation.

## 📋 What this example demonstrates

- Complex document structure and organization
- Rich metadata integration
- Professional formatting and styling
- Real-world legal document example

## 📁 Files

- **lease-agreement.md** - Complete office lease template, without data
- **lease-data.json** - Comprehensive lease data
- **lease-with-data.md** - Lease with its data in the front matter
- **lease-agreement.output.md**, **.output.html**, **.output.pdf** - The
  template as it is: its fields stay unresolved and the CLI warns about them
- **lease-with-data.output.md**, **.output.html** - The template filled with
  `lease-data.json` (merged into the front matter by `merge_data` of `lib.sh`)
- **lease-with-data.output.pdf** - The PDF as it is sent
- **lease-with-data.output.HIGHLIGHT.pdf** - Review version with highlighting
- **lease-with-data-frontmatter.output.md** - `lease-with-data.md` processed

## 🚀 Usage

```bash
./run.sh
```

## 🔍 Key features shown

1. **Complex Documents**: Real-world legal document structure
2. **Data Integration**: External JSON data processing
3. **Professional Output**: Publication-ready documents
4. **Multiple Versions**: Clean and review versions

## 💡 Learn more

- [Advanced Guide](../../../docs/advanced/README.md)
- [Template Variables](../../../docs/features/mixins-variables.md)
