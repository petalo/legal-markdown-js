# Releasing

This page describes the release pipeline as `.github/workflows/release.yml`
runs it. The workflow is the source of truth: if this page and the workflow
disagree, the workflow is right and this page needs a fix. Two things are set up
by hand, outside the repository, and are listed in
[Maintainer set-up](#maintainer-set-up). Nothing here has been run against the
live npm registry or the Homebrew tap from this repository.

## What a release publishes

| Channel               | Artifact                                                                                                | Made by                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| npm                   | `legal-markdown-js`, with provenance                                                                    | `@semantic-release/npm` in the `release` job           |
| GitHub                | Tag `vX.Y.Z`, release notes, `CHANGELOG.md` commit                                                      | `@semantic-release/github` and `@semantic-release/git` |
| GitHub release assets | `legal-md-macos-arm64`, `legal-md-macos-x64`, `SHA256SUMS`, `install.sh`                                | the `binaries` and `publish-assets` jobs               |
| Homebrew              | `Formula/legal-md.rb` in `petalo/homebrew-legal-markdown`, with the new version and both SHA-256 values | the `homebrew` job                                     |

semantic-release does not comment on the pull requests and issues of a release and adds no labels to them (`successComment` and `releasedLabels` are off): with many of them the step failed and stopped the jobs after it.

The binaries are not signed or notarized. `install.sh` and the Homebrew formula
check the downloads against `SHA256SUMS`.

Three older channels are gone: the zip archives, `standalone.html` and the
npm-based macOS installer script.

## How a release starts

The workflow runs on every push to `main` and to `next`. It publishes only when
the pushed commits contain a change that semantic-release counts as a release,
and it does nothing when the head commit message contains `skip ci`.

semantic-release reads the Conventional Commits since the last tag
(`.releaserc.json`, preset `conventionalcommits`):

- `fix:` and `perf:` make a patch release.
- `feat:` makes a minor release.
- A breaking change (`!` after the type, or a `BREAKING CHANGE:` footer) makes a
  major release.

Other types are listed in the changelog but do not release on their own. The
commit rules are in [CONTRIBUTING.md](../../CONTRIBUTING.md#commits).

## Release candidates

A push to the `next` branch publishes a release candidate: version
`X.Y.Z-rc.N`, npm dist-tag `next`, a GitHub release marked as a pre-release,
and the macOS binaries. The Homebrew formula is not updated, and
`npm install legal-markdown-js` keeps installing the version tagged `latest`.
Install a candidate with `npm install legal-markdown-js@next`.

semantic-release commits the candidate's version and changelog to `next`. Once
the stable version is out of `main`, delete `next`; create it again from the
branch to test when another candidate is needed.

## The jobs

`release.yml` has four jobs. Each one runs only after the one before it has
finished.

| Job              | Runner         | What it does                                                                                                                                                                                                                                              |
| ---------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `release`        | `ubuntu-24.04` | `npm ci --ignore-scripts`, `npm run build`, then `npx semantic-release` with `NPM_CONFIG_PROVENANCE=true`. Then it looks for a `v*` tag on `HEAD` and sets the outputs for the other jobs. The job has `id-token: write`, which trusted publishing needs. |
| `binaries`       | `ubuntu-24.04` | Runs only when `release` released. `npm run build:binaries` builds both macOS targets with Bun (`build:vite`, then `build:binary:all`) and uploads them as an artifact.                                                                                   |
| `publish-assets` | `ubuntu-24.04` | Runs `sha256sum` on the two binaries into `SHA256SUMS`, uploads the binaries, `SHA256SUMS` and `scripts/install.sh` to the release, and then runs `scripts/verify-release-assets.sh <tag>`, which fails unless all four are on the release.               |
| `homebrew`       | `ubuntu-24.04` | Skipped for a release candidate. Reads `SHA256SUMS` from the release, rewrites the version and the two SHA-256 values in the formula, commits `legal-md <version>` to the tap and pushes it with `HOMEBREW_TAP_TOKEN`.                                    |

The `release` job publishes to npm before the binaries exist. If a later job
fails, npm already has the version and the release has no binaries or formula
yet. That is the state to check first.

Credentials are scoped per job. Dependency install scripts never run in a job
that holds a credential. The other workflow, `ci.yml`, is described in
[development-guide.md](development-guide.md#ci).

## Check a release

After the run:

```sh
npm view legal-markdown-js version
gh release view vX.Y.Z --json assets --jq '.assets[].name'
sh scripts/verify-release-assets.sh vX.Y.Z
```

Download the binary and `SHA256SUMS`, then check them:

```sh
shasum -a 256 -c SHA256SUMS
```

`scripts/install.sh` runs the same check before it installs a binary. Its
environment variables are listed at the top of the script.

## When a job fails

- Find the failed job in the run. Use **Re-run failed jobs** on that same run.
  A new run of the workflow finds no new commits to release, so it does not
  rebuild the binaries or the formula. Re-running the failed jobs of the same run
  was not tested for this pipeline.
- Do not publish to npm by hand to repair the assets. Repair the assets and the
  formula, and leave the npm version alone.
- If the formula is wrong, fix the tap directly with the same two SHA-256 values
  from `SHA256SUMS`.
- To undo a bad release, publish a new patch release instead of unpublishing.

## Verify locally

These checks do not publish anything:

```sh
npm run build
node scripts/verify-tarball.mjs
npm run build:binaries
```

`scripts/verify-tarball.mjs` packs the package and installs the tarball in a
directory outside the repository. `npm run build:binaries` needs Bun. The
release runs it on Linux, where Bun cross-compiles the macOS targets; the binary
job in `ci.yml` runs it on `macos-latest`.

`npm run release:dry` runs `semantic-release --dry-run`. On any branch other than
`main` it reports that no version would be published and exits 0. That is what
it does on a feature branch, without credentials. To see the version a merge to
`main` would publish, run it on `main` with the release credentials set
(`GITHUB_TOKEN`, and the npm credentials). That run was not done here.

## Maintainer set-up

These steps are done by hand by the maintainer. This page does not claim that
any of them is in place; check each one.

| Item                                                                                                                             | Where                       | Needed by                                                                             | State                  |
| -------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------- | ---------------------- |
| Trusted publishing for `legal-markdown-js`: repository `petalo/legal-markdown-js`, workflow `release.yml`                        | npmjs.com, package settings | `release` job (publish with provenance, no npm token)                                 | Not configured yet     |
| Secret `HOMEBREW_TAP_TOKEN`: write access to `petalo/homebrew-legal-markdown`                                                    | Repository secrets          | `homebrew` job                                                                        | Not verified           |
| Secret `RELEASE_TOKEN` (optional): a token allowed to push the release commit and tag to `main`                                  | Repository secrets          | `release` job, when branch protection blocks the default token                        | Optional, not verified |
| Required status checks on `main` and `integration/5.0`: the five names in [CONTRIBUTING.md](../../CONTRIBUTING.md#pull-requests) | Branch protection           | Merges. The names changed with the CI jobs of 5.0, so the older names match no job.   | Not verified           |
| npm name `legal-md`, registered as an alias of the package                                                                       | npmjs.com                   | Protects `npx legal-md`, which the bin entry supports                                 | Not registered         |
| Access to a GitHub-hosted macOS runner for `CI / Binary (macOS)`                                                                 | Actions settings            | The binary job. When no runner is available the job is cancelled and has to be rerun. | Not verified           |

The 5.0 release is cut differently from later ones. `integration/5.0` is merged
into `main` with a merge commit, not a squash, so that semantic-release sees the
`feat!:` commits and publishes one 5.0.0.

## Keep the workflow pinned

Every action in the workflows is pinned to a full commit SHA. Update a pin on
purpose, in its own commit, and read the release notes of the action first.
