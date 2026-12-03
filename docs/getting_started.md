# Getting Started

This guide will help you get up and running with Legal Markdown JS, from
installation to creating your first legal document.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Quick Setup](#quick-setup)
- [Your First Document](#your-first-document)
- [Basic Usage](#basic-usage)
- [Common Use Cases](#common-use-cases)
- [Configuration](#configuration)
- [File Formats](#file-formats)
- [Troubleshooting](#troubleshooting)
- [Next Steps](#next-steps)

## Prerequisites

- Node.js >= 24
- npm >= 7.0.0

Check your versions:

```bash
node --version
npm --version
```

## Installation

### Global Installation (Recommended for CLI usage)

```bash
npm install -g legal-markdown-js
```

After global installation, you can use the CLI anywhere:

```bash
legal-md --version
```

### Local Installation (For project integration)

```bash
# In your project directory
npm install legal-markdown-js

# Or as a dev dependency
npm install --save-dev legal-markdown-js
```

### Verify Installation

```bash
# Global installation
legal-md --help

# Local installation
npx legal-md --help
```

## Quick Setup

### Create Your First Document

Create a file called `agreement.md`:

```markdown
---
title: Service Agreement
client:
  name: Acme Corporation
  address: 123 Business Street, City, State 12345
provider:
  name: Professional Services LLC
  address: 456 Service Avenue, City, State 67890
effective_date: 2024-01-01
payment_terms: 30
---

# {{title}}

This Service Agreement ("Agreement") is entered into on {{effective_date}}
between:

**CLIENT**: {{client.name}} Address: {{client.address}}

**PROVIDER**: {{provider.name}} Address: {{provider.address}}

l. Services

ll. Scope of Work

The Provider agrees to perform professional services as detailed in Schedule A.

ll. Payment Terms

Payment is due within {{payment_terms}} days of invoice date.

l. Term and Termination

This Agreement shall commence on {{effective_date}} and continue until terminated.
```

A legal header is the title and nothing else: the clause text goes in the paragraph after it.
`legal-md agreement.md` prints the numbered document:

```text
# Service Agreement

This Service Agreement ("Agreement") is entered into on 2024-01-01
between:

**CLIENT**: Acme Corporation Address: 123 Business Street, City, State 12345

**PROVIDER**: Professional Services LLC Address: 456 Service Avenue, City, State 67890

# 1. Services

##   1. Scope of Work

The Provider agrees to perform professional services as detailed in Schedule A.

##   2. Payment Terms

Payment is due within 30 days of invoice date.

# 2. Term and Termination

This Agreement shall commence on 2024-01-01 and continue until terminated.
```

### Process Your Document

```bash
# Basic processing
legal-md agreement.md processed-agreement.md

# Generate PDF
legal-md agreement.md --pdf

# Generate HTML with highlighting
legal-md agreement.md --html --highlight
```

## Your First Document

Let's walk through creating a complete legal document step by step.

### Step 1: YAML Front Matter

Every legal document starts with YAML front matter containing metadata and
variables:

```yaml
---
title: Software License Agreement
parties:
  - name: TechCorp Inc.
    type: Corporation
    role: Licensor
  - name: Client LLC
    type: LLC
    role: Licensee
effective_date: 2024-01-01
jurisdiction: California
license_fee: 5000
support_included: true
---
```

### Step 2: Document Structure

Use the hierarchical numbering system for legal structure:

```markdown
l. Definitions

ll. Software

"Software" means the computer program licensed under this Agreement.

ll. License

"License" means the terms and conditions set forth herein.

l. Grant of License

ll. Rights Granted

Subject to the terms of this Agreement, Licensor grants Licensee a license to use the Software.

ll. Restrictions

Licensee may not distribute, modify, or reverse engineer the Software.

l. Payment

The license fee is ${{license_fee}}, payable upon execution of this Agreement.

[Premium support is included for the first year.]{support_included}

l. Governing Law

This Agreement shall be governed by the laws of {{jurisdiction}}.
```

### Step 3: Processing

```bash
# Process the document
legal-md license.md processed-license.md

# Generate PDF with highlighting for review
legal-md license.md --pdf --highlight --title "Software License Agreement"
```

## Basic Usage

### Command Line Interface

```bash
# Basic processing
legal-md input.md output.md

# With options
legal-md input.md output.md --debug --export-yaml

# Generate different formats
legal-md input.md --pdf --html --highlight

# Process from stdin
cat input.md | legal-md --stdin --stdout
```

### Programmatic Usage

```typescript
import { processLegalMarkdown } from 'legal-markdown-js';

// Basic processing (async)
const result = await processLegalMarkdown(content);
console.log(result.content);

// With options (async)
const detailedResult = await processLegalMarkdown(content, {
  basePath: './documents',
  enableFieldTracking: true,
  debug: false,
});

console.log(detailedResult.content);
console.log(detailedResult.metadata);
console.log(detailedResult.fieldReport);
```

## Common Use Cases

### Contract Generation

```markdown
---
contract_type: Service Agreement
parties:
  client: Acme Corp
  provider: Professional Services LLC
payment_terms: 30
confidentiality_required: true
---

# {{contract_type}}

This {{contract_type}} is between {{parties.client}} and {{parties.provider}}.

l. Payment Terms

Payment is due within {{payment_terms}} days.

[l. Confidentiality

Both parties agree to maintain confidentiality.]{confidentiality_required}
```

### Legal Briefs

```markdown
---
case_name: Smith v. Jones
court: Superior Court of California
filing_date: 2024-01-15
attorney:
  name: Jane Legal
  bar_number: 12345
---

# Brief in Support of Motion to Dismiss

## Case No. {{case_name}}

**TO THE HONORABLE COURT:**

Defendant respectfully submits this brief in support of the Motion to Dismiss
filed on {{filing_date}}.

l. Introduction

ll. Statement of Facts

ll. Argument

l. Conclusion

For the foregoing reasons, the Court should grant Defendant's Motion to Dismiss.

Respectfully submitted,

{{attorney.name}}

State Bar No. {{attorney.bar_number}}
```

### Policy Documents

```markdown
---
company: TechCorp Inc.
policy_type: Privacy Policy
effective_date: 2024-01-01
data_retention_days: 365
gdpr_applicable: true
---

# {{company}} {{policy_type}}

Effective Date: {{effective_date}}

l. Information We Collect

ll. Personal Information

ll. Usage Data

l. How We Use Information

We use collected information to provide and improve our services.

l. Data Retention

We retain personal data for {{data_retention_days}} days.

[l. GDPR Rights

EU residents have additional rights under GDPR.]{gdpr_applicable}
```

## Configuration

`legal-md init` creates a configuration file. See
[Configuration](advanced/configuration.md) for the files and the settings.

## File Formats

Legal Markdown JS supports multiple input formats:

### Markdown (.md)

```markdown
# Document Title

Standard markdown with legal extensions.
```

### Plain Text (.txt)

```text
Document Title
==============

Plain text with legal markdown syntax.
```

## Troubleshooting

### Common Issues

#### Installation Problems

```bash
# Clear npm cache
npm cache clean --force

# Reinstall
npm uninstall -g legal-markdown-js
npm install -g legal-markdown-js
```

#### Permission Errors

```bash
# Use sudo (macOS/Linux)
sudo npm install -g legal-markdown-js

# Or use npx for local usage
npx legal-markdown-js input.md output.md
```

#### Path Issues

```bash
# Verify installation
which legal-md

# Check PATH
echo $PATH

# Use full path if needed (the global bin directory is <prefix>/bin)
"$(npm prefix -g)/bin/legal-md" input.md output.md
```

### Debug Mode

Use debug mode to troubleshoot processing issues:

```bash
legal-md --debug input.md output.md
```

This prints which file is processed, the processor in use and the metadata of
the document, and, when a run fails, the stack trace of the error. For the
internal detail, field by field, set the log level:

```bash
LOG_LEVEL=debug legal-md input.md output.md
```

### Validation

Validate your document structure:

```bash
# Process only the YAML front matter (an invalid one stops with exit code 5)
legal-md --yaml input.md

# Print the source with its header patterns filled in
legal-md --headers input.md

# Export metadata for inspection
legal-md --export-json input.md
```

### Common Error Messages

#### `[error] YAML_PARSING_ERROR: Invalid YAML Front Matter ... at line N`

The front matter between the two `---` lines is not valid YAML. The message names
the file and the line, and the exit code is 5. A document with no front matter is
processed without error.

#### `[WARN] 2 unresolved fields: missing, |ref|`

A `{{field}}` or a `|reference|` that nothing defines stays as written, and the
document is still generated. Check that the field is in the YAML front matter and
that the name is spelled the same. With `--strict` the run exits with code 7.

#### A `l.` line is printed as it is

A legal header is `l.`, `ll.`, `lll.`... followed by a space and the title. There
is no error for a line that does not follow it (`l.Title` is text): it is not
numbered.

## Next Steps

Now that you have Legal Markdown JS set up, explore these resources:

- **[CLI Reference](cli_reference.md)** - Complete command-line documentation
- **[Features Guide](features/README.md)** - Advanced features and helpers
- **[Headers & Numbering](features/headers-numbering.md)** - Detailed numbering
  system guide
- **[Examples](../examples/)** - Real-world document templates

### Learn More

- Study the example documents in the `examples/` directory
- Experiment with different numbering formats
- Try the mixins system for dynamic content
- Explore PDF generation with custom styling
- Set up batch processing for multiple documents

### Get Help

- Check the [troubleshooting section](#troubleshooting) above
- Review the [CLI Reference](cli_reference.md) for command options
- Consult the [Features Guide](features/README.md) for advanced usage
- Open an issue on GitHub for bug reports or feature requests
