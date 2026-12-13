/**
 * @fileoverview T68: the stylesheets of the package neither hide nor add content,
 * and leave the page to the options of a PDF.
 */
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe.each(['default.css', 'highlight.css'])('%s', name => {
  const css = readFileSync(path.join(__dirname, '../../../../src/styles', name), 'utf8').replace(
    /\/\*[^]*?\*\//g,
    ''
  );

  it('has no page rule', () => expect(css).not.toContain('@page'));

  it('does not hide or add content', () => {
    expect(css).not.toMatch(/display:\s*none|(?<![-\w])content:|visibility:|::?(?:before|after)/);
  });
});

describe('default.css and the page breaks of a legal document', () => {
  const css = readFileSync(
    path.join(__dirname, '../../../../src/styles/default.css'),
    'utf8'
  ).replace(/\/\*[^]*?\*\//g, '');
  const rule = (selector: string) => {
    const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selectors]) =>
      selectors.split(',').some(s => s.trim() === selector)
    );
    return blocks.map(([, , body]) => body).join(';');
  };

  it('keeps a heading the author writes and a level 1 header with what follows', () => {
    for (const selector of ['h1', 'h2', 'h3', '.legal-header-level-1']) {
      expect(rule(selector), selector).toMatch(/(?:^|[;\s])break-after:\s*avoid/);
    }
  });

  it('lets the page break after a clause of level 2 and below, and inside it', () => {
    for (let level = 2; level <= 9; level += 1) {
      const body = rule(`.legal-header-level-${level}`);
      expect(body, `level ${level}`).toMatch(/(?:^|[;\s])break-after:\s*auto/);
      expect(body, `level ${level}`).toMatch(/page-break-after:\s*auto/);
      expect(body, `level ${level}`).toMatch(/(?:^|[;\s])break-inside:\s*auto/);
    }
  });

  it('lets a paragraph break, with no lone line at either end', () => {
    expect(rule('p')).not.toMatch(/break-inside:\s*avoid/);
    expect(rule('p')).toMatch(/orphans:\s*3/);
    expect(rule('p')).toMatch(/widows:\s*3/);
  });
});
