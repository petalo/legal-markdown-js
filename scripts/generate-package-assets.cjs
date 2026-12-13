#!/usr/bin/env node
/**
 * Generates src/generated/package-assets.ts (git-ignored): the default and
 * highlight stylesheets and the package version, as string constants.
 *
 * Embedding them as source means every runtime (tsc output, npm install,
 * `bun build --compile`) resolves them from the module itself, never from the
 * current working directory or a path next to the file.
 */
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const outputDir = path.join(rootDir, 'src', 'generated');
const outputPath = path.join(outputDir, 'package-assets.ts');

const read = rel => fs.readFileSync(path.join(rootDir, rel), 'utf8');
const pkg = JSON.parse(read('package.json'));
if (typeof pkg.version !== 'string' || !pkg.version) {
  throw new Error('package.json has no version');
}

const moduleSource = `/**
 * Generated from src/styles/*.css and package.json by scripts/generate-package-assets.cjs.
 * Do not edit manually.
 */
export const DEFAULT_CSS = ${JSON.stringify(read('src/styles/default.css'))};
export const HIGHLIGHT_CSS = ${JSON.stringify(read('src/styles/highlight.css'))};
export const PACKAGE_VERSION = ${JSON.stringify(pkg.version)};
`;

fs.mkdirSync(outputDir, { recursive: true });
// Only rewrite when the content changes, so mtimes stay stable.
if (!fs.existsSync(outputPath) || fs.readFileSync(outputPath, 'utf8') !== moduleSource) {
  fs.writeFileSync(outputPath, moduleSource, 'utf8');
}
