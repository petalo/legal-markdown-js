#!/usr/bin/env node

/**
 * Unified entry point for legal-md distribution binary.
 *
 * Routes to subcommands when called with a known first argument,
 * otherwise delegates to the standard CLI.
 *
 * Usage:
 *   legal-md [options] [input] [output]  - standard processing CLI
 *   legal-md ui [document]               - review a run in the terminal and generate it
 *   legal-md playground                  - local web playground
 *   legal-md install-browser             - download Chrome for PDF output
 */

const [, , rawFirstArg] = process.argv;
const firstArg = rawFirstArg?.startsWith('--') ? rawFirstArg.slice(2) : rawFirstArg;

export {};

if (firstArg === 'ui') {
  const { runUi } = await import('./ui/index.js');
  process.exitCode = await runUi(process.argv.slice(3));
} else if (firstArg === 'playground') {
  process.argv.splice(2, 1);
  const { main } = await import('./playground/index.js');
  await main('legal-md playground');
} else if (firstArg === 'install-browser') {
  const { runInstallBrowser } = await import('./install-browser.js');
  process.exitCode = await runInstallBrowser(process.argv.slice(3));
} else {
  await import('./index.js');
}
