# Development Guidelines

The code standards for `src/`. The checks that enforce some of them are listed
in [CONTRIBUTING.md](../../CONTRIBUTING.md#before-you-open-a-pull-request); the
rest are conventions that review applies.

## TypeScript

- `tsconfig.json` sets `strict`. `npm run typecheck` must pass with no errors.
- The package is ESM only (`"type": "module"`, `engines.node >= 24`). Do not add
  CommonJS entry points or `require()` calls in `src/`.
- Relative imports carry the `.js` extension, as `NodeNext` resolution requires:
  `import { DEFAULT_CSS } from '../generated/package-assets.js';`.
- Import the code you need from its module. Do not reach into another module's
  internals to work around a missing export; add the export or move the code.

## Formatting and lint

- Prettier formats `src/**/*.ts` (`npm run format`, checked by
  `npm run format:check`). Do not hand-format around it.
- ESLint runs on `src/**/*.ts` (`npm run lint`). Fix the warning or justify it in
  the pull request. The `no-explicit-any` rule is a warning in this codebase, and
  a new `any` needs a reason in a comment.

## Documentation comments

- Each module starts with a JSDoc block that ends in `@module`. Use `@module`,
  not `@fileoverview`. The older files that still use `@fileoverview` are a known
  inconsistency; do not copy the tag into new files.
- Do not write `@author`, `@since` or `@version`. Git records authorship, and the
  version comes from `package.json`.
- Public functions have a description, `@param` and `@returns`, and `@throws`
  when they throw a typed error. An `@example` that shows real use is welcome; it
  must run. The docs test does not run JSDoc examples; run them by hand.
- A comment explains why the code is the way it is. Do not restate what the code
  says.

## Behaviour

- The library and the CLI produce the same output for the same input and
  options. A change to one that is not in the other is a bug.
- Errors that the caller can act on are typed errors from `src/errors/`.
  Warnings go through the logger in `src/utils/logger.ts`.
- File access is confined to the document's directory and the configured import
  roots. The rules are in [docs/reference/security.md](../reference/security.md#path-confinement).
- Dates in a document are calendar dates. The suite runs in three time zones to
  keep them that way; see [testing-guide.md](testing-guide.md).

## Scope of a change

- Keep a change to the module it is about. A refactor and a behaviour change go
  in separate commits.
- When a change alters output, update the golden fixtures in the same pull
  request, by hand, as described in [testing-guide.md](testing-guide.md#golden-fixtures).
- Update the CLI help and the docstrings of what you change. Update the user
  documentation in `docs/` when the change is visible to users, and link to the
  page that already states a fact rather than copying it.
