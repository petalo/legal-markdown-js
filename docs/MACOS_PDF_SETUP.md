# macOS PDF Setup

PDF output needs a browser (or WeasyPrint). Installing legal-markdown-js does not
download one, and making a PDF never does: you choose how to get one. This page
is the setup for macOS; the options and the behavior of each PDF backend are in
[PDF Generation](output/pdf-generation.md).

## Which Chrome is used

| Connector       | Looks for                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `puppeteer`     | `/Applications/Google Chrome.app` or `Chromium.app` (also under `~/Applications`), then the Chrome in Puppeteer's cache |
| `system-chrome` | Google Chrome, Chromium, Microsoft Edge, Brave Browser or Arc, in `/Applications`                                       |

With the default `--pdf-connector auto`, the `puppeteer` connector is tried first,
then `system-chrome`, then `weasyprint`.

## Set up

Pick one of these, in order of effort.

### 1. You have Chrome, Edge, Brave or Arc

Nothing to install:

```bash
legal-md contract.md --pdf --pdf-connector system-chrome
```

To make it the default, put it in `.legalmdrc.yaml`:

```yaml
pdf:
  connector: system-chrome
```

### 2. Download Chrome for Puppeteer

```bash
legal-md install-browser
```

This is the only command that downloads a browser. It puts Chrome in the cache
Puppeteer reads: `PUPPETEER_CACHE_DIR`, by default `~/.cache/puppeteer-global`. It
needs the `puppeteer-core` package, which is installed with legal-markdown-js unless
you installed it with optional dependencies turned off:

```bash
npm install puppeteer-core
```

### 3. WeasyPrint

```bash
brew install weasyprint
legal-md contract.md --pdf --pdf-connector weasyprint
```

## Troubleshooting

**`No browser was found to generate the PDF`.** The `puppeteer` connector found no
Chrome. Use option 1 or 2 above.

**`Failed to launch Chrome/Chromium for PDF generation`.**

- If the Chrome you use was built for Intel on an Apple Silicon Mac, install
  Rosetta 2: `softwareupdate --install-rosetta`.
- If Chrome says its sandbox cannot start, run with `--no-sandbox`, or set
  `LEGAL_MD_NO_SANDBOX=1`. This turns off a security layer of the browser: do it
  only for documents you trust.
- Check that the browser opens at all.

**See what happened.** `--debug` prints the stack trace of an error:

```bash
legal-md contract.md --pdf --debug
```

**See which settings are in use.** `legal-md config show` lists them, with the
configuration files it read.

## Support

If none of this works, open an issue at
<https://github.com/petalo/legal-markdown-js/issues> and include:

- Your macOS version and whether it is Apple Silicon or Intel
- `node --version` (legal-markdown-js needs Node 24 or newer)
- The exact error message
- The command you ran
