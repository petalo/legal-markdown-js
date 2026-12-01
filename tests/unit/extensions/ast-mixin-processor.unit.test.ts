/**
 * @fileoverview Unit Tests for AST Mixin Processor
 *
 * Covers the mixin type classifier. Mixin resolution, field tracking and span
 * generation are exercised through processLegalMarkdown in the integration and
 * golden suites.
 */

import { classifyMixinType } from '../../../src/extensions/ast-mixin-processor';

describe('AST Mixin Processor', () => {
  describe('Mixin Type Classification', () => {
    it('should classify simple variables', () => {
      expect(classifyMixinType('name')).toBe('variable');
      expect(classifyMixinType('client.name')).toBe('variable');
      expect(classifyMixinType('data[0].value')).toBe('variable');
    });

    it('should classify helper functions', () => {
      expect(classifyMixinType('formatDate(date)')).toBe('helper');
      expect(classifyMixinType('formatCurrency(amount, "EUR")')).toBe('helper');
      expect(classifyMixinType('upper(name)')).toBe('helper');
    });

    it('should classify conditionals', () => {
      expect(classifyMixinType('active ? "Yes" : "No"')).toBe('conditional');
      expect(classifyMixinType('name || "Unknown"')).toBe('variable'); // Logical OR is classified as variable
      expect(classifyMixinType('count > 0 ? "Available" : "None"')).toBe('conditional');
    });

    it('should handle complex expressions', () => {
      expect(classifyMixinType('formatDate(addDays(date, 30))')).toBe('helper');
      expect(classifyMixinType('active && formatDate(date)')).toBe('helper'); // Contains parentheses, so classified as helper
    });
  });
});
