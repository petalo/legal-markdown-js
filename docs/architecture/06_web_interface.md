# Web Playground Architecture

## Overview

The web playground is a single-page React application for writing Legal Markdown and seeing the result. It uses the **same pipeline** as the CLI and the library: there is no browser-only processing path. It runs entirely client-side. The library is bundled as one ES module, `legal-markdown-browser.js`, and loaded through a `<script>` tag. No server and no worker are involved; `legal-md playground` only serves the built files on `127.0.0.1`.

## Component Tree

```text
App
 |-- ResizablePanelGroup   Three panels, left to right
 |    |-- EditorPanel      Markdown textarea, example selector, upload, clear
 |    |-- CSSEditorPanel   CSS textarea, preset selector, upload, reset
 |    |-- PreviewPanel     Four output tabs
 |-- Toolbar               Run, download, copy, print, options
 |-- OptionsPopover        Highlight and field tracking switches
 |-- StatusBar             Status, word count, field count, warnings
 |-- MetadataSheet         The extracted metadata
```

All state lives in the `useLegalMarkdown` hook (`src/web/src/hooks/useLegalMarkdown.ts`). Components receive data and callbacks as props.

## Processing Data Flow

```text
Markdown edited, debounced 1 s
   |
   v
window.LegalMarkdown.processLegalMarkdownAsync(content, options)
   |
   v
result: { content, metadata, ast, fieldReport, warnings, unresolvedFields, ... }
   |
   |-- Markdown tab:       result.content
   |-- Rendered tab:       renderHtmlBody(result.ast, { highlight }) in an iframe with the CSS
   |-- HTML tab:           formatHtml(renderHtmlBody(...))
   |-- HTML Document tab:  wrapHtmlDocument(body, css, title)
```

The pipeline returns both the Markdown and the tree. **The HTML is made from the tree**, with `renderHtmlBody`, the function that `legal-md --html` uses, so the preview shows the HTML the CLI writes. The Markdown is never converted to HTML again in the browser. `highlight` follows the field tracking switch. The Markdown has its spans in the text, so the switch processes again what is on screen, with the options of the last run.

## Browser Bundle

The bundle is built from `src/browser-modern.ts` with Vite in library mode (`vite.config.ts`). It exposes this object, assigned to `window.LegalMarkdown`:

| Export                                        | Description                                   |
| --------------------------------------------- | --------------------------------------------- |
| `processLegalMarkdownAsync(content, options)` | The full pipeline                             |
| `processLegalMarkdown`, `process`             | Aliases of the above                          |
| `renderHtmlBody(tree, { highlight })`         | The HTML body of a result's tree              |
| `formatHtml(html)`                            | Prettifies HTML with js-beautify              |
| `wrapHtmlDocument(body, css, title)`          | Wraps a body in a complete HTML5 document     |
| `generateDocxBuffer(html, css, options)`      | A DOCX as a `Blob`, from HTML, in the browser |
| `version`                                     | The library version                           |
| `isModernBundle`                              | Always `true`                                 |

`src/browser-modern.ts` first sets a `Buffer` polyfill, which is why the bundle loads as a script before any other code. The Node-only modules (`fs`, `path`, Puppeteer) are replaced by empty shims or kept external; imports from the document's directory, the stylesheet of `force_commands` and PDF need a file system or a browser process, which the page does not have: `@import` and the metadata export are errors that say so, and a DOCX leaves out the images that are files.

### Bundle build

```text
src/browser-modern.ts
   |  npx vite build   (vite.config.ts, library mode)
   v
dist/legal-markdown-browser.js
   |  node scripts/copy-web-bundle.js
   v
src/web/public/   (the chunks of the bundle, for dev and for the SPA build)
```

`npm run build:web` copies the bundle and builds the SPA with `src/web/vite.config.ts` into `dist/web/`; `npm run build:copy-browser` also copies the bundle into `dist/web/`. `legal-md playground` serves `dist/web/` (see `07_cli_system.md`).

## Shared Modules

`src/utils/html-format.ts` holds the HTML helpers that Node and the browser share: `formatHtml`, `wrapHtmlDocument`, `embedCss` and the js-beautify options. The Node HTML generator (`src/extensions/generators/html-generator.ts`) adds the default stylesheet, file loading for custom CSS and the review stylesheet.

The HTML body itself comes from `src/core/pipeline/html-body.ts`, which has no Node dependency: it is `remark-rehype`, `rehype-stringify` and cheerio.

## Preview Tabs

| Tab               | Content                          | Source                                   |
| ----------------- | -------------------------------- | ---------------------------------------- |
| **Rendered**      | The visual preview, in an iframe | the raw body with the CSS                |
| **Markdown**      | The Markdown of the pipeline     | `result.content`                         |
| **HTML**          | The body, formatted              | `formatHtml(renderHtmlBody(result.ast))` |
| **HTML Document** | A complete standalone HTML file  | `wrapHtmlDocument(body, css, title)`     |

The Rendered tab uses the raw body: the whitespace that js-beautify adds would show in the preview. The other two tabs are formatted for reading. The derived values are memoised in `App.tsx` and recomputed only when `result`, the CSS or the field tracking switch change.

## Key Files

```text
src/
  browser-modern.ts              Browser bundle entry
  utils/html-format.ts           Shared HTML helpers
  core/pipeline/html-body.ts     HTML from the tree
  web/
    index.html                   Shell, loads the bundle with <script>
    vite.config.ts               Vite config of the SPA
    public/                      The bundle, copied by script
    src/
      App.tsx                    Layout, derived HTML, tabs
      hooks/useLegalMarkdown.ts  Processing state and actions
      components/                EditorPanel, CSSEditorPanel, PreviewPanel, Toolbar,
                                 OptionsPopover, StatusBar, MetadataSheet
      lib/                       Examples, CSS presets, highlight CSS
      types/legal-markdown.d.ts  Types of window.LegalMarkdown
```

## Build and Development

```bash
# Development with hot reload of the components
npm run dev:web

# Production build of the SPA
npm run build:web

# Rebuild the library after changing pipeline code
npx vite build && node scripts/copy-web-bundle.js
```

The Vite dev server hot-reloads the components only. A change to the pipeline needs the bundle rebuilt first.

## Architectural Decisions

### Why a pre-built bundle

The pipeline depends on unified and remark, which use ESM imports that Vite's dev server has to resolve one by one. Building the library once keeps the playground build fast and gives it exactly the code of the package.

### Why `window.LegalMarkdown`

The bundle needs the `Buffer` polyfill before any pipeline code runs. A script tag guarantees the order. The components read the object through the types in `legal-markdown.d.ts`.

### Why the playground renders from the tree

The playground used to convert the Markdown to HTML with its own parser, and the preview differed from the file the CLI wrote. Now there is one function from document to HTML, used by the CLI, the generators and the browser.

### Why no Web Worker

Most documents process in well under a second, and the debounce on the editor keeps typing smooth. If it ever matters, moving the `processLegalMarkdownAsync` call to a worker does not change the components.
