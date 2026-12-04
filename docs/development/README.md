# Development Documentation

Developer documentation for legal-markdown-js. The contribution rules are in
[CONTRIBUTING.md](../../CONTRIBUTING.md) at the root of the repository. The
other pages on this list add detail; each fact is stated on one of them.

## Start here

1. [CONTRIBUTING.md](../../CONTRIBUTING.md): requirements, set-up, the checks to
   run before a pull request, commits and pull requests.
2. [development-guide.md](development-guide.md): running from source, generated
   sources, environment variables, CI jobs and troubleshooting.
3. [development-guidelines.md](development-guidelines.md): code standards.

## Reference

| Page                                         | What it covers                                                             |
| -------------------------------------------- | -------------------------------------------------------------------------- |
| [testing-guide.md](testing-guide.md)         | The test layers, the commands, the docs tests and how to add a test        |
| [scripts-reference.md](scripts-reference.md) | Every script in `package.json`, grouped                                    |
| [bundling.md](bundling.md)                   | The npm package, the browser bundle, the playground and the macOS binaries |
| [releasing.md](releasing.md)                 | The release workflow, how to check a release, and the steps done by hand   |

The golden fixtures, which decide whether an output change is a bug, are
described in [tests/golden/README.md](../../tests/golden/README.md).

The design of the pipeline is in [docs/architecture](../architecture/01_overview.md).
The security model is in [docs/reference/security.md](../reference/security.md).

## Quick reference

```sh
npm ci                          # install from the lock file
node scripts/ensure-generated.cjs
npm run cli -- --help           # the CLI from source
npm run typecheck && npm run lint && npm run format:check
npm test                        # the whole suite, once
npm run validate                # most of what CI checks, slower
```
