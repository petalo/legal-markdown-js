# Basic Cross References

Basic cross-reference processing for internal section references using the
|reference| syntax.

## 📋 What this example demonstrates

- Cross-reference syntax |ref|
- Internal section references
- Section number resolution
- Reference processing

## 📁 Files

- **agreement.md** - Document with cross-references
- **internal-references.md** - A second document, with data in its front matter
- **agreement.output.md**, **internal-references.output.md** - Documents with
  resolved references
- **agreement.output.html**, **internal-references.output.html** - Their HTML
- **correct-example.md** - Keys on the headers, as a starting point (not
  processed by `run.sh`)

## 🚀 Usage

```bash
./run.sh
```

## 🔍 Key features shown

1. **Reference Syntax**: Using |reference| for internal section references
2. **Section References**: `|key|` is replaced by what the header with that key
   prints
3. **Number Resolution**: Replacement of references with section numbers and
   titles
4. **Hierarchical Navigation**: Cross-referencing across different header levels

## 💡 Learn more

- [Cross-References Guide](../../../docs/features/cross-references.md)
- [YAML Frontmatter](../../../docs/features/yaml-frontmatter.md)
