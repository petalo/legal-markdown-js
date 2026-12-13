# Force Commands

`force_commands` lets a document ask for its own processing options, so that `legal-md contract.md`
produces the same files for everybody.

```yaml
---
title: Service Agreement
client: Acme Corp
force_commands: --html --highlight --title "{{title}} for {{client}}" --output-name Contract_{{client}}
---
```

Running `legal-md contract.md` writes `Contract_Acme Corp.html` and `Contract_Acme Corp.HIGHLIGHT.html`,
with the title `Service Agreement for Acme Corp`, and prints which commands were applied:

```text
[ok] Applied force commands: --html, --highlight, --title, --output-name
```

## Who honours them

- The `legal-md` command and `legal-md ui` do. The UI shows what the document asks for and asks
  whether to use it (Yes is preselected); No runs with `--no-force-commands`.
- The library (`processLegalMarkdown`) ignores them, unless the caller passes the option
  `honorForceCommands`.
- A document cannot turn on the export of its metadata. `--export-yaml` and `--export-json` are
  only for the command line.
- `legal-md --no-force-commands` leaves them out: none is applied and none is warned about. A
  document cannot set it.

The field can be written `force_commands`, `force-commands`, `forceCommands` or `commands`; the
first one found is used. It is a text with the options as on the command line; a folded (`>`) or
literal (`|`) YAML text can span lines.

## The options a document can set

| Option                        | Effect                                                         |
| ----------------------------- | -------------------------------------------------------------- |
| `--html`, `--pdf`, `--docx`   | Also generate that format                                      |
| `--highlight`                 | Also generate the review variant (`.HIGHLIGHT`) of each format |
| `--ast-field-tracking`        | As the flag of the same name                                   |
| `--logic-branch-highlighting` | As the flag of the same name                                   |
| `--css <file>`                | Stylesheet, inside the directories the document may read       |
| `--title <title>`             | Title of the HTML, PDF and DOCX                                |
| `--output-name <name>`        | Name of the output files, in the output directory              |
| `--format A4\|Letter`         | Page size of the PDF and DOCX                                  |
| `--landscape`                 | Landscape pages for PDF and DOCX                               |
| `--debug`, `-d`               | Debug mode, as the flag of the same name                       |

Any other option, and an option without its value, is ignored; the run prints one line that lists
what was not applied:

```text
[WARN] Ignored in force_commands: --export-yaml, --bogus
```

`--css` and `--title` without an HTML, PDF or DOCX output, and `--format` and `--landscape`
without a PDF or DOCX, are in that line too. `--output-name` without an output to name is ignored
without a word.

## Values: `{{field}}` only

A value can hold `{{field}}` and `{{path.to.field}}`: they are replaced by the frontmatter of the
document, after the text has been split into options, so a value with spaces stays one option
(put it in quotes). Helpers, such as `{{formatDate d "legal"}}`, are not evaluated. An option whose
value has a `{{ }}` that is not a field of the document is ignored and listed.

## Priority

`force_commands` wins over the options of the command line, with a warning for each one it
replaces:

```text
$ legal-md contract.md --title Other
[WARN] --title Other ignored: force_commands sets "Service Agreement for Acme Corp"
```

Flags such as `--pdf` add to what the command line asks for: `legal-md contract.md --docx` with
`force_commands: --html` writes both. Two cases go the other way: an output path on the command line
(`legal-md contract.md out/contract.html`) wins over `--output-name`, and stdin or `--stdout` runs have no
file name to choose.

## Paths

`--css` is confined to the directory of the document and the roots given with `--import-root` or
`paths.imports`. A path outside is an error (exit code 3) that names the key to add.
`--output-name` is a name, not a path: it is written in the output directory.

## See also

- [CLI reference](../cli_reference.md)
- [YAML frontmatter](yaml-frontmatter.md)
- [Smart archiving](smart-archiving.md)
