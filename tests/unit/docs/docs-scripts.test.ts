/**
 * Docs test (T63): the scripts that the documentation names exist.
 *
 * - Every `npm run <script>` of a page of docs/, of README.md, CONTRIBUTING.md,
 *   llms.txt and of the READMEs of examples/ is a script of package.json (a
 *   name that ends in `*` is a family and is skipped).
 * - Every `scripts/...` path named in code in those pages is a file of the
 *   repository.
 * - docs/development/scripts-reference.md, which says that it lists every script
 *   of package.json, lists each of them.
 *
 * docs/archive/ and docs/audits/ are history and are not checked.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../../..');
const SCRIPTS = new Set(
  Object.keys(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts)
);

function pages(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap(name => {
    const rel = `${dir}/${name}`;
    if (rel === 'docs/archive' || rel === 'docs/audits' || rel === 'docs/api') return [];
    if (statSync(join(ROOT, rel)).isDirectory()) return pages(rel);
    return name.endsWith('.md') ? [rel] : [];
  });
}

const PAGES = [...pages('docs'), ...pages('examples'), 'README.md', 'CONTRIBUTING.md', 'llms.txt'];

describe('docs: scripts', () => {
  it('every `npm run` names a script of package.json', () => {
    const unknown: string[] = [];
    for (const page of PAGES) {
      readFileSync(join(ROOT, page), 'utf8')
        .split('\n')
        .forEach((line, i) => {
          for (const m of line.matchAll(/npm run ([A-Za-z][\w:.-]*)(\*?)/g)) {
            if (m[2] === '*' || SCRIPTS.has(m[1])) continue;
            unknown.push(`${page}:${i + 1} npm run ${m[1]}`);
          }
        });
    }
    expect(PAGES.length).toBeGreaterThan(40);
    expect(unknown).toEqual([]);
  });

  it('every `scripts/` file named in code exists', () => {
    const missing: string[] = [];
    for (const page of PAGES) {
      readFileSync(join(ROOT, page), 'utf8')
        .split('\n')
        .forEach((line, i) => {
          for (const m of line.matchAll(/`(scripts\/[\w./-]+)`/g)) {
            if (!existsSync(join(ROOT, m[1]))) missing.push(`${page}:${i + 1} ${m[1]}`);
          }
        });
    }
    expect(missing).toEqual([]);
  });

  it('the scripts reference lists every script of package.json', () => {
    const text = readFileSync(join(ROOT, 'docs/development/scripts-reference.md'), 'utf8');
    const unlisted = [...SCRIPTS].filter(
      name =>
        !text.includes(`\`npm run ${name}\``) &&
        !text.includes(`\`npm ${name}\``) &&
        !text.includes(`\`${name}\``)
    );
    expect(unlisted).toEqual([]);
  });
});
