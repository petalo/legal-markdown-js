/**
 * F34: every documented entry point resolves to the subcommand router (or its own server) and
 * to a file the build produces; the README's first command names a bin that exists.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..', '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  name: string;
  bin: Record<string, string>;
  scripts: Record<string, string>;
};

function sourceOf(binTarget: string): string {
  // dist/cli/main.js is built from src/cli/main.ts
  return join(root, binTarget.replace(/^dist\//, 'src/').replace(/\.js$/, '.ts'));
}

describe('package bins', () => {
  it('routes legal-md through the subcommand router', () => {
    expect(pkg.bin['legal-md']).toBe('dist/cli/main.js');
    expect(existsSync(sourceOf(pkg.bin['legal-md']))).toBe(true);
  });

  it('has no bin for the UI, which is a subcommand', () => {
    expect(Object.keys(pkg.bin)).not.toContain('legal-md-ui');
    expect(Object.values(pkg.bin).join()).not.toContain('interactive');
  });

  it('serves the playground with the Node server, not a python script', () => {
    expect(pkg.bin['legal-md-playground']).toBe('dist/cli/playground/index.js');
    expect(existsSync(sourceOf(pkg.bin['legal-md-playground']))).toBe(true);
    expect(existsSync(join(root, 'scripts', 'web-serve.cjs'))).toBe(false);
    expect(JSON.stringify(pkg)).not.toContain('web-serve');
  });

  it('README first npx command runs a bin npx can pick', () => {
    const readme = readFileSync(join(root, 'README.md'), 'utf8');
    const first = /npx\s+(?:--[\w-]+\s+)*([\w@/.-]+)/.exec(readme)?.[1];
    // npx runs the bin named like the package, and the package must expose it.
    expect(first).toBe(pkg.name);
    expect(Object.keys(pkg.bin)).toContain(pkg.name);
  });
});
