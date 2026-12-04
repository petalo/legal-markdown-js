import {
  _getYamlDepth,
} from '../../../../src/core/parsers/yaml-parser';

describe('yaml-parser internals', () => {
  describe('getYamlDepth', () => {
    it('should return 0 for primitives', () => {
      expect(_getYamlDepth(null)).toBe(0);
      expect(_getYamlDepth(undefined)).toBe(0);
      expect(_getYamlDepth('string')).toBe(0);
      expect(_getYamlDepth(42)).toBe(0);
    });

    it('should return 1 for flat object', () => {
      expect(_getYamlDepth({ a: 1, b: 2 })).toBe(1);
    });

    it('should return depth for nested objects', () => {
      expect(_getYamlDepth({ a: { b: { c: 1 } } })).toBe(3);
    });

    it('should return 1 for empty object', () => {
      expect(_getYamlDepth({})).toBe(1);
    });

    it('should return 1 for empty array', () => {
      expect(_getYamlDepth([])).toBe(1);
    });

    it('should handle arrays with nested objects', () => {
      expect(_getYamlDepth([{ a: 1 }, { b: { c: 2 } }])).toBe(3);
    });
  });
});
