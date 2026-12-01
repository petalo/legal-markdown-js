# Release Instructions

How a release of Legal Markdown is cut and what it contains.

## What a release contains

| Channel        | Artifact                                                              |
| -------------- | --------------------------------------------------------------------- |
| npm            | `legal-markdown-js`, published with provenance                        |
| macOS binaries | `legal-md-macos-arm64`, `legal-md-macos-x64`                          |
| Installer      | `install.sh`, which verifies the binary against `SHA256SUMS`          |
| Checksums      | `SHA256SUMS` (SHA-256 of both binaries)                               |
| Homebrew       | Formula in `petalo/homebrew-legal-markdown`, updated with the release |

Binaries are not signed. Integrity is checked with `SHA256SUMS`, which
`install.sh` does automatically.

## How a release happens

Everything runs in `.github/workflows/release.yml` on every push to `main`:

1. **release** runs `semantic-release`: it reads the conventional commits, picks
   the version, writes the changelog, tags, publishes to npm and creates the
   GitHub release. It reports whether a new tag was created.
2. **binaries** (only if a release was created) builds the two macOS binaries
   from the tag with Bun.
3. **publish-assets** writes `SHA256SUMS`, uploads both binaries, `SHA256SUMS`
   and `install.sh` to the release, then runs
   `scripts/verify-release-assets.sh <tag>`. The workflow fails if any of the
   four assets is missing.
4. **homebrew** reads the checksums from the release and updates the formula.

Every job declares its own minimal `permissions`. Jobs that hold credentials
install dependencies with `npm ci --ignore-scripts`. Every action is pinned to a
commit SHA (Dependabot keeps them current).

### npm trusted publishing (manual one-time step)

The workflow publishes without an npm token: the `release` job has
`id-token: write` and sets `NPM_CONFIG_PROVENANCE=true`, and npm exchanges the
OIDC token for a short-lived publish credential. This only works after the
package maintainer registers the workflow on npmjs.com:

1. Open the package on npmjs.com → **Settings** → **Trusted Publisher**.
2. Choose **GitHub Actions** and enter organization `petalo`, repository
   `legal-markdown-js`, workflow filename `release.yml`.
3. Save. No npm token secret is needed afterwards; delete it if it exists.

Until this is done the npm publish step of a release fails. Trusted publishing
needs npm 11.5.1 or later, which Node 24 provides.

### Secrets

| Secret               | Used by  | Purpose                                                |
| -------------------- | -------- | ------------------------------------------------------ |
| `RELEASE_TOKEN`      | release  | Optional. Token for pushing the release commit and tag |
| `HOMEBREW_TAP_TOKEN` | homebrew | Pushes the formula to the tap repository               |

`GITHUB_TOKEN` is used when `RELEASE_TOKEN` is not set.

## Creating a release

1. Merge commits that follow the conventions below into `main`.
2. Watch the **Release** workflow. A version is created only if a commit
   warrants one (`feat`, `fix`, `perf` or a breaking change).
3. Check the release page: it must list the two binaries, `install.sh` and
   `SHA256SUMS`.

Preview what the next version would be without publishing:

```bash
npm run release:dry
```

## Installing from a release

```bash
curl -fsSL https://github.com/petalo/legal-markdown-js/releases/latest/download/install.sh | sh
```

`install.sh` downloads the binary for your architecture and `SHA256SUMS`,
refuses to install if the hash differs, and installs to `/usr/local/bin`. If
that directory is not writable it says so and shows two alternatives: run with
`sudo`, or set `INSTALL_DIR` to a directory you own.

To verify a binary by hand:

```bash
shasum -a 256 -c SHA256SUMS --ignore-missing
```

## Troubleshooting

- **No release was created**: no commit since the last tag warranted a version,
  or the head commit message contains `skip ci`.
- **npm publish failed with an authentication error**: trusted publishing is not
  configured yet (see above).
- **"Release is missing assets"**: the `publish-assets` job failed; re-run it
  from the Actions page. `gh release upload --clobber` makes re-runs safe.

## Commit Conventions

For automatic releases, use:

- `feat:` - New functionality (minor version)
- `fix:` - Bug fix (patch version)
- `docs:` - Documentation (no release generated)
- `style:` - Code formatting (no release generated)
- `refactor:` - Refactoring (no release generated)
- `test:` - Tests (no release generated)
- `chore:` - Maintenance tasks (no release generated)

For **breaking changes** (major version):

```bash
git commit -m "feat!: change that breaks compatibility"
# or
git commit -m "feat: new functionality

BREAKING CHANGE: description of the change"
```
