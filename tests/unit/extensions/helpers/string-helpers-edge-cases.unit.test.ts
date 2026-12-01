import { describe, expect, it } from 'vitest';
import * as s from '../../../../src/extensions/helpers/string-helpers.js';

describe('string helpers: empty input', () => {
  const stringToString = [
    'capitalize',
    'capitalizeWords',
    'upper',
    'lower',
    'titleCase',
    'kebabCase',
    'snakeCase',
    'camelCase',
    'pascalCase',
    'clean',
    'initials',
  ] as const;

  it.each(stringToString)('%s returns an empty string for null, undefined and ""', name => {
    const fn = s[name] as (value: string | null | undefined) => string;
    expect(fn(null)).toBe('');
    expect(fn(undefined)).toBe('');
    expect(fn('')).toBe('');
  });

  it('padStart and padEnd treat missing text as empty but keep the number 0', () => {
    expect(s.padStart(undefined as unknown as string, 3, '*')).toBe('***');
    expect(s.padEnd(null as unknown as string, 2, '-')).toBe('--');
    expect(s.padStart(0 as unknown as string, 3, '0')).toBe('000');
    expect(s.padEnd(0 as unknown as string, 3, '.')).toBe('0..');
  });

  it('contains is false when either side is empty', () => {
    expect(s.contains('', 'a')).toBe(false);
    expect(s.contains('abc', '')).toBe(false);
    expect(s.contains('Abc', 'aB')).toBe(true);
    expect(s.contains('Abc', 'aB', true)).toBe(false);
  });

  it('replaceAll and truncate keep short or empty input intact', () => {
    expect(s.replaceAll('', 'a', 'b')).toBe('');
    expect(s.replaceAll('banana', 'an', '_')).toBe('b__a');
    expect(s.truncate('short', 10)).toBe('short');
  });
});

describe('string helpers: collections and defaults', () => {
  it('join stringifies elements and falls back to String() for non-arrays', () => {
    expect(s.join([1, 'a', true], '-')).toBe('1-a-true');
    expect(s.join(['x', 'y'])).toBe('x, y');
    expect(s.join('not-an-array' as unknown as unknown[])).toBe('not-an-array');
    expect(s.join(5 as unknown as unknown[])).toBe('5');
  });

  it('length counts arrays and strings and is 0 for anything else', () => {
    expect(s.length(['a', 'b'])).toBe(2);
    expect(s.length('abcd')).toBe(4);
    expect(s.length(42)).toBe(0);
    expect(s.length(null)).toBe(0);
    expect(s.length({ a: 1 })).toBe(0);
  });

  it('defaultVal returns the fallback for any falsy value', () => {
    expect(s.defaultVal('', 'x')).toBe('x');
    expect(s.defaultVal(null, 'x')).toBe('x');
    expect(s.defaultVal(0, 'x')).toBe('x');
    expect(s.defaultVal('value', 'x')).toBe('value');
    expect(s.defaultVal(undefined)).toBe('');
  });
});

describe('pluralize', () => {
  it('keeps the word for a count of 1', () => {
    expect(s.pluralize('cat', 1)).toBe('cat');
    expect(s.pluralize('person', 1, 'people')).toBe('person');
  });

  it('applies the regular English rules', () => {
    expect(s.pluralize('cat', 2)).toBe('cats');
    expect(s.pluralize('box', 5)).toBe('boxes');
    expect(s.pluralize('church', 2)).toBe('churches');
    expect(s.pluralize('city', 3)).toBe('cities');
    expect(s.pluralize('day', 3)).toBe('days');
  });

  it('prefers an explicit plural and ignores an options object', () => {
    expect(s.pluralize('child', 2, 'children')).toBe('children');
    expect(s.pluralize('cat', 2, { hash: {} })).toBe('cats');
  });
});
