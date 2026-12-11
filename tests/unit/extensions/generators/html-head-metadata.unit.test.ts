/**
 * F25 / C16: only a closed list of frontmatter keys reaches the HTML <head>,
 * and every value is escaped.
 */
import { describe, expect, it } from 'vitest';
import { generateHtml } from '../../../../src/index.js';

const head = (html: string) => html.slice(0, html.indexOf('</head>'));

describe('HTML head metadata (F25)', () => {
  it('does not publish frontmatter keys outside the closed list', async () => {
    const html = await generateHtml(
      '---\ntitle: T\ninternal_note: secret-do-not-publish\nversion: 3\n---\n\n# Hi\n'
    );

    expect(html).not.toContain('internal_note');
    expect(html).not.toContain('secret-do-not-publish');
    expect(head(html)).not.toContain('name="version"');
  });

  it('escapes quotes and angle brackets so no script element reaches the head', async () => {
    const html = await generateHtml(
      "---\nauthor: '\"><script>window.Y=1</script>'\ndescription: 'a \"q\" & <b>'\n---\n\n# Hi\n"
    );

    expect(head(html)).not.toContain('<script');
    expect(html).not.toContain('<script>window.Y=1</script>');
    expect(head(html)).toContain(
      '<meta name="author" content="&quot;&gt;&lt;script&gt;window.Y=1&lt;/script&gt;">'
    );
    expect(head(html)).toContain(
      '<meta name="description" content="a &quot;q&quot; &amp; &lt;b&gt;">'
    );
  });

  it('escapes the title', async () => {
    const html = await generateHtml('# Hi\n', { title: '</title><script>window.Z=1</script>' });

    expect(head(html)).not.toContain('<script');
    expect(head(html)).toContain(
      '<title>&lt;/title&gt;&lt;script&gt;window.Z=1&lt;/script&gt;</title>'
    );
  });

  it('publishes title, author, description, date, lang and keywords', async () => {
    const html = await generateHtml(
      '---\ntitle: My Doc\nauthor: Ana\ndescription: D\ndate: 2025-03-04\nlang: es\nkeywords: a, b\n---\n\n# Hi\n'
    );

    expect(html).toContain('<html lang="es">');
    expect(html).toContain('<title>My Doc</title>');
    expect(html).toContain('<meta name="author" content="Ana">');
    expect(html).toContain('<meta name="description" content="D">');
    expect(html).toContain('<meta name="date" content="2025-03-04">');
    expect(html).toContain('<meta name="keywords" content="a, b">');
  });

  it('escapes the lang attribute', async () => {
    const html = await generateHtml("---\nlang: 'en\"><script>1</script>'\n---\n\n# Hi\n");

    expect(head(html)).not.toContain('<script');
  });
});
