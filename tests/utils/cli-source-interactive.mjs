// Runs the interactive CLI from the TypeScript sources (see cli-source.mjs).
import { register } from 'tsx/esm/api';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// tsx registers its loader through module.register(), which Node 26 flags with
// DEP0205 on stderr and would break the tests that assert an empty stderr.
// Silencing deprecation warnings in this launcher is limited to tests.
process.noDeprecation = true;
register();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
await import(path.join(root, 'src', 'cli', 'interactive', 'index.ts'));
