# Scripts Reference

Every script in `package.json`, grouped by what it is for. Pre- and post-hooks
(`prelint`, `pretypecheck`, `prepublishOnly`, `prerelease`) run on their own
when the script they belong to runs. The commands in the tables are the
contents of `package.json`, so they are not repeated here as examples.

## Checks

| Script                            | Runs                                                                                                                       |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`               | `tsc --noEmit`, after `ensure-generated`                                                                                   |
| `npm run lint`                    | ESLint on `src/**/*.ts`                                                                                                    |
| `npm run lint:fix`                | The same, with `--fix`                                                                                                     |
| `npm run format:check`            | Prettier check on `src/**/*.ts`                                                                                            |
| `npm run format`                  | Prettier write on `src/**/*.ts`                                                                                            |
| `npm run typecheck:test-settings` | `tsc` on `tsconfig.test-settings.json`                                                                                     |
| `npm run test:settings`           | The two above plus `scripts/check-test-settings.cjs`                                                                       |
| `npm run gremlin:check`           | `scripts/check-confusable-symbols.cjs` on the tracked `.ts`, `.js`, `.json` and `.md` files: confusable Unicode characters |
| `npm run gremlin:fix`             | The same script with `--fix`                                                                                               |
| `npm run knip`                    | Unused files, exports and dependencies (`knip.config.ts`)                                                                  |
| `npm run publint`                 | Checks the package metadata                                                                                                |
| `npm run attw`                    | Checks the types of the packed package (`esm-only` profile)                                                                |
| `npm run validate:package`        | `publint` and `attw`                                                                                                       |
| `npm run validate`                | Typecheck, test settings, lint, publint, the full test suite and the build                                                 |

## Tests

| Script                       | Runs                                                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `npm test`                   | The whole suite, once                                                                                             |
| `npm run test:watch`         | The suite in watch mode                                                                                           |
| `npm run test:changed`       | The tests related to the changed files                                                                            |
| `npm run test:unit`          | `tests/unit`                                                                                                      |
| `npm run test:integration`   | `tests/integration`                                                                                               |
| `npm run test:coverage`      | The suite with V8 coverage and the 80% thresholds                                                                 |
| `npm run test:ui`            | The Vitest UI                                                                                                     |
| `npm run test:ci`            | The PDF backend check, then the suite with JSON and default reporters                                             |
| `npm run test:pdf`           | The four PDF integration tests                                                                                    |
| `npm run test:pdf:backends`  | Checks WeasyPrint and Chrome are usable                                                                           |
| `npm run test:pdf-setup`     | Checks the Puppeteer and PDF setup (`scripts/test-pdf-setup.cjs`)                                                 |
| `npm run test:e2e`           | The PDF backend check, then `tests/e2e`                                                                           |
| `npm run test:e2e:cli`       | The CLI e2e tests                                                                                                 |
| `npm run test:e2e:coverage`  | The CLI flag coverage e2e test                                                                                    |
| `npm run test:e2e:ticket`    | Generates the visual test ticket into `examples/output/ticket` (`scripts/visual-tests/generate-ticket.cjs`)       |
| `npm run test:e2e:contract`  | Generates the visual test contract into `examples/output/contract` (`scripts/visual-tests/generate-contract.cjs`) |
| `npm run test:e2e:all`       | The two generators above                                                                                          |
| `npm run test:playground:ui` | The Playwright suite in `tests/playground/`                                                                       |
| `npm run test:staged`        | The tests that match the staged files; used by lint-staged                                                        |

## Build

| Script                                                                                       | Runs                                                                                                                                                      |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`                                                                              | Every step below in order: generated sources, `tsc`, styles, assets, `llms.txt`, examples, Vite, the web bundle, the browser bundle copy and the API docs |
| `npm run build:ts`                                                                           | `tsc` into `dist/`                                                                                                                                        |
| `npm run build:watch`                                                                        | `tsc --watch`                                                                                                                                             |
| `npm run build:vite`                                                                         | The browser bundle, `dist/legal-markdown-browser.js`                                                                                                      |
| `npm run build:web`                                                                          | The playground UI (`src/web/vite.config.ts`)                                                                                                              |
| `npm run build:llms-module`                                                                  | Writes `src/generated/` (see [development-guide.md](development-guide.md#generated-sources))                                                              |
| `npm run build:styles`, `build:assets`, `build:examples`, `build:llms`, `build:copy-browser` | Copy the stylesheets, images, examples and `llms.txt` into `dist/`                                                                                        |
| `npm run build:chmod`                                                                        | Makes the CLI entry points executable                                                                                                                     |
| `npm run build:docs`                                                                         | TypeDoc API docs                                                                                                                                          |
| `npm run build:binary`                                                                       | `dist/bin/legal-md`, a macOS arm64 binary built with Bun                                                                                                  |
| `npm run build:binary:macos-arm64`                                                           | `dist/bin/legal-md-macos-arm64`                                                                                                                           |
| `npm run build:binary:macos-x64`                                                             | `dist/bin/legal-md-macos-x64`                                                                                                                             |
| `npm run build:binary:all`                                                                   | Both macOS binaries                                                                                                                                       |
| `npm run build:binaries`                                                                     | `build:vite`, then `build:binary:all`. This is the command CI and the release use.                                                                        |
| `npm run build:embed-web`                                                                    | Embeds the playground assets in the binary (Bun)                                                                                                          |
| `npm run clean`                                                                              | Removes `dist/`, `coverage/` and `.turbo/`                                                                                                                |

## Run

| Script                   | Runs                                                                   |
| ------------------------ | ---------------------------------------------------------------------- |
| `npm run cli`            | The CLI from source (`src/cli/index.ts`)                               |
| `npm run cli:ui`         | The interactive terminal UI from source                                |
| `npm run dev`            | The CLI in watch mode. Arguments go after `--`, as with `npm run cli`. |
| `npm run dev:web`        | The playground, opened in a browser                                    |
| `npm run dev:web:server` | The playground on port 5174                                            |
| `npm run web:serve`      | The playground from `dist/` (needs `npm run build`)                    |

## Documentation and generators

| Script                         | Runs                                                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `npm run docs`                 | TypeDoc (`typedoc.json`)                                                                              |
| `npm run generate:readmes`     | `scripts/generate-readmes.cjs`. Rewrites `examples/*/README.md`; review the result before committing. |
| `npm run generate:run-scripts` | `scripts/generate-run-scripts.cjs`. Rewrites `examples/*/run.sh`.                                     |

## Release

| Script                   | Runs                                                                                                                                      |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run release:dry`    | `semantic-release --dry-run`. On a branch other than `main` it reports that nothing would be published; see [releasing.md](releasing.md). |
| `npm run prerelease`     | `clean`, `build` and `test`, in that order. npm would run it before a script named `release`, and this package has none.                  |
| `npm run prepublishOnly` | `npm run build` before a local `npm publish`                                                                                              |

Publishing is done by the release workflow, not by hand. See
[releasing.md](releasing.md).

## Hooks and set-up

| Script                                    | Runs                                               |
| ----------------------------------------- | -------------------------------------------------- |
| `npm run prepare`                         | `husky`: installs the Git hooks. `npm ci` runs it. |
| `npm run prelint`, `npm run pretypecheck` | `scripts/ensure-generated.cjs`                     |
