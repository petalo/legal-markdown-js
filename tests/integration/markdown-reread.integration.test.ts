/**
 * T71: the Markdown that is written says, when it is read again, what the document
 * says, whatever mdast-util-to-markdown is installed (its range lets npm move it).
 * `scripts/verify-tarball.mjs` checks the same cases with the version npm installs.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as cheerio from 'cheerio';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { processLegalMarkdown } from '../../src/index';
import { renderHtmlBody } from '../../src/core/pipeline/html-body';
import { parseMarkdown } from '../../src/core/pipeline/markdown-syntax';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

const ROOT = path.resolve(import.meta.dirname, '../..');

async function reread(input: string, basePath = ROOT): Promise<[written: string, read: string]> {
  const { ast, content } = await processLegalMarkdown(input, { basePath, importRoots: [ROOT] });
  return [renderHtmlBody(ast), renderHtmlBody(parseMarkdown(content))];
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => void vi.restoreAllMocks());

const FRONTMATTER = '---\ne: a_b@e.com\nf: v_a_l\n---\n\n';

const CASES: [input: string, markdown: string][] = [
  // With underscores, the next four would be read as something else
  ['*Contact **legal@acme.com***', '*Contact **legal@acme.com***'],
  ['**Mail *{{e}}***', '**Mail *a_b@e.com***'],
  ['**Sign *here ____***', '**Sign *here ____***'],
  ['**bold *x_***', '**bold *x_***'],
  // And these, the same
  ['*Try: **en**, **it***', '*Try: **en**, **it***'],
  ['__a _b___', '**a *b***'],
  ['***a** b*', '***a** b*'],
  ['**a *b* c**', '**a *b* c**'],
  ['***a***', '***a***'],
  ['*See **https://acme.com/a_b***', '*See **https://acme.com/a_b***'],
  ['*See **www.acme.com***', '*See **www.acme.com***'],
  ['**Value *{{f}}***', '**Value *v_a_l***'],
  ['***Signature:** ________*', '***Signature:** ________*'],
  ['x*a*y, (*b*), "**c**".', 'x*a*y, (*b*), "**c**".'],
  ['~~a **b *c***~~', '~~a **b *c***~~'],
];

describe('nested emphasis', () => {
  it.each(CASES)('%s', async (input, markdown) => {
    const { content } = await processLegalMarkdown(FRONTMATTER + input);
    expect(content.trim()).toBe(markdown);
    const [written, read] = await reread(FRONTMATTER + input);
    // The address that a value prints is text, which whoever reads the Markdown makes a link
    const address = '<a href="mailto:a_b@e.com">a_b@e.com</a>';
    const expected = input.includes('{{e}}') ? written.replace('a_b@e.com', address) : written;
    expect(read.trim()).toBe(expected.trim());
  });

  it.each(['l. {}', '- {}', '> {}', '# {}', '| {} |\n| --- |\n| {} |'])(
    'is written only with asterisks, in %s',
    async place => {
      const marks = ['*', '_', '**', '__', '***', '___'];
      const texts = ['a', '(a)', '"a"', 'é'];
      const pieces = marks.flatMap(outer =>
        marks.flatMap(inner =>
          texts.flatMap(text => [
            `${outer}x ${inner}${text}${inner}${outer}`,
            `${outer}${inner}${text}${inner} x${outer}`,
            `${outer}${inner}${text}${inner}${outer}`,
            `${outer}${text}${outer}${inner}${text}${inner}`,
          ])
        )
      );
      for (const piece of pieces) {
        const { ast, content } = await processLegalMarkdown(place.replaceAll('{}', () => piece));
        // An underscore that the source left as text is in the text of the page
        const text = cheerio.load(renderHtmlBody(ast)).text();
        const count = (value: string): number => value.split('_').length;
        expect(count(content), `${piece} -> ${content}`).toBe(count(text));
      }
    }
  );

  it('by the CLI', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-reread-'));
    try {
      const body = CASES.map(([input]) => input).join('\n\n');
      fs.writeFileSync(path.join(dir, 'd.md'), FRONTMATTER + body);
      const { exitCode, stdout } = await runCli(['d.md', '--stdout'], { dir });
      expect(exitCode).toBe(0);
      expect(stdout).toContain(CASES.map(([, markdown]) => markdown).join('\n\n'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

const CORPUS = ['tests/golden/spec', 'tests/golden/snapshots', 'tests/fixtures', 'examples', 'docs']
  .flatMap(dir =>
    fs
      .readdirSync(path.join(ROOT, dir), { recursive: true, encoding: 'utf8' })
      .filter(file => file.endsWith('.md'))
      .map(file => path.join(dir, file))
  )
  .concat('README.md')
  .filter(file => !/^docs[\\/](audits|archive|api)[\\/]/.test(file))
  .sort();

/** The emphasis of a page, each with its text, and the targets of its links. */
function inline(html: string): { emphasis: string[]; links: string[] } {
  const $ = cheerio.load(html);
  return {
    emphasis: $('em, strong, del')
      .toArray()
      .map(node => `${node.tagName}: ${$(node).text().replace(/\s+/g, ' ')}`),
    links: $('a')
      .toArray()
      .map(node => $(node).attr('href') ?? ''),
  };
}

describe('every document of the repository, read again', () => {
  const errors: string[] = [];

  it.each(CORPUS)('%s', async file => {
    const input = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const pages = await reread(input, path.dirname(path.join(ROOT, file))).catch(() => {
      // Some are errors on purpose; the count below has them
      errors.push(file);
    });
    if (!pages) return;
    const [written, read] = pages.map(inline);
    expect(read.emphasis).toEqual(written.emphasis);
    // An address that a value prints is text, and whoever reads the Markdown makes it a link
    const missing = [...read.links];
    for (const link of written.links) {
      expect(missing).toContain(link);
      missing.splice(missing.indexOf(link), 1);
    }
    expect(missing.filter(link => !link.startsWith('mailto:'))).toEqual([]);
  });

  it('is most of them', () => {
    expect(CORPUS.length).toBeGreaterThan(200);
    expect(errors.length).toBeLessThan(CORPUS.length / 20);
  });
});
