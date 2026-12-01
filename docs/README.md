# Legal Markdown JS Documentation

Welcome to the Legal Markdown JS documentation. This guide will help you
navigate through all available documentation.

## 📚 Documentation Structure

### 🚀 Getting Started

- [Quick Start Guide](getting_started.md) - Get up and running in minutes
- [CLI Reference](cli_reference.md) - Complete command-line documentation

### 📋 Core Features

- [Features Overview](features/README.md) - All Legal Markdown features
- [YAML Frontmatter](features/yaml-frontmatter.md) - Document metadata
- [Headers & Numbering](features/headers-numbering.md) - Legal document
  structure
- [Cross-References](features/cross-references.md) - Internal document links
- [Optional Clauses](features/optional-clauses.md) - Conditional content
- [Partial Imports](features/partial-imports.md) - File inclusion
- [Variables & Mixins](features/mixins-variables.md) - Template variables
- [Template Loops](features/template-loops.md) - Iterations and lists
- [Force Commands](features/force-commands.md) - Self-configuring documents
- [Smart Archiving](features/smart-archiving.md) - Intelligent file management

### 🛠️ Helper Functions

- [Helpers Overview](helpers/README.md) - All available helpers
- [Helpers Reference](features/helpers-reference.md) - Registered helper list
- [Date Helpers](helpers/date-helpers.md) - Date formatting and manipulation
- [Number Helpers](helpers/number-helpers.md) - Number and currency formatting
- [String Helpers](helpers/string-helpers.md) - String manipulation
- [Special Values](helpers/special-values.md) - @today and other special values

### 📄 Output Formats

- [Output Overview](output/README.md) - Generation options
- [PDF Generation](output/pdf-generation.md) - Creating PDF documents
- [macOS PDF Setup](MACOS_PDF_SETUP.md) - PDF connector setup on macOS
- [HTML Generation](output/html-generation.md) - Creating HTML documents
- [DOCX Generation](output/docx-generation.md) - Creating Word documents
- [Field Highlighting](output/field-highlighting.md) - Document review features
- [CSS Classes](output/css-classes.md) - Styling reference

### 🎯 Advanced Topics

- [Advanced Overview](advanced/README.md) - Power user features
- [Batch Processing](advanced/batch-processing.md) - Processing multiple files
- [Custom Headers](advanced/custom-headers.md) - Advanced formatting
- [Error Handling](advanced/error-handling.md) - Debugging and errors
- [Configuration](advanced/configuration.md) - Config files and options
- [Best Practices](advanced/best-practices.md) - Tips and recommendations

### ⚙️ Processing Details

- [Processing Overview](processing/README.md) - How Legal Markdown works
- [Remark Processing](processing/remark-processing.md) - Modern AST processing
- [Field Tracking](processing/field-tracking.md) - Variable tracking details
- [Performance](processing/performance.md) - Optimization guide

### 🏗️ Architecture

- [System Architecture](ARCHITECTURE.md) - Technical design
- [Architecture Details](architecture/) - Component documentation
- [Plugin Capabilities](architecture/plugin-capabilities.md) - Capability tags
  that plugins declare

### 👩‍💻 Development

- [Development Overview](development/README.md) - Contributing to the project
- [Contributing Guide](development/contributing.md) - How to contribute
- [Development Setup](development/development-guide.md) - Setting up dev
  environment
- [Testing Guide](development/testing-guide.md) - Running tests
- [Release Process](development/release-process.md) - Release procedures
- [Bundling Guide](development/bundling.md) - How the distribution targets are
  built

### 📖 Reference

- [Reference Overview](reference/README.md) - Additional resources
- [Security](reference/security.md) - Security considerations
- [Vulnerability Reporting](../SECURITY.md) - How to report a security problem
- [Versioning](reference/versioning.md) - Version management
- [Troubleshooting](reference/troubleshooting.md) - Common issues

### 🗄️ Archive (historical, do not execute)

These documents record plans and audits that are finished. They are kept for
reference only and must not be followed as instructions.

- [Export Formats Plan](archive/2026-03-06-export-formats-playground.md) -
  Implemented in #173
- [Export Formats Design](archive/2026-03-06-export-formats-playground-design.md) -
  Design note for the same feature
- [Playground Rebuild Prompt](archive/build-a-playground-prompt.md) - Outdated
  LLM prompt for an earlier playground
- [Dead Code Audit](archive/DEAD-CODE-AUDIT.md) - One-off audit from 2026-03-01

### 🔎 Audits

Audit snapshots of the repository. They are inputs to the fix plan, not current
documentation.

- [Fix plan 2026-12-01](audits/fix-plan-2026-12-01.md) - Decisions and task
  sequence
- [Fixes backlog 2026-12-01](audits/fixes-backlog-2026-12-01.md) - Findings F1
  to F110
- Snapshot `42d91c9` (folder `2026-12-01-42d91c9`):
  [codebase](audits/2026-12-01-42d91c9/codebase-audit-2026-12-01.md),
  [docs](audits/2026-12-01-42d91c9/docs-audit-2026-12-01.md),
  [fixes backlog](audits/2026-12-01-42d91c9/fixes-backlog-2026-12-01.md),
  [process](audits/2026-12-01-42d91c9/process-audit-2026-12-01.md),
  [security](audits/2026-12-01-42d91c9/security-audit-2026-12-01.md),
  [UX](audits/2026-12-01-42d91c9/ux-audit-2026-12-01.md)
- Snapshot `42d91c9` (folder `2026-12-01-42d91c9-2`):
  [codebase](audits/2026-12-01-42d91c9-2/codebase-audit-2026-12-01.md),
  [security](audits/2026-12-01-42d91c9-2/security-audit-2026-12-01.md)

## 🔍 Quick Links

### By User Type

- **New Users**: Start with [Getting Started](getting_started.md)
- **Template Authors**: See [Features](features/README.md) and
  [Helpers](helpers/README.md)
- **Developers**: Check [Development](development/README.md) and
  [Architecture](ARCHITECTURE.md)
- **System Admins**: Review [Configuration](advanced/configuration.md) and
  [CLI Reference](cli_reference.md)

### Common Tasks

- [Process a document](getting_started.md#basic-usage)
- [Generate PDFs](output/pdf-generation.md)
- [Generate DOCX](output/docx-generation.md)
- [Use conditional content](features/optional-clauses.md)
- [Format dates and numbers](helpers/README.md)
- [Debug issues](reference/troubleshooting.md)
