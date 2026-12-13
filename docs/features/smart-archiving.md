# Smart Archiving

`--archive-source` **moves** the source file out of its place, into an archive directory, after
processing it. The next run will not find it there. A loop over `templates/*.md` empties the
directory.

```bash
legal-md contract.md out/contract.html --html --archive-source
```

```text
[ok] Source file moved to: /work/processed/contract.ORIGINAL.md
[ok] Processed copy archived to: /work/processed/contract.PROCESSED.md
```

## Where it goes

- The directory you give: `--archive-source old`, relative to the directory where you run the command.
- Without a name: `paths.archive` of the configuration (the environment variable `ARCHIVE_DIR` sets
  it), or `./processed`.
- The directory is created if it does not exist.
- It cannot be the directory of the source. The command stops with exit code 2 before it writes anything.
- There must be a source file: with `--stdin` the option is an error (exit code 2).

## What goes there

| The text after processing is... | The archive holds                                                                   |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| different from the source       | `name.ORIGINAL.md` (the source, moved) and `name.PROCESSED.md` (the processed text) |
| the same as the source          | `name.md` (the source, moved)                                                       |

The comparison is of the text, and the frontmatter is not part of the processed text: a
document with frontmatter and no template is archived as an original and a processed copy.

A name that is taken gets a number: `name.ORIGINAL_1.md`, `name.PROCESSED_1.md`, `name_1.md`. Nothing
in the archive is overwritten.

Only the source and its processed copy go to the archive. The outputs of the run (PDF, HTML, DOCX,
metadata) go where they always do ([output files](../output/README.md)).

## Scenarios

### Scenario 1: a document with frontmatter

```markdown
---
title: Legal Notice
client: Acme Corp
date: 2024-01-01
---

# Legal Notice

This is a static legal notice.
```

```bash
$ legal-md legal-notice.md --archive-source ./archive
$ ls archive
legal-notice.ORIGINAL.md
legal-notice.PROCESSED.md
```

A document with no frontmatter that processing leaves as it was is archived as one file,
`archive/legal-notice.md`.

### Scenario 2: the same name again

Archiving a second `legal-notice.md` never overwrites the first:

```bash
$ legal-md legal-notice.md --archive-source ./archive
$ ls archive
legal-notice.ORIGINAL.md
legal-notice.ORIGINAL_1.md
legal-notice.PROCESSED.md
legal-notice.PROCESSED_1.md
```

## Examples

```bash
legal-md contract.md out.html --html --archive-source
legal-md contract.md out.html --html --archive-source old-contracts
ARCHIVE_DIR=/var/archive legal-md contract.md out.html --html --archive-source
```

## See also

- [CLI reference](../cli_reference.md)
- [Force commands](force-commands.md)
