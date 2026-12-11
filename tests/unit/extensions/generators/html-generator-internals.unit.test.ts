/**
 * @fileoverview Unit tests for HtmlGenerator private/internal methods
 *
 * Tests the internal helper methods exported for testing:
 * - applyDomTransformations: applies cheerio-based DOM changes
 * - buildHtmlDocument: assembles a complete HTML5 document
 */

import * as cheerio from 'cheerio';
import * as fs from 'fs/promises';
import { vi } from 'vitest';
import { applyDomTransformations } from '../../../../src/core/pipeline/html-body.js';
import { getDefaultCss } from '../../../../src/utils/package-resources.js';
import {
  _buildHtmlDocument,
} from '../../../../src/extensions/generators/html-generator';

vi.mock('fs/promises');
vi.mock('../../../../src/utils/logger', () => ({
  logger: { debug: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const mockedFs = fs as vi.Mocked<typeof fs>;

describe('HtmlGenerator internals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ---------------------------------------------------------------------------
  // applyDomTransformations
  // ---------------------------------------------------------------------------
  describe('applyDomTransformations', () => {
    it('should add no-break class to short lists (< 5 items)', () => {
      const $ = cheerio.load('<ul><li>A</li><li>B</li></ul>');
      applyDomTransformations($);
      expect($('ul').hasClass('no-break')).toBe(true);
    });

    it('should NOT add no-break class to lists with 5 or more items', () => {
      const items = Array.from({ length: 5 }, (_, i) => `<li>${i}</li>`).join('');
      const $ = cheerio.load(`<ul>${items}</ul>`);
      applyDomTransformations($);
      expect($('ul').hasClass('no-break')).toBe(false);
    });

    it('should wrap tables in a responsive div', () => {
      const $ = cheerio.load('<table><tr><td>Cell</td></tr></table>');
      applyDomTransformations($);
      expect($('div.table-responsive').length).toBe(1);
      expect($('div.table-responsive > table').length).toBe(1);
    });

    it('should NOT double-wrap tables already in a responsive div', () => {
      const $ = cheerio.load(
        '<div class="table-responsive"><table><tr><td>Cell</td></tr></table></div>'
      );
      applyDomTransformations($);
      expect($('div.table-responsive').length).toBe(1);
    });

    it('should add empty alt attribute to images without alt', () => {
      const $ = cheerio.load('<img src="photo.jpg">');
      applyDomTransformations($);
      expect($('img').attr('alt')).toBe('');
    });

    it('should not overwrite existing alt attributes', () => {
      const $ = cheerio.load('<img src="photo.jpg" alt="A photo">');
      applyDomTransformations($);
      expect($('img').attr('alt')).toBe('A photo');
    });

    it('should unwrap a single <p> child inside <li>', () => {
      const $ = cheerio.load('<ul><li><p>Text</p></li></ul>');
      applyDomTransformations($);
      // The li should contain text directly, not wrapped in p
      expect($('li').html()).toBe('Text');
      expect($('li > p').length).toBe(0);
    });

    it('should add page-break-before class to .page-break elements', () => {
      const $ = cheerio.load('<div class="page-break"></div>');
      applyDomTransformations($);
      expect($('.page-break').hasClass('page-break-before')).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // buildHtmlDocument
  // ---------------------------------------------------------------------------
  describe('buildHtmlDocument', () => {
    beforeEach(() => {
      // Mock loadCss (called via fs.readFile) to return empty string by default
      mockedFs.readFile.mockResolvedValue('');
    });

    it('should produce a valid HTML5 document structure', async () => {
      const result = await _buildHtmlDocument({
        body: '<p>Hello</p>',
        css: '',
        title: 'Test Doc',
        useDefaultCss: false,
      });
      expect(result).toContain('<!DOCTYPE html>');
      expect(result).toContain('<html lang="en">');
      expect(result).toContain('<head>');
      expect(result).toContain('</head>');
      expect(result).toContain('<body>');
      expect(result).toContain('</body>');
      expect(result).toContain('</html>');
    });

    it('should include the title in the head', async () => {
      const result = await _buildHtmlDocument({
        body: '',
        css: '',
        title: 'My Legal Doc',
        useDefaultCss: false,
      });
      expect(result).toContain('<title>My Legal Doc</title>');
    });

    it('should embed custom CSS in a style tag', async () => {
      const result = await _buildHtmlDocument({
        body: '',
        css: 'body { color: navy; }',
        title: 'Doc',
        useDefaultCss: false,
      });
      expect(result).toContain('body { color: navy; }');
      expect(result).toContain('<style>');
    });

    it('should include closed-list metadata as meta tags and drop the rest', async () => {
      const result = await _buildHtmlDocument({
        body: '',
        css: '',
        title: 'Doc',
        metadata: { author: 'Alice', version: 2, draft: true, keywords: 'a, b' },
        useDefaultCss: false,
      });
      expect(result).toContain('<meta name="author" content="Alice">');
      expect(result).toContain('<meta name="keywords" content="a, b">');
      expect(result).not.toContain('name="version"');
      expect(result).not.toContain('name="draft"');
    });

    it('should skip object and array metadata values', async () => {
      const result = await _buildHtmlDocument({
        body: '',
        css: '',
        title: 'Doc',
        metadata: {
          author: 'Bob',
          nested: { key: 'val' },
          tags: ['a', 'b'],
        },
        useDefaultCss: false,
      });
      expect(result).toContain('<meta name="author" content="Bob">');
      expect(result).not.toContain('nested');
      expect(result).not.toContain('tags');
    });

    it('should embed the packaged default CSS when useDefaultCss is true', async () => {
      const result = await _buildHtmlDocument({
        body: '',
        css: '',
        title: 'Doc',
        useDefaultCss: true,
      });
      expect(result).toContain(getDefaultCss());
      // The default stylesheet comes from the package, never from the filesystem.
      expect(mockedFs.readFile).not.toHaveBeenCalled();
    });

    it('should include body content', async () => {
      const result = await _buildHtmlDocument({
        body: '<h1>Contract</h1><p>Terms here.</p>',
        css: '',
        title: 'Doc',
        useDefaultCss: false,
      });
      expect(result).toContain('<h1>Contract</h1><p>Terms here.</p>');
    });
  });
});
