# Plugin Order

The remark plugins of a document run in one fixed order, written in `createLegalMarkdownProcessor` (`src/extensions/remark/legal-markdown-processor.ts`). There is no registry that decides the order at run time: the order is the sequence of `processor.use()` calls.

## The Order and Why

| Position | Plugin                     | Needs before it                                                            |
| -------- | -------------------------- | -------------------------------------------------------------------------- |
| 1        | `remarkLegalHeadersParser` | nothing: it finds the legal headers and marks them with `data.legalHeader` |
| 2        | `remarkHeaderNumbers`      | 1: it numbers the nodes that 1 marked                                      |
| 3        | `remarkSignatureLines`     | nothing                                                                    |
| 4        | `remarkCrossReferences`    | 2: a reference prints the prefix that 2 computed                           |
| 5        | `remarkHeaders`            | 4: references read the titles without their numbering, then 5 writes it    |
| 6        | `literals.restoreTree`     | every plugin that must not see code or escapes                             |
| 7        | `remarkValues`             | 6, and every plugin that reads text: values are never read as directives   |

Two rules explain the whole table:

- a plugin that reads what another one computes runs after it (4 after 2; 5 after 4)
- the plugins that read text run before the masked code and the printed values are put back (6 and 7), because until then no step has seen them

`--no-headers` removes 1, 2 and 5. `--no-references` removes 4.

## The Check That Remains

`src/plugins/remark/plugin-metadata-registry.ts` declares, for each plugin, a phase (`ProcessingPhase` in `src/plugins/remark/types.ts`), `runBefore` and `runAfter` constraints and the capabilities it gives and requires. `PluginOrderValidator` (`plugin-order-validator.ts`) checks a list of plugin names against them.

It is a diagnostic, not a mechanism. `processLegalMarkdown` builds the list of the plugins it has just added and calls the validator only when `debug` or `validatePluginOrder` is set. The validator never throws there (`throwOnError: false`) and the processor ignores its verdict except to log warnings. The library offers `validatePluginOrder` as an option; the CLI has no flag for it, `--debug` turns it on.

The registry and validator are covered by `tests/integration/plugin-order-validation.integration.test.ts` and the unit tests under `tests/unit/utils/` and `tests/unit/plugins/`.

## Adding a Plugin

1. Write it in `src/plugins/remark/` and export it from `index.ts`. Recognise directives by node type; if you need a new kind of node, add it to `nodes.ts` with the properties of its HTML element, and teach `markdown-options.ts` and `html-body.ts` to write it.
2. Add it to `createLegalMarkdownProcessor` at the position its dependencies require.
3. Add its entry to the registry, so the debug check knows it, and to `pluginOrder` in the same function, in the same order.
4. Test through `processLegalMarkdown`, not by calling the transformer, except for pure functions.

A plugin must not read text that a template produced: values are markers until `remarkValues` runs, which is last.
