# Build System and Deployment <!-- omit in toc -->

- [Overview](#overview)
- [Build Targets](#build-targets)
- [Tooling & Scripts](#tooling--scripts)
- [Publishing Workflow](#publishing-workflow)
- [Browser Distribution](#browser-distribution)
- [Local Development Tips](#local-development-tips)

## Overview

The project ships multiple artefacts from a single TypeScript source:

- an ESM package for Node consumers, with type declarations
- the CLI (batch, interactive and playground entries), also as compiled binaries
- the browser bundle and the web playground

`npm run build` orchestrates these outputs while keeping TypeScript sources as
the single truth.

## Build Targets

| Target           | Output                                                                                                   | Source Scripts                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| ESM bundle       | `dist/index.js` + `dist/index.d.ts`                                                                      | `npm run build:ts` (`tsc`, NodeNext resolution, explicit `.js` extensions in sources) |
| CLI entry points | `dist/cli/main.js`, `dist/cli/index.js`, `dist/cli/interactive/index.js`, `dist/cli/playground/index.js` | Built by `tsc`, then made executable by `build:chmod`                                 |
| CLI binary       | `dist/bin/legal-md-*`                                                                                    | `npm run build:binary:*` (Bun `--compile`), see below                                 |
| Browser bundle   | `dist/legal-markdown-browser.js` (ES module)                                                             | `npx vite build` (vite.config.ts library mode)                                        |
| Web SPA          | `dist/web/`                                                                                              | `npm run build:web` (copies bundle + `vite build --config src/web/vite.config.ts`)    |
| Assets           | `dist/styles/`, `dist/assets/`, `dist/examples/`                                                         | `build:styles`, `build:assets`, `build:examples`                                      |

The combined `npm run build` task runs the subtasks in sequence: the generated
sources, TypeScript, `chmod`, styles, assets, `llms.txt`, examples, the Vite
browser bundle, the SPA, the copy of the bundle into `dist/web/`, and the API
docs (`typedoc`).

### Generated sources

`src/generated/` holds `package-assets.ts` (the default and highlight
stylesheets and the package version), `llms-txt.ts` and `embedded-assets.ts`.
`scripts/ensure-generated.cjs` creates them when missing; `prelint`,
`pretypecheck` and the test global setup run it. They are never tracked.
`package-assets.ts` is why the package finds its stylesheets and version without
reading the working directory (`02_core_system.md`).

### Binaries

`npm run build:binary` compiles `src/cli/main.ts` with Bun into one executable.
The playground files are embedded first (`scripts/embed-web-assets.ts`), so
`legal-md playground` works from the binary.

## Tooling & Scripts

- **TypeScript** - `tsconfig.json` compiles the package straight to `dist/`
  (`module` and `moduleResolution` set to `NodeNext`); the package is ESM only
  and needs no post-build rewriting
- **Tarball check** - `scripts/verify-tarball.mjs` packs the package, installs
  it outside the repository and checks every public export and its types
- **Vite (library mode)** - `vite.config.ts` builds the browser ES module
  (`dist/legal-markdown-browser.js`)
- **Vite (SPA mode)** - `src/web/vite.config.ts` builds the React playground to
  `dist/web/`
- **`scripts/copy-web-bundle.js`** - BFS-traverses the browser bundle's import
  graph and copies all chunks to `src/web/public/` before dev or SPA builds
- **Utility scripts** - `scripts/build-paths.js` discovers assets/styles,
  `src/cli/playground` serves the built playground locally (`legal-md playground`)

## Publishing Workflow

1. `npm run clean` - wipe build outputs
2. `npm run build` - produce all artefacts
3. `npm run test` / `npm run validate` - ensure suites pass
4. `npm publish` (handled by semantic-release in CI)

`package.json` exports map:

```json
{
  "type": "module",
  "main": "./dist/index.js",
  "module": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  }
}
```

CLI binaries are exposed through `bin` entries pointing at the compiled outputs.

## Browser Distribution

- Browser ES module at `dist/legal-markdown-browser.js` (Vite library mode);
  loaded via `<script type="module">` or served as a static asset
- Web SPA artefacts live under `dist/web/` after `npm run build:web`
- Browser consumers import from `dist/legal-markdown-browser.js`; the web
  playground loads it via `src/web/public/` (populated by `copy-web-bundle.js`)

## Local Development Tips

- `npm run build:watch` - incremental TypeScript compilation during development
- `npm run dev` - run the CLI in watch mode with hot reload
- `npm run dev:web` - copy browser bundle + start Vite dev server for the React
  playground (hot-reloads playground components; pipeline changes require
  re-running `npx vite build` first)
- `npm run dev:web:server` - same as `dev:web` but on port 5174 (no auto-open)
- `npm run web:serve` - serve the built playground
- `npm run test:watch` / `npm run test:unit` - iterate on tests with Vitest

The build system intentionally keeps cross-platform compatibility while reusing
shared TypeScript sources to minimise drift between environments.
