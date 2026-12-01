# Versioning and Release Guide

## 📦 Quick Summary

Each release publishes the npm package and two macOS binaries with `SHA256SUMS`
and `install.sh`. See
[release instructions](../development/release-instructions.md) for details.

## 🔄 How to Generate Versions

### Automatic System (Recommended)

The project uses **semantic-release** that generates versions automatically:

```bash
# 1. Make commit with specific format
git commit -m "feat: nueva funcionalidad"

# 2. Push to main
git push origin main

# 3. Version is automatically created!
```

### Commit Types → Version Types

| Commit                       | Version   | Example       |
| ---------------------------- | --------- | ------------- |
| `fix: corregir bug`          | **PATCH** | 1.0.0 → 1.0.1 |
| `feat: nueva funcionalidad`  | **MINOR** | 1.0.0 → 1.1.0 |
| `feat!: cambio incompatible` | **MAJOR** | 1.0.0 → 2.0.0 |

### Practical Examples

#### Bug Fix (PATCH)

```bash
git commit -m "fix: fix error in YAML parser"
git commit -m "fix: solve problem with headers"
git commit -m "perf: optimize processing speed"
```

**Result:** 1.0.0 → 1.0.1

#### New Functionality (MINOR)

```bash
git commit -m "feat: add PDF support"
git commit -m "feat: new export option"
git commit -m "feat: standalone web interface"
```

**Result:** 1.0.0 → 1.1.0

#### Incompatible Change (MAJOR)

```bash
git commit -m "feat!: completely change the API"
# or
git commit -m "feat: new functionality

BREAKING CHANGE: changed the behavior of X"
```

**Result:** 1.0.0 → 2.0.0

#### Commits that DO NOT generate version

```bash
git commit -m "docs: update README"
git commit -m "style: format code"
git commit -m "test: add tests"
git commit -m "chore: update dependencies"
```

**Result:** No version is created

## 🤖 Automatic Process

When you do `git push origin main`:

1. **GitHub Actions** analyzes your commits
2. **Determines** what type of version to create
3. **Generates** changelog automatically
4. **Creates** tag and release on GitHub and publishes to npm
5. **Builds** the macOS binaries and uploads them with `SHA256SUMS` and
   `install.sh`
6. **Checks** that every asset is on the release, then updates Homebrew

## 📋 Complete Workflow

```bash
# 1. Develop new functionality
git checkout -b feature/nueva-funcionalidad
# ... make changes ...
git add .
git commit -m "feat: add new functionality"

# 2. Merge to main
git checkout main
git merge feature/nueva-funcionalidad

# 3. Push (this triggers automatic release!)
git push origin main

# 4. Wait ~2-5 minutes
# 5. New release appears on GitHub with the binaries!
```

## 🎯 For End Users

1. Go to [GitHub Releases](https://github.com/petalo/legal-markdown-js/releases)
2. Run the installer, or download the binary for your Mac and check it against
   `SHA256SUMS`
3. Or install from npm: `npm install -g legal-markdown-js`

## 🔧 Manual Configuration

Releases are created by the workflow only. To preview the next version:

```bash
npm run release:dry
```

## 🚨 Troubleshooting

### Release was not created automatically

- Verify that the commit follows the correct format
- Review GitHub Actions logs
- Ensure there are changes since last release

## 📊 Complete Commit Conventions

| Type       | Description             | Generates Release |
| ---------- | ----------------------- | ----------------- |
| `feat`     | New functionality       | ✅ MINOR          |
| `fix`      | Bug fix                 | ✅ PATCH          |
| `perf`     | Performance improvement | ✅ PATCH          |
| `feat!`    | Incompatible change     | ✅ MAJOR          |
| `docs`     | Documentation           | ❌                |
| `style`    | Code formatting         | ❌                |
| `refactor` | Refactoring             | ❌                |
| `test`     | Tests                   | ❌                |
| `chore`    | Maintenance tasks       | ❌                |
| `ci`       | CI configuration        | ❌                |

**Tip:** Use `git commit` with detailed description:

```bash
git commit -m "feat: add table support

- Implement markdown table parser
- Add tests for tables
- Update documentation

Closes #123"
```

## 🎉 Summary

1. **Commit with correct format** → **Push to main** → **Automatic release!**
2. **End users** install the binary with `install.sh`, or use npm
3. **Everything automated** with GitHub Actions and semantic-release
