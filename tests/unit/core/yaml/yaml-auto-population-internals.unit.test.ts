import { _analyzeDocumentStructure as analyzeDocumentStructure } from '../../../../src/core/yaml/yaml-auto-population';

// ---------------------------------------------------------------------------
// analyzeDocumentStructure
// ---------------------------------------------------------------------------
describe('analyzeDocumentStructure', () => {
  it('detects traditional syntax levels (l., ll., lll.)', () => {
    const content = [
      'l. First heading',
      'Some text here.',
      'll. Sub heading',
      'lll. Sub sub heading',
    ].join('\n');

    const result = analyzeDocumentStructure(content);

    expect(result.usedLevels).toEqual([1, 2, 3]);
    expect(result.hasAlternativeSyntax).toBe(false);
    expect(result.noIndentPattern).toBe('l., ll., lll.');
  });

  it('detects alternative syntax (l2., l3.)', () => {
    const content = ['l2. Second level', 'l5. Fifth level'].join('\n');

    const result = analyzeDocumentStructure(content);

    expect(result.usedLevels).toEqual([2, 5]);
    expect(result.hasAlternativeSyntax).toBe(true);
    expect(result.noIndentPattern).toBe('l2., l5.');
  });

  it('returns empty results for content with no heading markers', () => {
    const content = 'Just a plain paragraph.\nNo headings here.';

    const result = analyzeDocumentStructure(content);

    expect(result.usedLevels).toEqual([]);
    expect(result.noIndentPattern).toBe('');
    expect(result.hasAlternativeSyntax).toBe(false);
  });

  it('handles mixed traditional and alternative syntax', () => {
    const content = ['l. Traditional', 'l3. Alternative'].join('\n');

    const result = analyzeDocumentStructure(content);

    expect(result.usedLevels).toEqual([1, 3]);
    expect(result.hasAlternativeSyntax).toBe(true);
  });

  it('deduplicates levels when same level appears multiple times', () => {
    const content = ['l. First', 'l. Second', 'l. Third'].join('\n');

    const result = analyzeDocumentStructure(content);

    expect(result.usedLevels).toEqual([1]);
  });

  it('sorts levels numerically', () => {
    const content = ['lll. Third', 'l. First', 'll. Second'].join('\n');

    const result = analyzeDocumentStructure(content);

    expect(result.usedLevels).toEqual([1, 2, 3]);
  });
});
