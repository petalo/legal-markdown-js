# Using External Metadata Files

This document demonstrates how to use external metadata files with
LegalMarkdown.

## Template Document

l. **Parties**

This agreement is between {{client_name}} and {{provider_name}}.

ll. Effective Date

This agreement becomes effective on {{effective_date}}.

l. **Payment Terms**

Payment is due within {{payment_days}} days.

[Late fees of 1.5% per month will apply to overdue amounts.]{late_fees_apply}

[l. **Warranty**

The provider warrants that all services will be performed
professionally.]{include_warranty}

l. **Governing Law**

This agreement is governed by {{jurisdiction}} law.

---

## Usage Examples

The CLI has no option to read a metadata file: the keys go in the YAML front
matter of the document. `merge_data` of `examples/lib.sh` copies the keys of a
JSON file there:

```bash
. examples/lib.sh
merge_data examples/data/agreement-metadata.json examples/input/metadata-example.md merged.output.md
legal-md merged.output.md merged.processed.output.md
```

This fills `effective_date`, `payment_days`, `jurisdiction`, and decides the two
optional clauses from `late_fees_apply` and `include_warranty`. `client_name`
and `provider_name` are not keys of that file, so they stay unresolved and the
CLI warns about them.

## Creating Custom Metadata

Create a JSON file with your variables:

```json
{
  "client_name": "Your Client Name",
  "provider_name": "Your Company",
  "effective_date": "2024-12-01",
  "jurisdiction": "Delaware",
  "payment_days": 15,
  "late_fees_apply": false,
  "include_warranty": true,
  "level-one": "Section %n.",
  "level-two": "%l1.%l2"
}
```

Or use YAML format:

```yaml
client_name: 'Your Client Name'
provider_name: 'Your Company'
effective_date: '2024-12-01'
jurisdiction: 'Delaware'
payment_days: 15
late_fees_apply: false
include_warranty: true
level-one: 'Section %n.'
level-two: '%l1.%l2'
```
