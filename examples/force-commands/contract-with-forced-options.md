---
title: Service Agreement Contract
client_name: Acme Corporation
client_code: ACME
provider_name: Professional Services LLC
effective_date: 2024-01-01
contract_value: 50000
currency: USD
jurisdiction: California

# Options this document asks for. In an option value, {{key}} is replaced by
# the value of that metadata key; helpers are not available there.
force_commands: >
  --css corporate-theme.css --pdf --highlight --title "{{title}} -
  {{client_name}}" --format A4 --output-name Contract_{{client_code}}_output
---

# {{title}}

**Document Auto-Generated with Force Commands**

This {{title}} is entered into on {{formatDate effective_date "MMMM Do, YYYY"}}
between:

**CLIENT**: {{titleCase client_name}} **PROVIDER**: {{provider_name}}

## Terms and Conditions

l. **Contract Value**

The total contract value is {{formatCurrency contract_value currency}}
({{numberToWords contract_value}} {{currency}}).

l. **Effective Date**

This agreement becomes effective on
{{formatDate effective_date "MMMM Do, YYYY"}}.

l. **Jurisdiction**

This agreement shall be governed by the laws of {{jurisdiction}}.

## Force Commands Demonstration

When this document is processed by the CLI without an output path, the
`force_commands` of its front matter:

- apply the corporate CSS theme (`corporate-theme.css`)
- generate a PDF, and a second PDF with highlighting
- name the files `Contract_ACME_output` after the metadata
- set the document title from the metadata
- force the A4 page size

Only the CLI honours `force_commands`, and a document cannot turn on the export
of its metadata. An option the document may not set is ignored, with a warning.
An output path given on the command line wins over `--output-name`.
