# Metadata Export

Exporting processed metadata to external files in YAML and JSON formats.

## 📋 What this example demonstrates

- Metadata export functionality
- YAML and JSON output formats
- Processed metadata extraction
- External data integration

## 📁 Files

- **document-with-meta.md** - Document with its metadata in the front matter
- **document-with-meta.output.md** - Processed document
- **document-with-meta.output.html** - HTML output
- **metadata-output/metadata.yaml** - Exported metadata in YAML
  (`--export-yaml`)
- **metadata-output/metadata.json** - Exported metadata in JSON
  (`--export-json`)

`-o metadata-output` names the directory the files go to. The two flags can go
in one command (`--export-yaml --export-json`); this example runs them one at a
time.

## 🚀 Usage

```bash
./run.sh
```

## 🔍 Key features shown

1. **Metadata Export**: Extracting processed metadata
2. **Multiple Formats**: YAML and JSON export options
3. **Data Integration**: Using exported data in other systems

## 💡 Learn more

- [YAML Frontmatter](../../../docs/features/yaml-frontmatter.md)
- [Output Overview](../../../docs/output/README.md)
