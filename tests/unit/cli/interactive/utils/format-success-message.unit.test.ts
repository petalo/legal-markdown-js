import { describe, expect, it } from 'vitest';
import {
  formatConfigSummary,
  formatErrorMessage,
  formatSuccessMessage,
  formatWarningMessage,
} from '../../../../../src/cli/interactive/utils/format-helpers.js';
import type { InteractiveConfig } from '../../../../../src/cli/interactive/types.js';

// eslint-disable-next-line no-control-regex
const plain = (text: string) => text.replace(/\u001b\[[0-9;]*m/g, '');

const baseConfig = (overrides: Partial<InteractiveConfig> = {}): InteractiveConfig => ({
  inputFile: '/docs/contract.md',
  outputFilename: 'contract',
  outputFormats: { html: false, pdf: false, docx: false, markdown: true, metadata: false },
  processingOptions: { debug: false, fieldTracking: false, highlight: false },
  archiveOptions: { enabled: false },
  ...overrides,
});

describe('formatSuccessMessage', () => {
  it('lists the generated files in order', () => {
    const text = plain(formatSuccessMessage(['/out/a.md', '/out/a.html']));

    expect(text).toContain('Files generated successfully');
    expect(text.indexOf('/out/a.md')).toBeLessThan(text.indexOf('/out/a.html'));
  });

  it('groups normal and highlighted files by extension', () => {
    const text = plain(
      formatSuccessMessage([
        '/out/a.pdf',
        '/out/a.HIGHLIGHT.pdf',
        '/out/a.html',
        '/out/a.HIGHLIGHT.html',
        '/out/a.docx',
        '/out/a.HIGHLIGHT.docx',
        '/out/a.md',
      ])
    );

    const order = ['MD:', 'HTML:', 'PDF:', 'DOCX:'].map(label => text.indexOf(label));
    expect(order.every(i => i >= 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(text.indexOf('/out/a.pdf')).toBeLessThan(text.indexOf('/out/a.HIGHLIGHT.pdf'));
  });

  it('handles a highlight file whose normal twin is missing', () => {
    const text = plain(formatSuccessMessage(['/out/a.HIGHLIGHT.html']));

    expect(text).toContain('HTML:');
    expect(text).toContain('/out/a.HIGHLIGHT.html');
  });

  it('reports a failed archive and stays quiet about a successful one', () => {
    const failed = plain(
      formatSuccessMessage(['/out/a.md'], { success: false, error: 'disk full' })
    );
    const ok = plain(formatSuccessMessage(['/out/a.md'], { success: true }));

    expect(failed).toContain('Archiving failed: disk full');
    expect(ok).not.toContain('Archiving');
  });
});

describe('formatConfigSummary', () => {
  it('shows only the selected formats and a CSS line for styled formats', () => {
    const text = plain(
      formatConfigSummary(
        baseConfig({
          outputFormats: { html: true, pdf: true, docx: true, markdown: true, metadata: true },
          cssFile: 'custom.css',
        })
      )
    );

    expect(text).toContain('PDF, HTML, DOCX, Markdown, Metadata');
    expect(text).toContain('CSS file: custom.css');
  });

  it('says there is no CSS for styled formats and omits the line otherwise', () => {
    const styled = plain(
      formatConfigSummary(
        baseConfig({
          outputFormats: { html: true, pdf: false, docx: false, markdown: false, metadata: false },
        })
      )
    );
    const markdownOnly = plain(formatConfigSummary(baseConfig()));

    expect(styled).toContain('CSS file: None');
    expect(markdownOnly).not.toContain('CSS file');
  });

  it('lists processing options and archive settings', () => {
    const text = plain(
      formatConfigSummary(
        baseConfig({
          processingOptions: { debug: true, fieldTracking: true, highlight: true },
          archiveOptions: { enabled: true, directory: '/archive' },
        })
      )
    );

    expect(text).toContain('Debug, Field tracking, Highlight');
    expect(text).toContain('Enabled');
    expect(text).toContain('/archive');
    expect(plain(formatConfigSummary(baseConfig({ archiveOptions: { enabled: true } })))).toContain(
      'default archive directory'
    );
    expect(plain(formatConfigSummary(baseConfig()))).toContain('Disabled');
  });
});

describe('message helpers', () => {
  it('prefix errors and warnings', () => {
    expect(plain(formatErrorMessage('boom'))).toContain('Error: boom');
    expect(plain(formatWarningMessage('careful'))).toContain('Warning: careful');
  });
});
