/**
 * @fileoverview Unit tests of the `force_commands` parser: tokens, metadata
 * substitution and what is reported as ignored.
 */

import { describe, expect, it } from 'vitest';
import {
  _parseCommandArguments,
  describeIgnoredCommands,
  extractForceCommands,
  parseForceCommands,
  readForceCommands,
} from '../../../src/core/parsers/force-commands-parser';

const commands = (text: string, metadata = {}) => parseForceCommands(text, metadata)?.commands;
const ignored = (text: string, metadata = {}) => parseForceCommands(text, metadata)?.ignored;

describe('extractForceCommands', () => {
  it.each(['force_commands', 'force-commands', 'forceCommands', 'commands'])('reads %s', key => {
    expect(extractForceCommands({ title: 'T', [key]: '--pdf' })).toBe('--pdf');
  });

  it('returns null without commands or metadata', () => {
    expect(extractForceCommands({ title: 'Test' })).toBeNull();
    expect(extractForceCommands({ force_commands: ['--pdf'] })).toBeNull();
    expect(extractForceCommands(null as never)).toBeNull();
    expect(extractForceCommands('string' as never)).toBeNull();
  });
});

describe('parseCommandArguments', () => {
  it.each([
    ['--pdf    --html', ['--pdf', '--html']],
    ['--pdf\n\t--html', ['--pdf', '--html']],
    ['--css "my file.css" --pdf', ['--css', 'my file.css', '--pdf']],
    ["--title 'My Document'", ['--title', 'My Document']],
    ['--title {{ client name }} --pdf', ['--title', '{{ client name }}', '--pdf']],
    ['--title "{{f(a, "x")}} b"', ['--title', '{{f(a, "x")}} b']],
    ['', []],
  ])('%j', (text, expected) => {
    expect(_parseCommandArguments(text)).toEqual(expected);
  });
});

describe('parseForceCommands', () => {
  it('parses every option that has a consumer', () => {
    expect(
      parseForceCommands(
        '--css a.css --output-name N --title T --pdf --html --docx --highlight ' +
          '--ast-field-tracking --logic-branch-highlighting --format a4 --landscape --debug'
      )
    ).toEqual({
      commands: {
        css: 'a.css',
        outputName: 'N',
        title: 'T',
        pdf: true,
        html: true,
        docx: true,
        highlight: true,
        astFieldTracking: true,
        logicBranchHighlighting: true,
        format: 'A4',
        landscape: true,
        debug: true,
      },
      ignored: [],
    });
  });

  it('substitutes metadata after splitting: a value is one argument, never an option', () => {
    expect(commands('--title {{t}} --output-name C_{{t}}.pdf', { t: 'My Contract' })).toEqual({
      title: 'My Contract',
      outputName: 'C_My Contract.pdf',
    });
    expect(commands('--title {{t}}', { t: '--pdf' })).toEqual({ title: '--pdf' });
  });

  it('ignores an option whose value is not resolved, naming the expression', () => {
    expect(
      parseForceCommands('--pdf --output-name {{title}}_{{formatDate(date, "YYYY")}}.pdf', {
        title: 'X',
      })
    ).toEqual({
      commands: { pdf: true },
      ignored: ['--output-name ({{formatDate(date, "YYYY")}} is not a metadata value)'],
    });
    expect(ignored('--title {{missing}}')).toEqual([
      '--title ({{missing}} is not a metadata value)',
    ]);
  });

  it('accepts A4 and Letter only', () => {
    expect(commands('--format LETTER')).toEqual({ format: 'Letter' });
    expect(commands('--format legal')).toEqual({});
    expect(ignored('--format legal --pdf')).toEqual(['--format legal (use A4 or Letter)']);
  });

  it('drops the options without a consumer, and their values', () => {
    expect(
      parseForceCommands(
        '--pdf --export-yaml --export-json --output-path out/m.yaml -o x --stdin --no-headers --constructor'
      )
    ).toEqual({
      commands: { pdf: true },
      ignored: [
        '--export-yaml',
        '--export-json',
        '--output-path',
        '-o',
        '--stdin',
        '--no-headers',
        '--constructor',
      ],
    });
  });

  it('reports a missing or empty value without swallowing the next option', () => {
    expect(parseForceCommands('--css --pdf --title')).toEqual({
      commands: { pdf: true },
      ignored: ['--css (no value)', '--title (no value)'],
    });
    expect(ignored('--title {{t}} stray', { t: '' })).toEqual(['--title (no value)', 'stray']);
  });

  it('returns null when there is nothing to parse', () => {
    expect(parseForceCommands('')).toBeNull();
    expect(parseForceCommands(null as never)).toBeNull();
    expect(readForceCommands({ title: 'x' })).toBeNull();
    expect(readForceCommands({ commands: '--pdf' })?.commands).toEqual({ pdf: true });
  });
});

describe('describeIgnoredCommands', () => {
  it('is one line, or nothing', () => {
    expect(describeIgnoredCommands([])).toBeNull();
    expect(describeIgnoredCommands(['--a', '--b'])).toBe('Ignored in force_commands: --a, --b');
  });
});
