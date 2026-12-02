/** The pure functions of the header numbering. */

import { describe, expect, it } from 'vitest';
import { advance, formatNumber, formatOf } from '../../../../src/plugins/remark/headers';

const counters = (...numbers: number[]): number[] =>
  Array.from({ length: 9 }, (_, index) => numbers[index] ?? 0);

describe('formatOf', () => {
  it.each([
    [{ 'level-1': 'a' }, 1, 'a'],
    [{ 'level-one': 'b' }, 1, 'b'],
    [{ level_nine: 'c' }, 9, 'c'],
    [{ 'level-1': 'first', 'level-one': 'second' }, 1, 'first'],
    [{ 'level-2': '' }, 2, ''],
    [{ 'level-1': 42 }, 1, '%n.'],
    [{}, 7, '%n.'],
    [{ 'level-1': 'Part\n  %n' }, 1, 'Part %n'],
  ])('%j, level %i: %j', (metadata, level, format) => {
    expect(formatOf(level, metadata)).toBe(format);
  });
});

describe('advance', () => {
  it('counts a header and restarts the levels below it', () => {
    const numbers = counters(1, 3, 5, 2);
    advance(numbers, 2, false);
    expect(numbers).toEqual(counters(1, 4));
  });

  it('restarts nothing with noReset', () => {
    const numbers = counters(1, 3, 5, 2);
    advance(numbers, 2, true);
    expect(numbers).toEqual(counters(1, 4, 5, 2));
  });
});

describe('formatNumber', () => {
  it.each([
    // One token
    ['%n.', 1, [3], '3.'],
    ['%o)', 1, [7], '7)'],
    ['%a %c %A', 1, [2], 'b b B'],
    ['%r %R', 1, [49], 'xlix XLIX'],
    ['(%a)', 1, [26], '(z)'],
    ['(%a) (%A)', 1, [28], '(ab) (AB)'],
    ['%02n %03n', 1, [7], '07 007'],
    ['%02n', 1, [123], '123'],
    ['%099n', 1, [1], '1'.padStart(20, '0')],
    ['%l1.%l2 %02l1', 2, [4, 5], '4.5 04'],
    ['%l9', 9, [1, 1, 1, 1, 1, 1, 1, 1, 6], '6'],
    // Relative levels
    ['%n.%s', 2, [3, 2], '2.3'],
    ['%i.%f.%t.%s.%n', 5, [1, 2, 3, 4, 5], '1.2.3.4.5'],
    ['%s.%n', 1, [3], '%s.3'],
    ['%t %f %i', 2, [3, 2], '%t %f %i'],
    // Written together
    ['(%n%a)', 4, [1, 1, 2, 3], '(2c)'],
    ['(%n%c%r)', 5, [1, 1, 2, 3, 4], '(2civ)'],
    ['%R%A', 2, [4, 2], 'IVB'],
    ['%02n%A', 2, [4, 2], '04B'],
    ['%n%a', 1, [3], '3c'],
    ['(%l3%a%r)', 5, [1, 1, 2, 3, 4], '(2civ)'],
    ['%n.%a-%r', 2, [4, 2], '2.b-ii'],
    // A skipped level
    ['%l1.%l2.%n', 3, [1, 0, 1], '1.0.1'],
    ['(%a%r)', 3, [1, 0, 1], '(0i)'],
    // Not tokens
    ['100% %x %l0 %02a %', 1, [1], '100% %x %l0 %02a %'],
    ['$& %n', 1, [1], '$& 1'],
    ['', 1, [1], ''],
  ])('%j, level %i of %j: %j', (format, level, numbers, printed) => {
    expect(formatNumber(format, level, counters(...numbers))).toBe(printed);
  });
});
