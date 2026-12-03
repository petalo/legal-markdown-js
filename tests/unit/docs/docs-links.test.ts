/**
 * Docs test (T63): the internal links of the documentation point somewhere.
 *
 * Every relative link of the pages of docs/ (docs/archive/ and docs/audits/
 * are history and stay as they were written; docs/api/ is generated), of
 * README.md, llms.txt and of every Markdown file of examples/ must name a
 * file or directory that exists. When the link has a `#fragment` and the
 * target is a Markdown file, the fragment must be one of its headings (or an
 * `id`/`name` it declares). Absolute URLs, `mailto:` links, and anything inside
 * a code fence or an inline code span are not checked.
 *
 * The README of an example also lists its files (`- **file.md** - what it is`).
 * Each one must exist next to the README, unless it is an output (its name has
 * `output` in it: those are generated and ignored by git) or a pattern.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../../..');

function markdownFiles(dir: string, skip: (rel: string) => boolean): string[] {
  const found: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (skip(rel)) continue;
    if (statSync(join(ROOT, rel)).isDirectory()) found.push(...markdownFiles(rel, skip));
    else if (name.endsWith('.md')) found.push(rel);
  }
  return found;
}

const PAGES = [
  ...markdownFiles(
    'docs',
    rel => rel === 'docs/archive' || rel === 'docs/audits' || rel === 'docs/api'
  ),
  ...markdownFiles('examples', () => false),
  'README.md',
  'llms.txt',
].sort();

/** The text of a page without its code fences and inline code */
function prose(text: string, keepInlineCode = false): string {
  const lines: string[] = [];
  let fence: string | null = null;
  for (const line of text.split('\n')) {
    const m = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence === null && m) fence = m[1];
    else if (fence !== null && m && m[1][0] === fence[0] && m[1].length >= fence.length)
      fence = null;
    else if (fence !== null) lines.push('');
    else lines.push(keepInlineCode ? line : line.replace(/`[^`\n]*`/g, '``'));
  }
  return lines.join('\n');
}

interface Link {
  line: number;
  target: string;
}

function linksOf(text: string): Link[] {
  const found: Link[] = [];
  prose(text)
    .split('\n')
    .forEach((line, i) => {
      // [text](target) and ![alt](target), with an optional "title"
      for (const m of line.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
        found.push({ line: i + 1, target: m[1] });
      }
      // [label]: target
      const ref = /^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s+"[^"]*")?\s*$/.exec(line);
      if (ref) found.push({ line: i + 1, target: ref[1] });
      // <a href="..."> and <img src="...">
      for (const m of line.matchAll(/\b(?:href|src)=["']([^"']+)["']/g)) {
        found.push({ line: i + 1, target: m[1] });
      }
    });
  return found;
}

/** The anchors that GitHub makes for the headings of a Markdown page */
function anchorsOf(text: string): Set<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  for (const line of prose(text, true).split('\n')) {
    const heading = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      const slug = heading[1]
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/<[^>]+>/g, '')
        .replace(/[*_`~]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, '')
        .replace(/\s/g, '-');
      const count = seen.get(slug) ?? 0;
      seen.set(slug, count + 1);
      anchors.add(count === 0 ? slug : `${slug}-${count}`);
    }
    for (const m of line.matchAll(/\b(?:id|name)=["']([^"']+)["']/g)) anchors.add(m[1]);
  }
  return anchors;
}

describe('docs: internal links', () => {
  it('checks the pages that carry the links', () => {
    expect(PAGES).toEqual(
      expect.arrayContaining(['README.md', 'docs/README.md', 'docs/cli_reference.md'])
    );
    expect(PAGES.some(page => page.startsWith('examples/'))).toBe(true);
    expect(PAGES.filter(page => /^docs\/(archive|audits|api)\//.test(page))).toEqual([]);
  });

  it('every relative link names a file, a directory or a heading that exists', () => {
    const broken: string[] = [];
    let checked = 0;
    for (const page of PAGES) {
      const text = readFileSync(join(ROOT, page), 'utf8');
      for (const { line, target } of linksOf(text)) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')) continue;
        const [pathPart, fragmentPart] = target.split('#');
        const fragment = fragmentPart ? decodeURIComponent(fragmentPart) : '';
        const file = pathPart
          ? resolve(ROOT, dirname(page), decodeURIComponent(pathPart.split('?')[0]))
          : join(ROOT, page);
        checked++;
        if (!existsSync(file)) {
          broken.push(`${page}:${line} ${target} (no such file)`);
        } else if (fragment && file.endsWith('.md') && statSync(file).isFile()) {
          if (!anchorsOf(readFileSync(file, 'utf8')).has(fragment.toLowerCase())) {
            broken.push(`${page}:${line} ${target} (no such heading in ${relative(ROOT, file)})`);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(broken).toEqual([]);
  });
});

describe('examples: the files that a README lists exist', () => {
  const readmes = PAGES.filter(
    page => /^examples\/.+\/README\.md$/.test(page) && !page.startsWith('examples/templates/')
  );

  it('checks the READMEs of the examples', () => {
    expect(readmes.length).toBeGreaterThan(15);
  });

  it('names no file that is not there', () => {
    const missing: string[] = [];
    for (const page of readmes) {
      readFileSync(join(ROOT, page), 'utf8')
        .split('\n')
        .forEach((line, i) => {
          for (const m of line.matchAll(/^- \*\*([^*\s]+\.[a-z]{2,4})\*\*/g)) {
            const name = m[1];
            if (name.includes('output') || name.includes('*')) continue;
            if (!existsSync(resolve(ROOT, dirname(page), name))) {
              missing.push(`${page}:${i + 1} ${name}`);
            }
          }
        });
    }
    expect(missing).toEqual([]);
  });
});
