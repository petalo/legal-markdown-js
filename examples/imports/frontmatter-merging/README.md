# Frontmatter Merging Examples

This directory demonstrates the frontmatter merging feature that automatically
combines YAML metadata from imported files using a "source always wins"
strategy.

## 📋 What this example demonstrates

- **Frontmatter Merging**: Automatic merging of YAML frontmatter from imported
  files
- **Source Always Wins**: Main document metadata takes precedence over imports
- **Granular Merging**: Property-level merging for nested objects
- **Sequential Processing**: First import wins over subsequent imports for
  conflicts
- **Reserved Fields Filtering**: Security protection against system
  configuration override
- **Type Conflicts**: An imported value never replaces an object of the main
  document

## 📁 File Structure

```
frontmatter-merging/
├── README.md                     # This file
├── run.sh                        # Demo script (needs the CLI built)
├── main-contract.md              # Main document with imports
├── components/                   # Reusable contract components
│   ├── standard-terms.md         # Standard legal terms with metadata
│   ├── client-info.md            # Client-specific information
│   └── service-levels.md         # Service level agreements
├── templates/                    # Document templates
│   ├── basic-service-agreement.md
│   └── complex-enterprise-contract.md
└── output/                       # Generated files (ignored by git)
    ├── merged-contract.md
    ├── contract-metadata.json
    └── contract-metadata.yaml
```

## 🚀 Quick Start

Run the complete demo:

```bash
./run.sh
```

Or process individual examples:

```bash
# Basic frontmatter merging
legal-md main-contract.md output/merged-contract.md

# Export the merged metadata (the files are named by meta-json-output and
# meta-yaml-output in main-contract.md)
legal-md main-contract.md --export-json --export-yaml

# Disable frontmatter merging (comparison)
legal-md main-contract.md output/no-merge.md --disable-frontmatter-merge

# Warn about imported frontmatter that is dropped
legal-md main-contract.md output/merged-contract.md --log-import-operations

# The templates import ../components, outside their own directory
legal-md templates/basic-service-agreement.md output/basic-agreement.md --import-root components
```

## 🔍 Key Features Demonstrated

### 1. Basic Frontmatter Merging

**Main Document** (`main-contract.md`):

```yaml
---
title: "Professional Services Agreement"
parties:
  provider: "TechServices Inc."
  client: "Default Client"  # Will be overridden by import
liability_cap: 500000       # Main document wins over imports
---

# {{title}}

@import components/client-info.md
@import components/standard-terms.md
```

**Imported Component** (`components/client-info.md`):

```yaml
---
client:
  name: "Acme Corporation"     # Overrides main document
  industry: "Manufacturing"   # New field, added to metadata
contact:
  email: "legal@acme.com"     # New nested structure
liability_cap: 2000000        # Loses to main document
---

**Client:** {{client.name}} ({{client.industry}})
**Contact:** {{contact.email}}
```

**Result**: Main document's `liability_cap: 500000` wins, but `client.name` and
other non-conflicting fields are merged.

### 2. Granular Property-Level Merging

```yaml
# Main document
config:
  debug: true
  server: "production"

# Import
config:
  debug: false      # Conflict - main wins
  database: "mysql" # New field - added

# Result
config:
  debug: true         # From main (wins conflict)
  server: "production" # From main (preserved)
  database: "mysql"   # From import (added)
```

### 3. Sequential Import Processing

```yaml
# main.md
shared_field: "main_value"

# @import first.md
shared_field: "first_value"  # Loses to main
new_field: "from_first"

# @import second.md
shared_field: "second_value" # Loses to main
new_field: "from_second"     # Loses to first import

# Result
shared_field: "main_value"   # Main wins
new_field: "from_first"      # First import wins
```

### 4. Reserved Fields Security

```yaml
# Malicious import attempt
level-one: 'HACKED %n' # Filtered out (security)
force_commands: 'rm -rf /' # Filtered out (security)
meta-yaml-output: '/etc/passwd' # Filtered out (security)
legitimate_field: 'safe value' # Allowed through


# Result: Only legitimate_field is merged
```

### 5. Type Conflicts

```yaml
# Main document
count: 42
config: { debug: true }

# Import with type conflicts
count: "not a number"    # Main value preserved
config: "not an object"  # Type conflict - main value preserved, warning
valid_field: "string"    # No conflict - added

# Result (--log-import-operations warns about the object that would be replaced)
count: 42                # Preserved
config: { debug: true }  # Preserved (type conflict warning logged)
valid_field: "string"    # Added (no conflict)
```

## 🎯 Use Cases

### Legal Document Assembly

- **Standard Terms**: Common clauses with default values
- **Client Terms**: Client-specific overrides and additions
- **Project Terms**: Project-specific parameters
- **Regulatory Terms**: Jurisdiction-specific requirements

### Template Composition

- **Base Templates**: Core document structure
- **Component Library**: Reusable sections with metadata
- **Customization Layers**: Client/project specific modifications
- **Compliance Overlays**: Industry-specific requirements

### Configuration Management

- **Default Settings**: Base configuration in main document
- **Environment Overrides**: Environment-specific imports
- **Feature Flags**: Conditional functionality metadata
- **User Preferences**: Personalization through imports

## ⚙️ Configuration Options

| Option                        | Description                               | Default           |
| ----------------------------- | ----------------------------------------- | ----------------- |
| `--disable-frontmatter-merge` | Disable automatic frontmatter merging     | `false` (enabled) |
| `--log-import-operations`     | Warn about imported frontmatter dropped   | `false`           |
| `--import-tracing`            | Add HTML comments around imported content | `false`           |

## 🔧 Advanced Usage

##### Custom Merge Validation

```bash
# Warn about reserved fields and type conflicts
legal-md contract.md validated-contract.md --log-import-operations
```

### Debug Import Processing

```bash
# Enable tracing and logging for debugging
legal-md contract.md traced-contract.md --import-tracing --log-import-operations
```

### Security-First Processing

```bash
# Ensure no reserved fields leak through: the warnings name each one
legal-md contract.md --log-import-operations --export-json
```

## 🚨 Security Considerations

The frontmatter merging system includes built-in security protections:

- **Reserved Field Filtering**: Prevents override of system configuration
- **Type Conflicts**: An imported value never replaces an object of the main
  document

### Reserved Fields (Automatically Filtered)

- `level-one`, `level-two`, etc. (header configuration)
- `force_commands`, `commands` (command injection prevention)
- `meta-yaml-output`, `meta-json-output` (path traversal prevention)
- `pipeline-config` (system configuration protection)

## 📚 Related Examples

- [Basic Imports](../partial-imports/) - Simple file inclusion without metadata
- [Frontmatter Merging Guide](../../../docs/features/partial-imports.md) -
  Complex import hierarchies
- [Optional Clauses](../../optional-clauses/) - Conditional content rendering
- [Metadata Export](../../output-formats/metadata-export/) - Working with merged
  metadata

## 💡 Tips and Best Practices

1. **Structure Hierarchy**: Put most general settings in main document
2. **Use Descriptive Names**: Name import files by their purpose
3. **Document Precedence**: Comment which fields should win conflicts
4. **Log the Merge**: Use `--log-import-operations` in CI/CD
5. **Security First**: Never import untrusted content without validation
6. **Test Thoroughly**: Verify merged metadata matches expectations
