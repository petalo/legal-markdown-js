/**
 * Interactive prompts: the user's answers are scripted through a mocked
 * @inquirer/prompts; what is checked is how answers become configuration and
 * which values the prompts accept.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const answers = vi.hoisted(() => ({
  checkbox: [] as unknown[],
  confirm: [] as unknown[],
  input: [] as unknown[],
  select: [] as unknown[],
  calls: [] as Array<{ kind: string; config: any }>,
}));

vi.mock('@inquirer/prompts', () => {
  const make = (kind: 'checkbox' | 'confirm' | 'input' | 'select') => async (config: unknown) => {
    answers.calls.push({ kind, config });
    return answers[kind].shift();
  };
  return {
    checkbox: make('checkbox'),
    confirm: make('confirm'),
    input: make('input'),
    select: make('select'),
  };
});

import { selectOutputFormats } from '../../../../src/cli/interactive/prompts/output-format.js';
import { promptProcessingOptions } from '../../../../src/cli/interactive/prompts/processing-options.js';
import { promptOutputFilename } from '../../../../src/cli/interactive/prompts/filename.js';
import { promptArchiveOptions } from '../../../../src/cli/interactive/prompts/archive-options.js';
import { confirmConfiguration } from '../../../../src/cli/interactive/prompts/confirmation.js';
import { selectCssFile } from '../../../../src/cli/interactive/prompts/css-selector.js';
import { RESOLVED_PATHS } from '../../../../src/constants/index.js';

beforeEach(() => {
  for (const key of ['checkbox', 'confirm', 'input', 'select'] as const) answers[key] = [];
  answers.calls = [];
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

const lastConfig = () => answers.calls[answers.calls.length - 1].config;
const formats = (
  o: Partial<Record<'html' | 'pdf' | 'docx' | 'markdown' | 'metadata', boolean>>
) => ({
  html: false,
  pdf: false,
  docx: false,
  markdown: false,
  metadata: false,
  ...o,
});

describe('selectOutputFormats', () => {
  it('turns the selected values into flags, with PDF preselected and one choice required', async () => {
    answers.checkbox.push(['html', 'markdown']);

    expect(await selectOutputFormats()).toEqual(formats({ html: true, markdown: true }));
    const config = lastConfig();
    expect(config.required).toBe(true);
    expect(config.choices.find((c: any) => c.value === 'pdf').checked).toBe(true);
    expect(config.choices.map((c: any) => c.value)).toEqual([
      'html',
      'pdf',
      'docx',
      'markdown',
      'metadata',
    ]);
  });
});

describe('promptProcessingOptions', () => {
  it('offers field tracking only for Markdown and highlighting only for rendered formats', async () => {
    answers.checkbox.push([], [], []);

    await promptProcessingOptions(formats({ markdown: true }));
    expect(lastConfig().choices.map((c: any) => c.value)).toEqual(['debug', 'fieldTracking']);

    await promptProcessingOptions(formats({ pdf: true }));
    expect(lastConfig().choices.map((c: any) => c.value)).toEqual(['debug', 'highlight']);
    expect(lastConfig().choices.find((c: any) => c.value === 'highlight').checked).toBe(true);

    await promptProcessingOptions(formats({ metadata: true }));
    expect(lastConfig().choices.map((c: any) => c.value)).toEqual(['debug']);
  });

  it('maps the selection to option flags', async () => {
    answers.checkbox.push(['debug', 'highlight'], []);

    expect(await promptProcessingOptions(formats({ html: true, markdown: true }))).toEqual({
      debug: true,
      fieldTracking: false,
      highlight: true,
    });
    expect(await promptProcessingOptions(formats({ markdown: true }))).toEqual({
      debug: false,
      fieldTracking: false,
      highlight: false,
    });
  });
});

describe('promptOutputFilename', () => {
  it('defaults to the input name and trims the answer', async () => {
    answers.input.push('  report  ');

    expect(await promptOutputFilename('/docs/contract.md')).toBe('report');
    expect(lastConfig().default).toBe('contract');
  });

  it.each([
    ['', 'Filename is required'],
    ['   ', 'Filename is required'],
    ['a/b', 'invalid characters'],
    ['a:b', 'invalid characters'],
    ['what?', 'invalid characters'],
    [' lead', 'cannot start or end with spaces'],
    ['trail ', 'cannot start or end with spaces'],
    ['.hidden', 'dots'],
    ['name.', 'dots'],
    ['contract', true],
    ['my contract v2', true],
  ])('validates %j', async (value, expected) => {
    answers.input.push('x');
    await promptOutputFilename('/docs/a.md');
    const result = lastConfig().validate(value);

    if (expected === true) expect(result).toBe(true);
    else expect(result).toContain(expected);
  });
});

describe('promptArchiveOptions', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-archive-prompt-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('stops after the first question when archiving is declined', async () => {
    answers.confirm.push(false);

    expect(await promptArchiveOptions()).toEqual({ enableArchiving: false });
    expect(answers.calls).toHaveLength(1);
  });

  it('uses the default directory when no custom one is requested', async () => {
    answers.confirm.push(true, false);

    expect(await promptArchiveOptions()).toEqual({
      enableArchiving: true,
      archiveDirectory: undefined,
    });
  });

  it('asks for and trims a custom directory', async () => {
    answers.confirm.push(true, true);
    answers.input.push(`  ${path.join(dir, 'old')}  `);

    expect(await promptArchiveOptions()).toEqual({
      enableArchiving: true,
      archiveDirectory: path.join(dir, 'old'),
    });
  });

  it('validates the custom directory', async () => {
    answers.confirm.push(true, true);
    answers.input.push('x');
    await promptArchiveOptions();
    const validate = lastConfig().validate;

    expect(validate('')).toBe('Archive directory cannot be empty');
    expect(validate(path.join(dir, 'new-child'))).toBe(true);
    expect(validate(dir)).toBe(true);
    expect(validate(path.join(dir, 'missing-parent', 'child'))).toContain('Invalid directory path');
  });
});

describe('confirmConfiguration', () => {
  it('prints the summary and returns the answer', async () => {
    answers.confirm.push(false);
    const config = {
      inputFile: '/docs/a.md',
      outputFilename: 'a',
      outputFormats: formats({ markdown: true }),
      processingOptions: { debug: false, fieldTracking: false, highlight: false },
      archiveOptions: { enabled: false },
    };

    expect(await confirmConfiguration(config)).toBe(false);
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining('/docs/a.md'));
    expect(lastConfig().default).toBe(true);
  });
});

describe('selectCssFile', () => {
  it('does not ask for CSS when no styled format is selected', async () => {
    expect(await selectCssFile(formats({ markdown: true, metadata: true }))).toBeUndefined();
    expect(answers.calls).toHaveLength(0);
  });

  it('warns and returns nothing when the styles directory has no CSS', async () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-css-empty-'));
    vi.spyOn(RESOLVED_PATHS, 'STYLES_DIR', 'get').mockReturnValue(empty);
    try {
      expect(await selectCssFile(formats({ html: true }))).toBeUndefined();
      expect(answers.calls).toHaveLength(0);
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });

  it('offers the available stylesheets plus "No custom CSS" and preselects a single one', async () => {
    const styles = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-css-'));
    fs.writeFileSync(path.join(styles, 'brand.css'), 'body{}');
    vi.spyOn(RESOLVED_PATHS, 'STYLES_DIR', 'get').mockReturnValue(styles);
    answers.select.push('brand.css', undefined);
    try {
      expect(await selectCssFile(formats({ pdf: true }))).toBe('brand.css');
      expect(lastConfig().choices.map((c: any) => c.name)).toEqual(['No custom CSS', 'brand.css']);
      expect(lastConfig().default).toBe('brand.css');

      fs.writeFileSync(path.join(styles, 'other.css'), 'body{}');
      expect(await selectCssFile(formats({ docx: true }))).toBeUndefined();
      expect(lastConfig().default).toBeUndefined();
    } finally {
      fs.rmSync(styles, { recursive: true, force: true });
    }
  });
});
