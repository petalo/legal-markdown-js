/**
 * @fileoverview Spec golden fixtures: hand-written expectations.
 *
 * Every `expected.md` and `expected-metadata.yaml` under `tests/golden/spec/`
 * is written and reviewed by a person against the product decisions in
 * `docs/audits/fix-plan-2026-12-01.md` (section 2). This runner never writes
 * files and refuses to run with `UPDATE_GOLDEN`: an output change is accepted
 * only by editing the expectation by hand in the same PR.
 *
 * A fixture whose `config.yaml` has `expectedFailure` describes behaviour the
 * code does not have yet. It runs with `it.fails`: green while the output is
 * wrong, red once it matches, so the task named in `expectedFailure.task`
 * must remove the marker when it makes the fixture pass.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import {
  GOLDEN_FIXED_DATE,
  discoverFixtures,
  fixtureSkipReason,
  readExpectedMetadata,
  runFixture,
  runFixtureExpectingError,
  runFixtureHtml,
  normalizeHtml,
  unknownOptionKeys,
  normalizeForYaml,
} from './harness';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const specRoot = path.join(__dirname, 'spec');
const snapshotRoot = path.join(__dirname, 'snapshots', 'markdown');

if (process.env.UPDATE_GOLDEN) {
  throw new Error(
    'UPDATE_GOLDEN is not allowed for spec fixtures: edit tests/golden/spec/*/expected.md by hand. ' +
      'To regenerate characterisation snapshots run: ' +
      'UPDATE_GOLDEN=1 npx vitest run tests/golden/snapshots.test.ts tests/golden/html.test.ts'
  );
}

const fixtures = discoverFixtures(specRoot);

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(GOLDEN_FIXED_DATE);
});

afterAll(() => {
  vi.useRealTimers();
});

describe('golden spec harness', () => {
  it('discovers fixture directories', () => {
    expect(fixtures.length).toBeGreaterThan(0);
  });

  it('fixture options use only LegalMarkdownProcessorOptions keys', () => {
    expect(unknownOptionKeys(fixtures)).toEqual([]);
  });

  it('every expected failure names a task and a reason, and is listed in README.md', () => {
    const readme = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8');
    const problems: string[] = [];

    for (const fixture of fixtures) {
      const marker = fixture.config.expectedFailure;
      if (!marker) continue;
      if (!/^T\d+$/.test(marker.task ?? '')) problems.push(`${fixture.id}: task must look like T41`);
      if (!marker.reason) problems.push(`${fixture.id}: reason is required`);
      if (fixture.config.skip) problems.push(`${fixture.id}: expectedFailure and skip together`);
      if (!readme.includes(`\`${fixture.id}\``)) problems.push(`${fixture.id}: not listed in README.md`);
    }

    expect(problems).toEqual([]);
  });

  it('COVERAGE.md lists every spec and snapshot fixture, and only those', () => {
    const coverage = fs.readFileSync(path.join(__dirname, 'COVERAGE.md'), 'utf8');
    const ids = new Set([...fixtures, ...discoverFixtures(snapshotRoot)].map(f => f.id));
    const missing = [...ids].filter(id => !coverage.includes(`\`${id}\``));
    // A listed fixture with no directory usually means it was never committed
    // (for example a name matched by a .gitignore pattern).
    const listed = [...coverage.matchAll(/^\| `(\d+-[^`]+)`/gm)].map(match => match[1]);
    const absent = listed.filter(id => !ids.has(id));

    expect({ missing, absent }).toEqual({ missing: [], absent: [] });
  });

  it('every fixture that generates a document says its HTML', () => {
    const missing = fixtures.filter(
      f => !f.config.expectedError && !fs.existsSync(f.expectedHtmlPath)
    );
    expect(missing.map(f => f.id)).toEqual([]);
  });

  it('compares HTML without the blanks that a page ignores, and nothing else', () => {
    const html = normalizeHtml('<ul class="a" id="b">\n  <li> One\n  <b>x</b> </li>\n</ul>');
    expect(html).toBe(normalizeHtml('<ul id="b" class="a"><li>One <b>x</b></li></ul>'));
    for (const other of [
      '<ul class="a" id="b"><li>One<b>x</b></li></ul>',
      '<ul class="c" id="b"><li>One <b>x</b></li></ul>',
      '<ol class="a" id="b"><li>One <b>x</b></li></ol>',
      '<ul class="a" id="b"><li>One <b>x</b></li><li></li></ul>',
    ]) {
      expect(normalizeHtml(other)).not.toBe(html);
    }
    expect(normalizeHtml('<pre> a\n  b</pre>')).not.toBe(normalizeHtml('<pre>a b</pre>'));
    expect(normalizeHtml('<p>&lt;b&gt;</p>')).not.toBe(normalizeHtml('<p><b></b></p>'));
  });

  it('compares metadata dates by value', () => {
    expect(normalizeForYaml({ d: new Date('2026-02-15') })).not.toEqual(
      normalizeForYaml({ d: new Date('1999-12-31') })
    );
  });
});

describe.each(fixtures)('spec: $id', fixture => {
  const skipReason = fixtureSkipReason(fixture.config.skip);
  const marker = fixture.config.expectedFailure;
  const testCase = skipReason ? it.skip : marker ? it.fails : it;
  const suffix = skipReason
    ? ` (skipped: ${skipReason})`
    : marker
      ? ` (expected failure until ${marker.task})`
      : '';

  testCase(`matches expected output${suffix}`, async () => {
    if (fixture.config.expectedError?.pattern) {
      await expect(runFixtureExpectingError(fixture)).rejects.toThrow(
        new RegExp(fixture.config.expectedError.pattern)
      );
      return;
    }

    const result = await runFixture(fixture);
    const expected = fs.readFileSync(fixture.expectedPath, 'utf8');
    expect(result.content).toBe(expected);

    const expectedMetadata = await readExpectedMetadata(fixture);
    if (expectedMetadata !== undefined) {
      expect(normalizeForYaml(result.metadata)).toEqual(expectedMetadata);
    }

    const expectedHtml = fs.readFileSync(fixture.expectedHtmlPath, 'utf8');
    expect(await runFixtureHtml(fixture, false)).toBe(normalizeHtml(expectedHtml));
    if (fs.existsSync(fixture.expectedHighlightPath)) {
      const expectedHighlight = fs.readFileSync(fixture.expectedHighlightPath, 'utf8');
      expect(await runFixtureHtml(fixture, true)).toBe(normalizeHtml(expectedHighlight));
    }
  });
});
