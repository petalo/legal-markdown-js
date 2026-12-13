# Legal Markdown JS - Architecture Documentation <!-- omit in toc -->

Legal Markdown JS is a Node.js implementation of the Legal Markdown document
processing system with full TypeScript support. This document is the index of
the architecture documentation, which describes how the 5.0 code works inside:
one pipeline of nine steps, from the document to every output format.

## Architecture Documentation Index

### Core System Architecture

- **[01. Overview](architecture/01_overview.md)** - Purpose and the nine-step
  pipeline at a glance
- **[02. Core System](architecture/02_core_system.md)** - Modules, the options
  resolver and the shared utilities
- **[03. Processing Pipeline](architecture/03_processing_pipeline.md)** - The
  nine steps one by one, and the result they produce
- **[String Transformations](architecture/string-transformations.md)** -
  Masking, optional clauses, the template pass and the value table

### Processing and Integration

- **[04. Remark Integration](architecture/04_remark_integration.md)** - The
  plugins, the values plugin, and Markdown and HTML from the tree
- **[Plugin Order](architecture/plugin-capabilities.md)** - The fixed order of
  the plugins and the debug-time check
- **[05. Field Tracking](architecture/05_field_tracking.md)** - Tracking spans
  and the field report
- **[06. Web Interface](architecture/06_web_interface.md)** - The browser bundle
  and the playground

### Interface and Extensibility

- **[07. CLI System](architecture/07_cli_system.md)** - The CLI, the interactive
  UI and the exit codes
- **[08. Extensions](architecture/08_extensions.md)** - What can be extended and
  where
- **[09. Type System](architecture/09_type_system.md)** - Shared types and
  errors

### Development and Deployment

- **[10. Build & Deployment](architecture/10_build_deployment.md)** - Build
  targets and packaging
- **[11. Testing Strategy](architecture/11_testing_strategy.md)** - Test layers
  and the golden fixtures
- **[12. Performance](architecture/12_performance.md)** - Where the time goes

### Security and Reliability

- **[13. Security](architecture/13_security.md)** - Path confinement, temporary
  files, limits
- **[14. Migration Strategy](architecture/14_migration_strategy.md)** - What the
  5.0 pipeline replaced
- **[15. Troubleshooting](architecture/15_troubleshooting.md)** - Symptoms, exit
  codes and how to look inside a run

## Quick Navigation

### For Developers

- **Getting Started**: Read [01. Overview](architecture/01_overview.md) and
  [02. Core System](architecture/02_core_system.md)
- **Implementation Details**: See
  [03. Processing Pipeline](architecture/03_processing_pipeline.md) and
  [04. Remark Integration](architecture/04_remark_integration.md)
- **Extension Development**: Check
  [08. Extensions](architecture/08_extensions.md) and
  [09. Type System](architecture/09_type_system.md)

### For Integrators

- **API Usage**: Review [09. Type System](architecture/09_type_system.md) and
  [07. CLI System](architecture/07_cli_system.md)
- **Web Integration**: See [06. Web Interface](architecture/06_web_interface.md)
  and [10. Build & Deployment](architecture/10_build_deployment.md)
- **Security**: Review [13. Security](architecture/13_security.md) for security
  considerations

### For Maintainers

- **Code Quality**: See
  [11. Testing Strategy](architecture/11_testing_strategy.md) and
  [12. Performance](architecture/12_performance.md)
- **System Health**: Check
  [15. Troubleshooting](architecture/15_troubleshooting.md)
- **Future Planning**: Review
  [14. Migration Strategy](architecture/14_migration_strategy.md)
