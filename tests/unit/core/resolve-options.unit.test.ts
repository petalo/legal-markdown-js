/**
 * @fileoverview The option model: precedence and what counts as applied.
 */
import { describe, expect, it } from 'vitest';
import { resolveOptions } from '../../../src/core/options/resolve-options';
import { DEFAULT_CONFIG, type LegalMdConfig } from '../../../src/config/schema';

const config = (
  processing: Partial<LegalMdConfig['processing']> = {},
  pdf: Partial<LegalMdConfig['pdf']> = {}
): LegalMdConfig => ({
  ...DEFAULT_CONFIG,
  processing: { ...DEFAULT_CONFIG.processing, ...processing },
  pdf: { ...DEFAULT_CONFIG.pdf, ...pdf },
});

describe('precedence', () => {
  it('document over command line over configuration', () => {
    const conf = config({}, { format: 'Letter', connector: 'weasyprint' });

    expect(resolveOptions({ given: { pdf: true }, config: conf }).options).toMatchObject({
      format: 'Letter',
      pdfConnector: 'weasyprint',
    });
    const given = { pdf: true, format: 'A4', pdfConnector: 'puppeteer' } as const;
    expect(resolveOptions({ given, config: conf }).options).toMatchObject(given);
    expect(
      resolveOptions({ given, config: conf, commands: { format: 'Letter', title: 'D' } }).options
    ).toMatchObject({ format: 'Letter', title: 'D', pdfConnector: 'puppeteer' });
  });

  it('an explicit false is an answer; undefined is not', () => {
    const conf = config({ highlight: true });

    expect(
      resolveOptions({ given: { html: true, highlight: false }, config: conf }).options.highlight
    ).toBe(false);
    expect(
      resolveOptions({ given: { html: true, highlight: undefined }, config: conf }).options
        .highlight
    ).toBe(true);
  });

  it('without configuration (library) only what was given counts', () => {
    expect(resolveOptions({ given: { title: 'T' } })).toEqual({
      options: { title: 'T' },
      applied: [],
      unused: [],
      overridden: [],
    });
  });
});

describe('configuration defaults', () => {
  it('processing.highlight does not put tracking in a Markdown output', () => {
    const { options } = resolveOptions({ given: {}, config: config({ highlight: true }) });

    expect(options.highlight).toBeUndefined();
    expect(options.enableFieldTracking).toBeUndefined();
  });

  it('tracking keys turn on the same as their flags', () => {
    expect(
      resolveOptions({ given: {}, config: config({ enableFieldTracking: true }) }).options
    ).toMatchObject({
      enableFieldTracking: true,
      astFieldTracking: true,
      logicBranchHighlighting: true,
    });
    expect(
      resolveOptions({
        given: {},
        config: config({ astFieldTracking: true, logicBranchHighlighting: true }),
      }).options
    ).toMatchObject({ astFieldTracking: true, logicBranchHighlighting: true });
  });

  it('a false enableFieldTracking is "not set" for highlighting, which still tracks', () => {
    const { options } = resolveOptions({
      given: { html: true, highlight: true },
      config: config(),
    });

    expect(options.enableFieldTracking).toBe(true);
  });

  it('the branch options: the caller, then the document of force_commands, over the configuration', () => {
    const off = config({ astFieldTracking: false, logicBranchHighlighting: false });
    const of = (sources: Omit<Parameters<typeof resolveOptions>[0], 'config'>, cfg = off) => {
      const { astFieldTracking, logicBranchHighlighting } = resolveOptions({
        ...sources,
        config: cfg,
      }).options;
      return [astFieldTracking, logicBranchHighlighting];
    };

    expect(of({ given: {} }, config())).toEqual([true, true]);
    expect(of({ given: {} })).toEqual([false, false]);
    expect(of({ given: { logicBranchHighlighting: true } })).toEqual([true, true]);
    expect(of({ given: {}, commands: { logicBranchHighlighting: true } })).toEqual([true, true]);
    expect(of({ given: { astFieldTracking: true } })).toEqual([true, false]);
    expect(of({ given: { astFieldTracking: false } }, config())).toEqual([false, true]);
  });
});

describe('what counts as applied', () => {
  const commands = {
    css: 'a.css',
    title: 'T',
    format: 'Letter',
    landscape: true,
    outputName: 'N',
    highlight: true,
  } as const;

  it('only what has a consumer in this run', () => {
    expect(resolveOptions({ given: {}, commands }).applied).toEqual(['--highlight']);
    expect(resolveOptions({ given: { html: true }, commands }).applied.sort()).toEqual([
      '--css',
      '--highlight',
      '--output-name',
      '--title',
    ]);
    expect(
      resolveOptions({ given: {}, commands: { ...commands, docx: true } }).applied
    ).toHaveLength(7);
  });

  it('what is about an output that is not written is unused', () => {
    const unused = (given: object) => resolveOptions({ given, commands }).unused;
    const paged = ['--format (no PDF or DOCX output)', '--landscape (no PDF or DOCX output)'];
    const formatted = ['--css', '--title'].map(flag => `${flag} (no HTML, PDF or DOCX output)`);
    expect(unused({})).toEqual([...formatted, ...paged]);
    expect(unused({ html: true })).toEqual(paged);
    expect(unused({ docx: true })).toEqual([]);
  });

  it('an output path of the command line wins over --output-name; stdout has no name', () => {
    for (const given of [
      { html: true, output: 'o.html' },
      { html: true, stdout: true },
    ]) {
      const { options, applied } = resolveOptions({ given, commands: { outputName: 'N' } });
      expect(options.outputName).toBeUndefined();
      expect(applied).toEqual([]);
    }
    expect(
      resolveOptions({ given: { toMarkdown: true }, commands: { outputName: 'N' } }).applied
    ).toEqual(['--output-name']);
  });

  it("keeps the document's stylesheet apart from the user's", () => {
    const { options } = resolveOptions({
      given: { html: true, css: 'user.css' },
      commands: { css: 'doc.css' },
    });
    expect(options).toMatchObject({ css: 'user.css', documentCss: 'doc.css' });
  });
});
