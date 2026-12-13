# Security reference

What Legal Markdown JS protects against, what it does not, and how to configure
it. Every control on this page exists in the code; anything not listed here
should be assumed not to exist.

To report a vulnerability, see [SECURITY.md](../../SECURITY.md).

## Trust model

Templates are trusted: whoever writes a template decides what the generated
document says. Trust stops at the file system. A document does not read or write
outside its own directory unless you configure it.

Three parties are told apart:

- **You**, on the command line, in the configuration or as the caller of the
  library. Paths you give (the input, the output, `--css`, `--output-path`) are
  used as given.
- **The document**: its frontmatter, its body and everything it imports. Paths it
  names are confined.
- **The folder** you run the command in. Its configuration is executed; see
  [Configuration files run code](#configuration-files-run-code).

The tool is not a sandbox. Do not process documents from strangers on a machine
whose files you need to protect; use a container or a separate user account.

## Path confinement

A document can reach its own directory, the subdirectories of that directory and
the directories you allow. For a document read from standard input, its directory
is `paths.input` (by default, the current directory).

These are confined:

- `@import` paths, nested imports included. An absolute path is accepted only
  inside an allowed directory.
- Local images embedded in a DOCX, written in Markdown or as HTML, and the image
  named by the logo property of a stylesheet. For the logo, `paths.images` is
  allowed too.
- The stylesheet a document asks for in `force_commands`. A configured
  `paths.styles` is allowed too.
- The metadata files named by `meta-yaml-output`, `meta-json-output` and
  `meta-output-path`. The directory you give in `--output-path` is allowed too. A
  file you give there replaces the name in the document.

Symbolic links are resolved before the check, so a link inside the directory that
points outside it is rejected.

A path outside is an error that names the file, the line and the key to add. An
import, image or stylesheet exits with code 3; a metadata file, with code 4. The
check does not depend on whether the file exists.

### Allowing other directories

In the configuration, as a list relative to the current directory (to the file,
when it was found in a parent directory):

```yaml
paths:
  imports:
    - ../shared-clauses
    - /srv/legal/brand
```

On the command line, once for each directory. It adds to `paths.imports`:

```bash
legal-md contract.md --import-root ../shared-clauses --import-root /srv/legal/brand
```

In the library, with `basePath` as the directory of the document:

```js
await processLegalMarkdown(content, {
  basePath: '/srv/contracts',
  importRoots: ['/srv/legal/brand'],
});
```

Every allowed directory is allowed for reading and for metadata files.

### What confinement does not cover

- The output of `--pdf` is rendered by Chrome or WeasyPrint. They load what the
  HTML references, local files included, with your permissions.
- The HTML output keeps image and link addresses as written. Whoever opens it
  loads them.
- The check happens before the file is opened. Another process that changes links
  in the directory at that moment can defeat it.

## What a document can ask for

A document can set `force_commands` in its frontmatter: output formats, output
name, highlighting, title, page format, stylesheet. The output name cannot leave
the output directory, in `legal-md ui` as well as on the command line. `legal-md`
applies them without asking: process a document you have not read with that in
mind, or pass `--no-force-commands`. `legal-md ui` shows them and asks first. The library ignores them unless the
caller passes `honorForceCommands`.

A document cannot turn on the metadata export. Only `--export-yaml`,
`--export-json` or the `exportMetadata` option of the library do. Once it is on,
the document can choose the names of the files, inside the allowed directories
and unless you give a file in `--output-path`, and replace files that exist there. It cannot replace itself.

## Configuration files run code

`legal-md` looks for its configuration in the current directory and then in its
parents, up to the home directory, and loads the first one it finds: the
`legalmd` key of `package.json`, `.legalmdrc`, `.legalmdrc.yaml`,
`.legalmdrc.json`, `legalmd.config.js` or `legalmd.config.ts` (with the
`typescript` package installed). The last two are
programs, and they run with your permissions before the document is read; they
are only read from the current directory, never from a parent.

This is how an executable configuration normally works, and it stays that way.
The consequence: running the command inside a folder you received runs the code
that came with it. The data files are not harmless either, since they can widen
`paths.imports`.

With a folder you do not trust, stay in a directory of yours and give the path of
the document:

```bash
legal-md ~/Downloads/received/contract.md ./out.md
```

## Network access

- A DOCX downloads every image that the document references by `http:` or
  `https:` address. A DOCX and a PDF download a logo given as an address. The request is made from your
  machine and can reach internal hosts. Each download has a deadline of 10
  seconds; a failed one is skipped with a warning. Nothing turns it off.
- A PDF is rendered by a browser, or by WeasyPrint, which download what the HTML
  references.
- `legal-md install-browser` downloads Chrome. Nothing else does.
- The playground listens on 127.0.0.1 only.

## Output

- HTML is not sanitized. HTML written in a document, or in a value of its
  frontmatter, reaches the output, scripts included, and runs when the page is
  opened or rendered to PDF. Do not publish the HTML of a document you do not
  trust.
- Code blocks are escaped.
- A value that a template uses as the target of a link, `[x]({{u}})` or `{{{m}}}`, keeps its
  scheme: `javascript:`, `vbscript:` and `data:` give a live link in the HTML, as the same text
  written in the document does. Values are still escaped as text (`{{m}}` prints the Markdown as
  text), and the HTML that the author writes is not sanitized (see the first point). If the values
  come from third parties and the HTML is published, validate the URL before it reaches the
  template, against a list of allowed schemes: `http`, `https`, `mailto` and `tel`.
- The `<head>` carries only `title`, `author`, `description`, `date`, `lang` and
  `keywords`, escaped. The rest of the frontmatter is written only by the
  metadata export.
- No output can replace the document it comes from.

## Rendering

- Chrome runs with its sandbox. `--no-sandbox` turns it off; it is meant for
  containers running as root, with documents you trust.
- The HTML given to the renderer, and a document read from standard input, are
  kept in a temporary directory that only your user can read. It is removed at
  the end, also after an error or a signal.

## Templates

Templates are Handlebars with a fixed set of helpers. They do not evaluate
JavaScript and have no access to the process or the file system. There is no
limit on size or execution time, except the depth of nested imports: 10.

## Frontmatter of imported files

The reserved fields of an imported file (`force_commands`, the `meta-*` outputs,
header formats and others) have no effect. Those of the document itself do apply.
