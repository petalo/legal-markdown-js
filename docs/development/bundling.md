# Bundling

The repository produces three distributables from one source tree. This page
says what each one is built from and with which script. The scripts themselves
are listed in [scripts-reference.md](scripts-reference.md).

## Distribution targets

| Target            | Entry point             | Built with                                         | Output                                                         |
| ----------------- | ----------------------- | -------------------------------------------------- | -------------------------------------------------------------- |
| npm package (ESM) | `src/index.ts`          | `tsc` (`build:ts`), then the copy steps in `build` | `dist/**/*.js` with types, plus the `legal-md` bins            |
| Browser bundle    | `src/browser-modern.ts` | Vite library mode (`vite.config.ts`, `build:vite`) | `dist/legal-markdown-browser.js` (ES module)                   |
| Playground UI     | `src/web/`              | Vite (`src/web/vite.config.ts`, `build:web`)       | `dist/web/`                                                    |
| macOS binaries    | `src/cli/main.ts`       | Bun `--compile` (`build:binary:*`)                 | `dist/bin/legal-md-macos-arm64`, `dist/bin/legal-md-macos-x64` |

`npm run build` makes the npm package, the browser bundle and the playground.
`npm run build:binaries` makes the two macOS binaries. It runs `build:vite`
first, because the binary build needs `dist/legal-markdown-browser.js`.

## Generated sources

Both the npm build and the binary build start from `src/generated/`, which
`scripts/ensure-generated.cjs` writes (see
[development-guide.md](development-guide.md#generated-sources)). The binary build
also embeds the playground assets. `build:embed-web` writes them into
`src/generated/embedded-assets.ts`, and the `build:binary*` scripts reset that
file to the empty stub after the compile. A checkout is never left with the
embedded assets in it.

## Resources found at run time

Styles, images and `llms.txt` are copied into `dist/` by the `build:*` steps.
The default and highlight stylesheets and the package version are embedded at
build time, in `src/generated/package-assets.ts`, by
`scripts/generate-package-assets.cjs`. The lookup therefore does not depend on
the working directory, nor on a `dist/` folder next to a binary.

## The binary

- `build:binary:macos-arm64` and `build:binary:macos-x64` each compile one target
  with `bun build --compile`. `build:binary:all` runs both.
- Bun is needed only for these scripts and for `build:embed-web`. The npm
  package does not need it.
- The binary is what Homebrew and `install.sh` install. The e2e tests that run
  against it are selected with `LEGAL_MD_BINARY` (see
  [testing-guide.md](testing-guide.md)).
- The binary job in `ci.yml` builds it on `macos-latest` and runs a DOCX smoke
  test (`scripts/smoke-binary-docx.mjs`) against it.

## Checking the package

`scripts/verify-tarball.mjs` packs the package, installs the tarball in a
directory outside the repository and checks every public export and its types
from there. `npm run validate:package` runs `publint` and `attw`, which check
the package metadata and the types of the packed package.
