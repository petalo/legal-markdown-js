import { describe, expect, it } from 'vitest';
import {
  asHtml,
  asMarkdown,
  asPlainText,
  isHtml,
  isMarkdown,
  toHtml,
  toMarkdown,
} from '../../../src/types/content-formats.js';

describe('content format detection', () => {
  it.each([
    '<!DOCTYPE html><html><body>x</body></html>',
    '<html lang="en"><body>x</body></html>',
    '<HEAD><title>t</title></HEAD>',
    'text before <body class="a">',
  ])('detects a complete HTML document: %s', content => {
    expect(isHtml(content)).toBe(true);
    expect(isMarkdown(content)).toBe(false);
  });

  it.each([
    '# Title\n\nParagraph',
    'Markdown with <span>inline</span> and <div>block</div> HTML',
    'The word body or head alone is not a tag',
    '',
  ])('treats Markdown with embedded HTML as Markdown: %j', content => {
    expect(isHtml(content)).toBe(false);
    expect(isMarkdown(content)).toBe(true);
  });
});

describe('content format conversion', () => {
  it('brands values without changing them', () => {
    expect(asMarkdown('# a')).toBe('# a');
    expect(asHtml('<html></html>')).toBe('<html></html>');
    expect(asPlainText('plain')).toBe('plain');
  });

  it('toMarkdown accepts Markdown and rejects HTML naming the source', () => {
    expect(toMarkdown('# ok')).toBe('# ok');
    expect(() => toMarkdown('<html><body>x</body></html>', 'generatePdf')).toThrow(
      /Expected Markdown content from generatePdf, but received HTML/
    );
    expect(() => toMarkdown('<html></html>')).toThrow(
      /Expected Markdown content, but received HTML/
    );
  });

  it('toHtml accepts HTML and rejects Markdown with a preview of the content', () => {
    expect(toHtml('<html></html>')).toBe('<html></html>');
    expect(() => toHtml('# heading', 'processor')).toThrow(
      /Expected HTML content from processor, but received non-HTML text.*# heading/s
    );
    expect(() => toHtml('# heading')).toThrow(/Expected HTML content, but received/);
  });

  it('limits the content preview in errors to 100 characters', () => {
    const long = 'x'.repeat(500);
    try {
      toHtml(long);
      throw new Error('should have thrown');
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain('x'.repeat(100));
      expect(message).not.toContain('x'.repeat(101));
    }
  });
});
