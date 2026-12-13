// Runs the unified entry point (subcommand router) from the TypeScript sources
// (see cli-source.mjs).
import { register } from 'tsx/esm/api';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

process.noDeprecation = true;
register();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
await import(path.join(root, 'src', 'cli', 'main.ts'));
