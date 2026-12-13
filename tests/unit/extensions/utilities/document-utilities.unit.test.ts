import { describe, expect, it } from 'vitest';
import {
  analyzeDocument,
  extractConditions,
  extractReferences,
} from '../../../../src/extensions/utilities/index.js';

describe('analyzeDocument', () => {
  it('counts words, characters, headers, clauses, references and imports', () => {
    const content = [
      'l. First',
      'll. Second',
      'See |payment| and |term|.',
      '[Optional text]{premium}',
      '@import clauses/a.md',
      '@import clauses/b.md',
    ].join('\n');

    expect(analyzeDocument(content)).toEqual({
      wordCount: content.split(/\s+/).filter(Boolean).length,
      characterCount: content.length,
      headerCount: 2,
      optionalClauseCount: 1,
      crossReferenceCount: 2,
      importCount: 2,
    });
  });

  it('reports zeros for an empty document', () => {
    expect(analyzeDocument('')).toEqual({
      wordCount: 0,
      characterCount: 0,
      headerCount: 0,
      optionalClauseCount: 0,
      crossReferenceCount: 0,
      importCount: 0,
    });
  });

  it('only counts header markers at the start of a line', () => {
    expect(analyzeDocument('text l. not a header\nlll. real header').headerCount).toBe(1);
  });
});

describe('extractReferences', () => {
  it('returns each reference once, in order of appearance', () => {
    expect(extractReferences('|a| text |b| more |a|')).toEqual(['a', 'b']);
  });

  it('returns an empty list when there are no references', () => {
    expect(extractReferences('plain text')).toEqual([]);
  });
});

describe('extractConditions', () => {
  it('returns each condition once, without braces', () => {
    expect(extractConditions('[x]{premium} [y]{premium} [z]{region == "EU"}')).toEqual([
      'premium',
      'region == "EU"',
    ]);
  });

  it('returns an empty list when there are no conditions', () => {
    expect(extractConditions('nothing here')).toEqual([]);
  });
});
