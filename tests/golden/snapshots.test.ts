/**
 * @fileoverview Characterisation snapshots of today's Markdown output.
 *
 * The fixtures under `tests/golden/snapshots/markdown/` record what the code
 * does now, including known defects (see the classification table in
 * `tests/golden/README.md`). They catch unintended changes; they do not say
 * the output is right. Comparison is byte for byte, like the spec runner.
 *
 * `UPDATE_GOLDEN=1` rewrites `expected.md` and `expected-metadata.yaml` from
 * the current output. A PR that does so must show and justify the diff.
 * When a task makes the spec twin of a snapshot pass, it deletes the snapshot.
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import {
  GOLDEN_FIXED_DATE,
  discoverFixtures,
  fixtureSkipReason,
  normalizeForYaml,
  readExpectedMetadata,
  runFixture,
  runFixtureExpectingError,
  toYaml,
  unknownOptionKeys,
} from './harness';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const snapshotRoot = path.join(__dirname, 'snapshots', 'markdown');
const updateGolden = process.env.UPDATE_GOLDEN === '1';
const fixtures = discoverFixtures(snapshotRoot, !updateGolden);

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(GOLDEN_FIXED_DATE);
});

afterAll(() => {
  vi.useRealTimers();
});

describe('golden snapshot harness', () => {
  it('discovers fixture directories', () => {
    expect(fixtures.length).toBeGreaterThan(0);
  });

  it('fixture options use only LegalMarkdownProcessorOptions keys', () => {
    expect(unknownOptionKeys(fixtures)).toEqual([]);
  });

  it('snapshots never carry an expectedFailure marker', () => {
    expect(fixtures.filter(f => f.config.expectedFailure).map(f => f.id)).toEqual([]);
  });
});

describe.each(fixtures)('snapshot: $id', fixture => {
  const skipReason = fixtureSkipReason(fixture.config.skip);
  const testCase = skipReason ? it.skip : it;

  testCase(`matches recorded output${skipReason ? ` (${skipReason})` : ''}`, async () => {
    if (fixture.config.expectedError?.pattern) {
      await expect(runFixtureExpectingError(fixture)).rejects.toThrow(
        new RegExp(fixture.config.expectedError.pattern)
      );
      return;
    }

    const result = await runFixture(fixture);

    if (updateGolden) {
      await fsp.writeFile(fixture.expectedPath, result.content, 'utf8');
      if (fs.existsSync(fixture.expectedMetadataPath) || Object.keys(result.metadata).length > 0) {
        await fsp.writeFile(fixture.expectedMetadataPath, toYaml(result.metadata), 'utf8');
      }
    }

    expect(result.content).toBe(fs.readFileSync(fixture.expectedPath, 'utf8'));

    const expectedMetadata = await readExpectedMetadata(fixture);
    if (expectedMetadata !== undefined) {
      expect(normalizeForYaml(result.metadata)).toEqual(expectedMetadata);
    }
  });
});
