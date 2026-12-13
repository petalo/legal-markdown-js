# Configuration

Legal Markdown JS uses [cosmiconfig](https://github.com/cosmiconfig/cosmiconfig)
for configuration discovery. Settings are merged in order of precedence (highest
wins):

```text
force_commands > CLI flags > environment > project config > global config > defaults
```

An option given on the command line that `force_commands` replaces with another
value is named in a warning, such as
`[WARN] --format A4 ignored: force_commands sets Letter`. An output path on the
command line wins over `--output-name`.

## Quick start

```bash
# Scaffold a config file interactively
legal-md init

# Inspect effective resolved configuration
legal-md config
```

## Config file locations

### Global (user-wide)

`~/.config/legal-md/config.yaml`

Applied to every invocation regardless of working directory. Useful for personal
preferences like locale, log level, or preferred PDF connector.

### Project (per-directory)

The nearest file wins: the current directory first, then its parents up to the
home directory. In each directory, the first match of this list (`package.json`
counts only with a `legalmd` key):

| File                | Format        | Parents too |
| ------------------- | ------------- | ----------- |
| `package.json`      | `legalmd` key | yes         |
| `.legalmdrc`        | JSON or YAML  | yes         |
| `.legalmdrc.yaml`   | YAML          | yes         |
| `.legalmdrc.json`   | JSON          | yes         |
| `legalmd.config.js` | JS            | no          |
| `legalmd.config.ts` | TypeScript    | no          |

`legalmd.config.ts` needs the `typescript` package next to legal-md
(`npm install typescript`, with `-g` for a global legal-md). Without it the file is
an error.

A configuration file that cannot be read, or with an invalid value, is an error
(exit code 2).

`legal-md config set <key> <value>` writes the file in effect. It rejects keys
that are not listed below and values that are not valid.

## All configuration options

### `paths`

Directory paths used during processing. Relative paths are resolved from the
current working directory, or from the file when it was found in a parent
directory. `.` is always the current directory.

```yaml
paths:
  images: src/assets/images # images referenced in documents
  styles: src/styles # CSS files for HTML/PDF output
  input: input # default input directory
  output: output # default output directory
  archive: processed # destination when --archive-source is used
  imports: # other directories a document may reach (a list)
    - ../shared-clauses
```

| Key             | Type            | Default       | Description                                                                                                                     |
| --------------- | --------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `paths.images`  | `string` (path) | `.`           | Directory for images                                                                                                            |
| `paths.styles`  | `string` (path) | `.`           | Directory for CSS files                                                                                                         |
| `paths.input`   | `string` (path) | `.`           | Directory where relative input paths are looked up (see below)                                                                  |
| `paths.output`  | `string` (path) | `.`           | Default output directory                                                                                                        |
| `paths.archive` | `string` (path) | `./processed` | Archive destination                                                                                                             |
| `paths.imports` | list of paths   | empty         | Other directories a document may reach, relative to the file; `--import-root` adds to it ([Security](../reference/security.md)) |

A relative input path is looked up inside `paths.input`, whatever it contains. With
`paths.input: in`, the file `in/c.md` is read as `c.md`, and `in/c.md` as written from the
current directory is not found. An absolute path is used as it is.

```bash
legal-md c.md --html     # reads in/c.md
legal-md in/c.md --html  # looks for in/in/c.md: file not found, exit 3
```

The error says where it looked: `relative inputs are looked up in paths.input`.

### `logging`

Controls log verbosity during processing.

```yaml
logging:
  level: warn
  debug: false
```

| Key             | Type            | Values                        | Default | Description                  |
| --------------- | --------------- | ----------------------------- | ------- | ---------------------------- |
| `logging.level` | `string` (enum) | `error` `warn` `info` `debug` | `warn`  | Minimum log level to display |
| `logging.debug` | `boolean`       | `true` `false`                | `false` | Enable verbose debug output  |

`logging.level` controls the minimum severity shown. Every message goes to
stderr, so `--stdout` output stays clean. Warnings are shown by default; the
level is read each time a message is written, so `LOG_LEVEL` and config values
always apply. Setting `debug`, or the level `debug`, shows all
messages including internal pipeline steps.

### `processing`

Controls how documents are processed.

```yaml
processing:
  highlight: false
  enableFieldTracking: false
  astFieldTracking: true
  logicBranchHighlighting: true
  locale: es-ES
```

| Key                                  | Type              | Values         | Default | Description                                                                                 |
| ------------------------------------ | ----------------- | -------------- | ------- | ------------------------------------------------------------------------------------------- |
| `processing.highlight`               | `boolean`         | `true` `false` | `false` | Also write the HIGHLIGHT variant of HTML/PDF/DOCX (`--no-highlight` turns it off for a run) |
| `processing.enableFieldTracking`     | `boolean`         | `true` `false` | `false` | Add tracking spans in markdown output                                                       |
| `processing.astFieldTracking`        | `boolean`         | `true` `false` | `true`  | See [Field Tracking](../processing/field-tracking.md#options)                               |
| `processing.logicBranchHighlighting` | `boolean`         | `true` `false` | `true`  | See [Field Tracking](../processing/field-tracking.md#options)                               |
| `processing.bracketedAsPending`      | `boolean`         | `true` `false` | `false` | Count values such as `[To be defined]` as unresolved                                        |
| `processing.locale`                  | `string` (BCP 47) | -              | `en`    | Language of amounts, dates and ordinals                                                     |

#### `processing.locale`

Accepts a [BCP 47 language tag](https://www.ietf.org/rfc/bcp/bcp47.txt). This
sets the language of the month names (`MMMM`, `MMM`) and of the ordinals, and how
`formatCurrency`, `formatDollar`, `formatEuro` and `formatPound` write an amount.
`formatInteger` and `formatPercent` always write `1,234,567` and `15.00%`, and
`dddd`, `ddd` and `Do` are always English. What a locale prints, for the date
2026-03-02 and the amount 1234567.89:

| `locale` | `formatCurrency amount "EUR"` | `formatDate date "long"` | `formatDate date "D MMMM YYYY"` | `ordinal 2` |
| -------- | ----------------------------- | ------------------------ | ------------------------------- | ----------- |
| `es-ES`  | 1.234.567,89 €                | marzo 2, 2026            | 2 marzo 2026                    | 2.º         |
| `en-US`  | 1,234,567.89 €                | March 2, 2026            | 2 March 2026                    | 2nd         |
| `fr-FR`  | 1 234 567,89 €                | mars 2, 2026             | 2 mars 2026                     | 2e          |
| `de-DE`  | 1.234.567,89 €                | März 2, 2026             | 2 März 2026                     | 2.          |
| `pt-BR`  | € 1.234.567,89                | março 2, 2026            | 2 março 2026                    | 2.º         |

French groups the digits with a narrow no-break space. The order of the words
of `long` is always month, day, year.

If not set, amounts, dates and ordinals are in English. The language of the
machine (`LC_ALL`, `LANG`) and of the browser is never used. The `locale` of a
document wins over this one. A tag that is not one, or of a language there is no
data for, is an error in the configuration. In a document it is a warning and
the output is in English.

### `pdf`

Controls PDF generation behavior.

```yaml
pdf:
  connector: auto
  format: A4
  margin:
    top: 1in
    bottom: 1in
    left: 1in
    right: 1in
```

| Key                 | Type              | Values                                          | Default | Description           |
| ------------------- | ----------------- | ----------------------------------------------- | ------- | --------------------- |
| `pdf.connector`     | `string` (enum)   | `auto` `puppeteer` `system-chrome` `weasyprint` | `auto`  | PDF rendering backend |
| `pdf.format`        | `string` (enum)   | `A4` `Letter`                                   | `A4`    | Page size, PDF/DOCX   |
| `pdf.margin.top`    | `string` (length) | -                                               | `1in`   | Top margin            |
| `pdf.margin.bottom` | `string` (length) | -                                               | `1in`   | Bottom margin         |
| `pdf.margin.left`   | `string` (length) | -                                               | `1in`   | Left margin           |
| `pdf.margin.right`  | `string` (length) | -                                               | `1in`   | Right margin          |

#### `pdf.connector`

| Value           | Requires                   | Notes                                                                                                                            |
| --------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `auto`          | -                          | Tries connectors in order: puppeteer, system-chrome, weasyprint                                                                  |
| `puppeteer`     | A Chrome                   | `puppeteer-core` comes with the package; it runs the system Chrome or the one in Puppeteer's cache and never downloads a browser |
| `system-chrome` | Chrome/Chromium installed  | Uses the system browser, no extra install                                                                                        |
| `weasyprint`    | `weasyprint` CLI installed | Python-based, best CSS support                                                                                                   |

#### `pdf.margin` units

A margin is `0` or a positive number followed by its unit, with no space:
`in` (inches), `cm`, `mm`, `px` or `pt`. Anything else (`5`, `10em`, `-1in`) is
an error, in a configuration file and in `config set`.

```yaml
pdf:
  margin:
    top: 2.5cm
    bottom: 2.5cm
    left: 3cm
    right: 2cm
```

### `ui`

| Key         | Type     | Values                     | Default | Description                                       |
| ----------- | -------- | -------------------------- | ------- | ------------------------------------------------- |
| `ui.format` | `string` | `auto` `pdf` `docx` `html` | `auto`  | Format of `legal-md ui` when nothing asks for one |

Only `legal-md ui` reads it: `legal-md doc.md` without a format still writes Markdown. `auto` is PDF
when a PDF can be made (a browser or WeasyPrint is found) and DOCX otherwise; the summary of the UI
says which, and the command it shows has the flag.

## Environment variable overrides

Environment variables take precedence over config files. Useful for CI/CD or
temporary overrides without modifying config files.

| Variable                 | Config key      | Values                                          |
| ------------------------ | --------------- | ----------------------------------------------- |
| `LOG_LEVEL`              | `logging.level` | `error` `warn` `info` `debug`                   |
| `DEBUG`                  | `logging.debug` | `true` `1`                                      |
| `IMAGES_DIR`             | `paths.images`  | any path                                        |
| `STYLES_DIR`             | `paths.styles`  | any path                                        |
| `DEFAULT_INPUT_DIR`      | `paths.input`   | any path                                        |
| `DEFAULT_OUTPUT_DIR`     | `paths.output`  | any path                                        |
| `ARCHIVE_DIR`            | `paths.archive` | any path                                        |
| `LEGAL_MD_PDF_CONNECTOR` | `pdf.connector` | `auto` `puppeteer` `system-chrome` `weasyprint` |

```bash
# Example: run with debug output without changing config files
LOG_LEVEL=debug legal-md input.md output.md

# Example: override PDF connector in CI
LEGAL_MD_PDF_CONNECTOR=system-chrome legal-md input.md --pdf
```

## Full example

```yaml
# ~/.config/legal-md/config.yaml  (global)
# or .legalmdrc.yaml              (project)

paths:
  input: docs/source
  output: docs/output
  styles: assets/css
  archive: docs/archive

logging:
  level: warn
  debug: false

processing:
  locale: es-ES
  highlight: false
  enableFieldTracking: false
  astFieldTracking: true
  logicBranchHighlighting: true

pdf:
  connector: system-chrome
  format: A4
  margin:
    top: 2.5cm
    bottom: 2.5cm
    left: 3cm
    right: 2cm
```

## See also

- [`legal-md config`](../cli_reference.md) - inspect effective resolved
  configuration
- [`legal-md init`](../cli_reference.md) - scaffold a config file interactively
- [CLI Reference](../cli_reference.md) - all CLI flags
