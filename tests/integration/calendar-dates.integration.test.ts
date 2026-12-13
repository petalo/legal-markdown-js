/**
 * @fileoverview Calendar dates end to end (F19, F20, F51, F57).
 *
 * The library tests run in whatever zone the suite runs in; CI runs it in three.
 * The CLI tests set the zone themselves.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarDate, processLegalMarkdown, serializeToYaml, toCalendarDate } from '../../src/index';
import { withDocumentDates } from '../../src/core/dates/calendar-date';

const repoRoot = path.resolve(import.meta.dirname, '../..');
const document = (yaml: string, body: string) => `---\n${yaml}\n---\n\n${body}\n`;
const render = async (yaml: string, body: string) =>
  (await processLegalMarkdown(document(yaml, body))).content.trim();

describe('calendar dates in three time zones, through the CLI', () => {
  let dir: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-dates-'));
  });
  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const cli = (source: string, TZ: string) => {
    const file = path.join(dir, 'f.md');
    fs.writeFileSync(file, source);
    return spawnSync(
      process.execPath,
      ['--import', 'tsx', path.join(repoRoot, 'src/cli/index.ts'), file, '--stdout'],
      { cwd: repoRoot, env: { ...process.env, TZ }, encoding: 'utf8' }
    );
  };

  it.each(['UTC', 'America/Los_Angeles', 'Pacific/Auckland'])(
    'prints the day that is written, in a helper, at the root and in a loop: %s (F19, F51)',
    zone => {
      const result = cli(
        document(
          'd: 2025-01-15\nms: [{d: 2025-03-01}]',
          '{{formatDate d "MMMM D, YYYY"}}\n\nRoot {{d}}\n\n{{#each ms}}Loop {{d}}{{/each}}'
        ),
        zone
      );
      expect(result.stdout).toContain('January 15, 2025');
      expect(result.stdout).toContain('Root 2025-01-15');
      expect(result.stdout).toContain('Loop 2025-03-01');
    },
    30_000
  );

  it.each([
    ['2025-02-30', 'Invalid date: 2025-02-30', 5],
    ['2025-02-30T10:00:00Z', 'Invalid date: 2025-02-30', 5],
    ['@today[foo]', 'Unknown date format "foo"', 5],
  ])('rejects %s in frontmatter with its line', (value, message, code) => {
    const result = cli(document(`title: x\nd: ${value}`, 'Body'), 'UTC');
    expect(result.stderr).toContain('at line 3');
    expect(result.stderr).toContain(message);
    expect(result.status).toBe(code);
  }, 30_000);

  it.each(['{{formatDate "2025-01-15" "foo"}}', '{{@today[foo]}}'])(
    'rejects an unknown format in %s',
    body => {
      const result = cli(`${body}\n`, 'UTC');
      expect(result.stderr).toContain('Unknown date format "foo"');
      expect(result.status).toBe(6);
    },
    30_000
  );

  it('rejects an unknown date-format', () => {
    const result = cli(document('date-format: foo', 'Body'), 'UTC');
    expect(result.stderr).toContain('Invalid "date-format"');
    expect(result.status).toBe(5);
  }, 30_000);
});

describe('formatDate', () => {
  it.each([
    ['legal', 'January 15, 2025'],
    ['long', 'January 15, 2025'],
    ['medium', 'Jan 15, 2025'],
    ['short', 'Jan 15, 25'],
    ['US', '01/15/2025'],
    ['EU', '15/01/2025'],
    ['ISO', '2025-01-15'],
    ['YYMMDD', '250115'],
    ['dddd, MMMM Do', 'Wednesday, January 15th'],
  ])('prints %s (F20)', async (format, expected) => {
    expect(await render('d: 2025-01-15', `{{formatDate d "${format}"}}`)).toBe(expected);
  });

  it('names months in the locale of the document (F57)', async () => {
    expect(await render('d: 2025-03-01\nlocale: de', '{{formatDate d "MMMM"}}')).toBe('März');
    expect(await render('d: 2025-03-01', '{{formatDate d "MMM" "de"}}')).toBe('Mär');
  });

  it('keeps a date written with a time or a zone as written', async () => {
    expect(
      await render('a: 2025-01-15T23:30:00-08:00\nb: 2025-01-15 01:00:00', '{{a}} {{b}}')
    ).toBe('2025-01-15 2025-01-15');
  });
});

describe('date arithmetic (F57)', () => {
  it('reads amounts held as text', async () => {
    expect(
      await render(
        'd: 2025-01-15\nn: "5"',
        '{{formatDate (addYears d n) "ISO"}} {{addMonths d n}} {{addDays d n}}'
      )
    ).toBe('2030-01-15 2025-06-15 2025-01-20');
  });

  it('rejects an amount that is not a number', async () => {
    await expect(render('d: 2025-01-15\nn: five', '{{addYears d n}}')).rejects.toThrow(
      'addYears needs a number'
    );
  });

  it('compares dates with dates and with ISO text', async () => {
    expect(
      await render(
        'a: 2025-01-15\nb: 2025-01-15\nc: 2025-02-01',
        '{{#if (eq a b)}}same{{/if}} {{#if (eq a "2025-01-15")}}text{{/if}} {{#if (lt a c)}}before{{/if}}'
      )
    ).toBe('same text before');
  });
});

describe('date-format', () => {
  it('applies to dates printed without a format of their own', async () => {
    expect(
      await render(
        'date-format: EU\nd: 2025-01-15\nms: [{d: 2025-03-01}]',
        '{{d}} {{addDays d 1}} {{addDays "2025-01-15" 1}} {{formatDate d}} {{formatDate d "US"}} {{#each ms}}{{d}}{{/each}}'
      )
    ).toBe('15/01/2025 16/01/2025 16/01/2025 15/01/2025 01/15/2025 01/03/2025');
  });

  it('does not change the metadata that is exported', async () => {
    const { metadata } = await processLegalMarkdown(
      document('date-format: EU\nd: 2025-01-15', '{{d}}')
    );
    expect(JSON.parse(JSON.stringify(metadata)).d).toBe('2025-01-15');
    expect(serializeToYaml({ d: metadata.d as CalendarDate })).toBe('d: 2025-01-15\n');
  });
});

describe('@today', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([0, 23])('is the local date at %i:30', async hour => {
    vi.setSystemTime(new Date(2026, 2, 4, hour, 30));
    expect(await render('d: @today', '{{d}} {{@today}} {{formatDate @today "ISO"}}')).toBe(
      '2026-03-04 2026-03-04 2026-03-04'
    );
  });

  it('keeps being a date when it carries a format', async () => {
    vi.setSystemTime(new Date(2026, 2, 4, 12));
    expect(
      await render(
        'd: @today[EU]\nlocale: es\nl: "@today[D MMMM]"',
        '{{d}} {{addDays d 30}} {{formatDate d "ISO"}} {{l}}'
      )
    ).toBe('04/03/2026 03/04/2026 2026-03-04 4 marzo');
  });
});

describe('dates given by the caller', () => {
  it.each([
    ['ISO text', new Date('2025-01-15')],
    ['local fields', new Date(2025, 0, 15)],
    ['a local time', new Date(2025, 0, 15, 9, 30)],
  ])('reads a Date built from %s as that day', async (_name, date) => {
    const { content } = await processLegalMarkdown('{{d}} {{formatDate d "US"}}', {
      additionalMetadata: { d: date },
    });
    expect(content.trim()).toBe('2025-01-15 01/15/2025');
  });

  it('reads text and rejects what is not a date', () => {
    expect(toCalendarDate('January 15, 2025').toISO()).toBe('2025-01-15');
    expect(toCalendarDate('2025-03').toISO()).toBe('2025-03-01');
    for (const bad of ['2025-02-30', 'soon', new Date(NaN)]) {
      expect(() => toCalendarDate(bad)).toThrow('Invalid date');
    }
  });

  it('copies metadata that contains itself without changing the original', () => {
    const loop: Record<string, unknown> = { d: new Date('2025-01-15') };
    loop.self = loop;
    const copy = withDocumentDates(loop);
    expect(String(copy.d)).toBe('2025-01-15');
    expect(copy.self).toBe(copy);
    expect(loop.d).toBeInstanceOf(Date);
  });

  it('moves across month ends, leap days and the first century', () => {
    expect(new CalendarDate(2025, 1, 31).addMonths(1).toISO()).toBe('2025-02-28');
    expect(new CalendarDate(2025, 1, 31).addMonths(-2).toISO()).toBe('2024-11-30');
    expect(new CalendarDate(2024, 2, 29).addYears(1).toISO()).toBe('2025-03-01');
    expect(new CalendarDate(50, 1, 1).addDays(-1).toISO()).toBe('0049-12-31');
    expect(() => new CalendarDate(2025, 1, 1).addDays(1e12)).toThrow('out of range');
  });
});
