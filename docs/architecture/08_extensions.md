# Extension Points

## Overview

What can be extended, and where. All extensions of the pipeline are changes to the source: the package does not load plugins at run time, and its public API (`src/index.ts`) has no registration functions. Extending means adding a module in the right place and wiring it in one function. The consumers of the library extend by composing what it returns.

| To add                | Where                                            | Wired in                                                     |
| --------------------- | ------------------------------------------------ | ------------------------------------------------------------ |
| A Handlebars helper   | `src/extensions/helpers/` or `src/core/helpers/` | `src/extensions/handlebars-engine.ts`                        |
| A remark plugin       | `src/plugins/remark/`                            | `createLegalMarkdownProcessor`, see `plugin-capabilities.md` |
| A node of the tree    | `src/plugins/remark/nodes.ts`                    | `markdown-options.ts` and `html-body.ts` write it            |
| An output format      | `src/extensions/generators/`                     | `generateAllFormats` in `format-generator.ts`                |
| A PDF backend         | `src/extensions/generators/pdf-connectors/`      | `CONNECTOR_FACTORIES` in `resolver.ts`                       |
| A configuration key   | `src/config/schema.ts`                           | `resolveOptions`                                             |
| A command-line option | `src/cli/index.ts`                               | `cliOptionsFrom`, `CliService`                               |

## Template Helpers

Helpers are Handlebars helpers on one instance, `handlebarsInstance`, in `src/extensions/handlebars-engine.ts`. The date, number, string and math helpers are registered there from `src/core/helpers/` (`coreHelpers`) and `src/extensions/helpers/` (`extensionHelpers`). The user reference is `docs/helpers/README.md`.

To add one:

1. write it as a function with the helper signature, in the file of its family
2. register it in `handlebars-engine.ts`
3. print through the template renderer, not by building a string yourself: `renderTemplate` in `src/extensions/template-loops.ts` wraps every printing helper so its result goes to `renderValue` and the value table. A helper that returns `Unresolved` (`src/core/pipeline/render-value.ts`) makes its call stay literal and counts as unresolved
4. test it through `processLegalMarkdown`, with a document that calls it

`handlebarsInstance` is exported by the module but not by the package entry.

## Remark Plugins

A plugin recognises its directive by node type in the tree. Steps to add one are in `plugin-capabilities.md`. Two rules keep the pipeline safe:

- do not read text that a template produced: until `remarkValues` runs, values are markers
- do not write HTML as a string into a text node; add a node with `data.hName` and `data.hProperties`, and let each output write it

Diagnostics go through `reportWarning` and `reportUnresolved` (`src/plugins/remark/diagnostics.ts`). They live on the file being processed, so each call has its own list and concurrent documents never see each other's warnings.

## Consuming a Result

The result of `processLegalMarkdown` is the single source of truth for a document. A consumer can:

- take `metadata` to publish a report, or `fieldReport` and `unresolvedFields` to gate a workflow
- take `ast` and write it with its own `unified` pipeline, or with `renderHtmlBody` and `stringifyMarkdown`
- hand the result to `generateAllFormats` (`src/core/pipeline/format-generator.ts`) with its own `FormatGenerationOptions`, so one processing run gives every output
- catch the typed errors (`LegalMarkdownError` and its subclasses, each with a `code`) instead of parsing messages

Reprocessing a document to get another format throws away the result that already has it.

## PDF Connectors

PDF output goes through a connector, defined in `src/extensions/generators/pdf-connectors/`:

- `types.ts`: the `PdfConnector` interface (`name`, `isAvailable`, `generatePdf`, `getInfo`), `PdfOptions` and `PdfConnectorPreference` (`'auto' | 'puppeteer' | 'system-chrome' | 'weasyprint'`)
- `puppeteer-connector.ts`: Puppeteer, with a browser it manages
- `system-chrome-connector.ts`: any installed Chromium-family browser, with `--headless --print-to-pdf`
- `weasyprint-connector.ts`: the `weasyprint` executable
- `resolver.ts`: `resolvePdfConnector(preference)` returns the requested connector if it is available and throws `PdfDependencyError` if not; for `auto` it tries Puppeteer, then the system browser, then WeasyPrint
- `sandbox.ts`, `run-process.ts`, `page-footer.ts`: the sandbox decision (`--no-sandbox`), the child process helper and the page footer

The system browser and WeasyPrint connectors render from a file, so they write the HTML to a private temporary directory. See `13_security.md`.

Choose a connector with `--pdf-connector`, with `pdf.connector` in the configuration, or with `LEGAL_MD_PDF_CONNECTOR`.

## Configuration and CLI

The configuration schema is `LegalMdConfig` in `src/config/schema.ts`. A key that changes the behaviour of a run must be resolved in `resolveOptions`, not read in a module on its own, so the CLI, the UI and the library apply it the same way.

`CliService` and `InteractiveService` take a `CliOptions`, so a script can drive the CLI's behaviour without a shell. The browser bundle exposes `processLegalMarkdownAsync` and `renderHtmlBody` (`06_web_interface.md`), the same functions the Node code uses.

## Best Practices

1. Read the result, do not reprocess: one run feeds every output
2. Keep one owner for each concern (`02_core_system.md` lists them)
3. Test through `processLegalMarkdown` and the CLI; leave plugin-level tests to pure functions
4. Document a new extension point in this set, and nowhere else: other pages link here
