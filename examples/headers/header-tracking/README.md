# Header Field Tracking

Shows field tracking capabilities in header processing with highlighting
support.

## 📋 What this example demonstrates

- Field tracking in headers
- The review variant of the HTML (`--highlight`)
- The Markdown, which is the same with or without `--highlight`

## 📁 Files

- **tracked-document.md** - Document with trackable fields in headers
- **tracked-document.output.md** - Processed Markdown (no tracking markup)
- **tracked-document.output.html** - HTML as it is sent
- **tracked-document.output.HIGHLIGHT.html** - HTML with the review markup of
  each field

## 🚀 Usage

```bash
./run.sh
```

## 🔍 Key features shown

1. **Field Tracking**: Monitoring field usage in headers
2. **Visual Highlighting**: CSS classes for field identification, in the
   `HIGHLIGHT` variant only
3. **Review Support**: A variant of the document for whoever reviews it

## 💡 Learn more

- [Field Tracking Guide](../../../docs/processing/field-tracking.md)
- [Field Highlighting](../../../docs/output/field-highlighting.md)
