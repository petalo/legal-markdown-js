/**
 * Issue #184: a cross-reference to a header whose format has `%l1`-`%l9` or `%a`/`%A`
 * prints those tokens as the header does, and `%a`/`%A` go on after the 26th item
 * (`aa`, `ab`; `AA`, `AB`), in Markdown, HTML and DOCX.
 *
 * With 4.3.0 the first test fails: `See Article 1, Section %l1.%l2, and (%a).`
 *
 * What other tests already check, and is not repeated here:
 * - `(%c)` past the 26th item, in Markdown: legal-headers.integration.test.ts ("letters
 *   after z"). Here `(%a) (%A)` together, and in HTML and DOCX.
 * - the text of a reference with `%l1.%n`, `%02n`, `%A` and `%R` formats, in HTML:
 *   cross-references.integration.test.ts ("with the formats").
 * - the numbering of `%l1`-`%l9` in the headers: golden 32-headers-format-level-refs.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as cheerio from 'cheerio';
import JSZip from 'jszip';
import { generateHtml, processLegalMarkdown } from '../../src/index';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-issue184-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

/** The document of the issue, with the keys at the start of the titles. */
const ISSUE = `---
level-one: 'Article %n'
level-two: 'Section %l1.%l2'
level-three: '(%a)'
---
l. |intro| Intro

ll. |scope| Scope

lll. |item| Item

See |intro|, |scope|, and |item|.
`;

/** 28 clauses numbered `(a) (A)`: the last two are past the alphabet. */
const MANY = `---\nlevel-one: '(%a) (%A)'\n---\n${Array.from(
  { length: 28 },
  (_, index) => `l. Clause ${index + 1}\n`
).join('\n')}`;

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

async function htmlBlocks(content: string): Promise<string[]> {
  const $ = cheerio.load(await generateHtml(content, { basePath: dir }));
  return $('h1,h2,h3,h4,h5,h6,p')
    .toArray()
    .map(element => oneLine($(element).text()));
}

async function docxText(content: string): Promise<string> {
  const { runCli } = await import('../unit/cli/helpers/run-cli-in-process.js');
  fs.writeFileSync(path.join(dir, 'a.md'), content);
  expect((await runCli(['a.md', '--docx'], { dir })).exitCode).toBe(0);
  const zip = await JSZip.loadAsync(fs.readFileSync(path.join(dir, 'a.docx')));
  const xml = await zip.file('word/document.xml')!.async('string');
  return xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]*>/g, '');
}

describe('issue 184: a reference prints the numbering that its header prints', () => {
  it('Markdown: %l1.%l2 and (%a) in the references', async () => {
    const { content, warnings, unresolvedFields } = await processLegalMarkdown(ISSUE, {});
    expect(content.trim()).toBe(
      [
        '# Article 1 Intro',
        '##   Section 1.1 Scope',
        '###     (a) Item',
        'See Article 1, Section 1.1, and (a).',
      ].join('\n\n')
    );
    expect(warnings).toEqual([]);
    expect(unresolvedFields).toEqual([]);
  });

  it('HTML: the same', async () => {
    expect(await htmlBlocks(ISSUE)).toEqual([
      'Article 1 Intro',
      'Section 1.1 Scope',
      '(a) Item',
      'See Article 1, Section 1.1, and (a).',
    ]);
  });

  it('DOCX: the same', async () => {
    const text = await docxText(ISSUE);
    expect(text).toContain('Article 1 Intro');
    expect(text).toContain('Section 1.1 Scope');
    expect(text).toContain('(a) Item');
    expect(text).toContain('See Article 1, Section 1.1, and (a).');
    expect(text).not.toMatch(/%l|%a|\|intro\|/);
  });

  it('28 clauses with (%a) (%A): the 27th and the 28th are (aa) (AA) and (ab) (AB)', async () => {
    const { content } = await processLegalMarkdown(MANY, {});
    const headers = content.trim().split('\n\n');
    expect(headers).toHaveLength(28);
    expect(headers.slice(24)).toEqual([
      '# (y) (Y) Clause 25',
      '# (z) (Z) Clause 26',
      '# (aa) (AA) Clause 27',
      '# (ab) (AB) Clause 28',
    ]);
    expect(content).not.toMatch(/\([{|]\)|\(\\/);
  });

  it('28 clauses cited from the text, in Markdown, HTML and DOCX', async () => {
    const keyed = MANY.replace('l. Clause 27', 'l. |c27| Clause 27').replace(
      'l. Clause 28',
      'l. |c28| Clause 28'
    );
    const document = `${keyed}\nSee |c27| and |c28|.\n`;
    const { content } = await processLegalMarkdown(document, {});
    expect(content.trim().split('\n\n').slice(-3)).toEqual([
      '# (aa) (AA) Clause 27',
      '# (ab) (AB) Clause 28',
      'See (aa) (AA) and (ab) (AB).',
    ]);
    const html = await htmlBlocks(document);
    expect(html.slice(-3)).toEqual([
      '(aa) (AA) Clause 27',
      '(ab) (AB) Clause 28',
      'See (aa) (AA) and (ab) (AB).',
    ]);
    const docx = await docxText(document);
    expect(docx).toContain('(aa) (AA) Clause 27');
    expect(docx).toContain('(ab) (AB) Clause 28');
    expect(docx).toContain('See (aa) (AA) and (ab) (AB).');
  });
});
