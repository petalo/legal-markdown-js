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
