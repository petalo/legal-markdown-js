import { describe, expect, it } from 'vitest';
import { validateDocumentStructure } from '../../../../src/extensions/validators/index.js';

describe('validateDocumentStructure', () => {
  it('accepts a balanced document', () => {
    expect(validateDocumentStructure('[clause]{flag} text')).toEqual({ isValid: true, errors: [] });
  });

  it('rejects empty and whitespace-only documents', () => {
    expect(validateDocumentStructure('')).toEqual({
      isValid: false,
      errors: ['Document cannot be empty'],
    });
    expect(validateDocumentStructure('  \n\t ').isValid).toBe(false);
  });

  it('reports unmatched brackets', () => {
    expect(validateDocumentStructure('[open clause')).toEqual({
      isValid: false,
      errors: ['Unmatched optional clause brackets'],
    });
  });

  it('reports unmatched braces', () => {
    expect(validateDocumentStructure('text {flag')).toEqual({
      isValid: false,
      errors: ['Unmatched conditional braces'],
    });
  });

  it('reports every problem at once', () => {
    const result = validateDocumentStructure('[a {b');
    expect(result.errors).toEqual([
      'Unmatched optional clause brackets',
      'Unmatched conditional braces',
    ]);
  });
});
