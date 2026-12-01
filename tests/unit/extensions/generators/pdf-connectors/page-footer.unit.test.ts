import { buildPageCss } from '../../../../../src/extensions/generators/pdf-connectors/page-footer';
import type { PdfOptions } from '../../../../../src/extensions/generators/pdf-connectors/types';

const OPTIONS: PdfOptions = {
  format: 'A4',
  margin: { top: '1cm', right: '2cm', bottom: '3cm', left: '4cm' },
};

describe('buildPageCss (F22)', () => {
  it('sets size and margins and no footer boxes without a version', () => {
    expect(buildPageCss(OPTIONS)).toBe('@page { size: A4; margin: 1cm 2cm 3cm 4cm; }');
  });

  it('adds landscape to the size', () => {
    expect(buildPageCss({ ...OPTIONS, landscape: true })).toContain('size: A4 landscape;');
  });

  it('prints the version on the left and the page count on the right when there is a version', () => {
    const css = buildPageCss({ ...OPTIONS, version: '2.1' });
    expect(css).toContain('@bottom-left { content: "v2.1";');
    expect(css).toContain('@bottom-right { content: "Pg: " counter(page) " / " counter(pages);');
  });

  it('keeps a hostile version inside its CSS string and its style element', () => {
    const css = buildPageCss({ ...OPTIONS, version: '1"; } </style><script>x()</script>\n' });
    expect(css).not.toContain('</style>');
    expect(css).not.toContain('<script>');
    expect(css).toContain('\\"');
    expect(css).not.toMatch(/\n/);
  });
});
