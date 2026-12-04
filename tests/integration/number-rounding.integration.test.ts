/**
 * T33: one rounding rule for every number helper. A half rounds away from zero
 * on the decimal value as written, never on its binary float.
 */
import { describe, it, expect } from 'vitest';
import { processLegalMarkdown } from '../../src/extensions/remark/legal-markdown-processor';
import { formatNumber, roundDecimal } from '../../src/extensions/helpers/number-helpers';

const render = async (body: string) => (await processLegalMarkdown(body)).content.trim();

// [value as written, decimals, rounded]
const TABLE: Array<[string, number, string]> = [
  ['26250.105', 2, '26250.11'],
  ['-26250.105', 2, '-26250.11'],
  ['1.005', 2, '1.01'],
  ['-1.005', 2, '-1.01'],
  ['2.675', 2, '2.68'],
  ['0.125', 2, '0.13'],
  ['8.345', 2, '8.35'],
  ['1234.5678', 2, '1234.57'],
  ['0.994999', 2, '0.99'],
  ['2.5', 0, '3'],
  ['-2.5', 0, '-3'],
  ['1.005', 3, '1.005'],
  ['1.0049', 3, '1.005'],
  ['0.0004', 2, '0.00'],
  ['-0.0004', 2, '0.00'],
];

const grouped = (fixed: string) => {
  const [int, frac] = fixed.split('.');
  const sign = int.startsWith('-') ? '-' : '';
  const digits = int.replace('-', '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return sign + digits + (frac !== undefined ? '.' + frac : '');
};

describe('one rounding rule through every helper', () => {
  describe.each(TABLE)('%s at %i decimals -> %s', (value, decimals, expected) => {
    it('round', async () => {
      expect(await render(`{{round ${value} ${decimals}}}`)).toBe(String(Number(expected)));
    });
    it('formatNumber', () => {
      expect(formatNumber(Number(value), decimals)).toBe(grouped(expected));
    });
    it('formatCurrency', async () => {
      const out = await render(`{{formatCurrency ${value} "USD" ${decimals}}}`);
      expect(out).toBe('$' + grouped(expected));
    });
    it('formatDollar / formatEuro / formatPound', async () => {
      expect(await render(`{{formatDollar ${value} ${decimals}}}`)).toBe('$' + grouped(expected));
      expect(await render(`{{formatEuro ${value} ${decimals}}}`)).toBe(grouped(expected) + ' €');
      expect(await render(`{{formatPound ${value} ${decimals}}}`)).toBe('£' + grouped(expected));
    });
    it('formatCurrency in a locale that goes through Intl', async () => {
      const out = await render(`{{formatCurrency ${value} "USD" ${decimals} "de"}}`);
      const digits = grouped(expected).replace('-', '');
      const plain = digits.replace(/[,.]/g, '');
      expect(out.replace(/[^0-9]/g, '')).toBe(plain);
      expect(out.includes('-')).toBe(expected.startsWith('-'));
    });
  });

  it('formatPercent shifts the decimal point before rounding', async () => {
    const percentTable: Array<[string, number, string]> = [
      ['0.01005', 2, '1.01%'],
      ['-0.01005', 2, '-1.01%'],
      ['0.2625', 1, '26.3%'],
      ['-0.2625', 1, '-26.3%'],
      ['0.00125', 2, '0.13%'],
      ['0.12345', 1, '12.3%'],
    ];
    for (const [value, decimals, expected] of percentTable) {
      expect(await render(`{{formatPercent ${value} ${decimals}}}`)).toBe(expected);
    }
  });

  it('numberToWords reads cents from the same rounding', async () => {
    expect(await render('{{numberToWords 26250.105}}')).toBe(
      'twenty six thousand two hundred fifty and eleven cents'
    );
    expect(await render('{{numberToWords 1.995}}')).toBe('two');
    expect(await render('{{numberToWords 1.005}}')).toBe('one and one cents');
  });

  it('the same amount reads the same in round and formatCurrency', async () => {
    expect(await render('{{round 26250.105 2}} {{formatCurrency 26250.105 "USD"}}')).toBe(
      '26250.11 $26,250.11'
    );
  });

  it('does not round without a decimals argument beyond the documented defaults', async () => {
    expect(await render('{{formatInteger 1234.99}}')).toBe('1,234');
    expect(await render('{{formatCurrency 1234.5 "USD"}}')).toBe('$1,234.50');
    expect(await render('{{round 12.5}}')).toBe('13');
  });

  it('roundDecimal handles exponent notation and negative places', () => {
    expect(roundDecimal(1e-7, 2)).toBe('0.00');
    expect(roundDecimal(1.5e21, 0)).toBe('1500000000000000000000');
    expect(roundDecimal(1250, -2)).toBe('1300');
    expect(roundDecimal(-1250, -2)).toBe('-1300');
  });
});
