import {
  formatHtml,
  wrapHtmlDocument,
} from '@utils/html-format';

describe('html-format utilities', () => {
  describe('formatHtml', () => {
    it('formats HTML with consistent indentation', () => {
      const raw = '<div><p>Hello</p></div>';
      const formatted = formatHtml(raw);
      expect(formatted).toContain('  <p>');
    });
  });

  describe('wrapHtmlDocument', () => {
    it('produces a complete HTML5 document', () => {
      const doc = wrapHtmlDocument('<p>Body</p>', 'body { margin: 0; }', 'Test');
      expect(doc).toContain('<!DOCTYPE html>');
      expect(doc).toContain('<title>Test</title>');
      expect(doc).toContain('body { margin: 0; }');
      expect(doc).toContain('<p>Body</p>');
    });

    it('the stylesheet cannot close its element', () => {
      const doc = wrapHtmlDocument('', 'a::after { content: "</style><script>x</script>"; }', 'T');
      expect(doc.match(/<\/style>/g)).toHaveLength(1);
      expect(doc).toContain('<\\/style>');
    });

    it('escapes HTML in title', () => {
      const doc = wrapHtmlDocument('<p>B</p>', '', '<script>alert(1)</script>');
      expect(doc).not.toContain('<script>alert');
      expect(doc).toContain('&lt;script&gt;');
    });
  });
});
