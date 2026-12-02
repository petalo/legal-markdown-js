import {
  _stripOuterParentheses as stripOuterParentheses,
  _splitAtTopLevelOperator as splitAtTopLevelOperator,
  _preprocessConditionalExpression as preprocessConditionalExpression,
  _preprocessConditionalComparisons as preprocessConditionalComparisons,
} from '@extensions/template-loops';
import { renderText, renderTracked } from '../../utils/process-document';

// ---------------------------------------------------------------------------
// splitAtTopLevelOperator
// ---------------------------------------------------------------------------
describe('splitAtTopLevelOperator', () => {
  it('splits at ==', () => {
    expect(splitAtTopLevelOperator('a == b', '==')).toEqual(['a', 'b']);
  });

  it('splits at ||', () => {
    expect(splitAtTopLevelOperator('x || y', '||')).toEqual(['x', 'y']);
  });

  it('returns null when operator not found', () => {
    expect(splitAtTopLevelOperator('a + b', '==')).toBeNull();
  });

  it('returns null when left side is empty', () => {
    expect(splitAtTopLevelOperator('== b', '==')).toBeNull();
  });

  it('returns null when right side is empty', () => {
    expect(splitAtTopLevelOperator('a ==', '==')).toBeNull();
  });

  it('ignores operator inside parens', () => {
    expect(splitAtTopLevelOperator('(a == b) && c', '==')).toBeNull();
  });

  it('ignores operator inside single quotes', () => {
    const result = splitAtTopLevelOperator("'a == b' == c", '==');
    expect(result).toEqual(["'a == b'", 'c']);
  });

  it('ignores operator inside double quotes', () => {
    const result = splitAtTopLevelOperator('"a == b" == c', '==');
    expect(result).toEqual(['"a == b"', 'c']);
  });
});

// ---------------------------------------------------------------------------
// preprocessConditionalExpression
// ---------------------------------------------------------------------------
describe('preprocessConditionalExpression', () => {
  it('converts a == b', () => {
    expect(preprocessConditionalExpression('a == b')).toBe('(eq a b)');
  });

  it('converts a != b', () => {
    expect(preprocessConditionalExpression('a != b')).toBe('(neq a b)');
  });

  it('converts a > b', () => {
    expect(preprocessConditionalExpression('a > b')).toBe('(gt a b)');
  });

  it('converts a >= b', () => {
    expect(preprocessConditionalExpression('a >= b')).toBe('(gte a b)');
  });

  it('converts a < b', () => {
    expect(preprocessConditionalExpression('a < b')).toBe('(lt a b)');
  });

  it('converts a <= b', () => {
    expect(preprocessConditionalExpression('a <= b')).toBe('(lte a b)');
  });

  it('converts a || b', () => {
    expect(preprocessConditionalExpression('a || b')).toBe('(or a b)');
  });

  it('converts a && b', () => {
    expect(preprocessConditionalExpression('a && b')).toBe('(and a b)');
  });

  it('converts !flag (negation)', () => {
    expect(preprocessConditionalExpression('!flag')).toBe('(not flag)');
  });

  it('returns null for simple variable (no operator)', () => {
    expect(preprocessConditionalExpression('flag')).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(preprocessConditionalExpression('')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// preprocessConditionalComparisons
// ---------------------------------------------------------------------------
describe('preprocessConditionalComparisons', () => {
  it('transforms {{#if a == b}}', () => {
    expect(preprocessConditionalComparisons('{{#if a == b}}')).toBe('{{#if (eq a b)}}');
  });

  it('transforms {{#unless x > 5}}', () => {
    expect(preprocessConditionalComparisons('{{#unless x > 5}}')).toBe(
      '{{#unless (gt x 5)}}'
    );
  });

  it('leaves {{#if flag}} unchanged (no comparison)', () => {
    expect(preprocessConditionalComparisons('{{#if flag}}')).toBe('{{#if flag}}');
  });

  it('leaves already-parenthesized expressions unchanged', () => {
    expect(preprocessConditionalComparisons('{{#if (eq a b)}}')).toBe('{{#if (eq a b)}}');
  });

  it('transforms else if comparisons', () => {
    expect(preprocessConditionalComparisons('{{else if x != y}}')).toBe(
      '{{else if (neq x y)}}'
    );
  });

  it('handles multiple comparisons in one string', () => {
    const input = '{{#if a == b}}yes{{else if x > 1}}no{{/if}}';
    const result = preprocessConditionalComparisons(input);
    expect(result).toContain('{{#if (eq a b)}}');
    expect(result).toContain('{{else if (gt x 1)}}');
  });
});

// ---------------------------------------------------------------------------
// renderTemplate
// ---------------------------------------------------------------------------
describe('renderTemplate', () => {
  it('renders simple variable substitution via #each context', () => {
    const content = '{{#each people}}{{name}} {{/each}}';
    const result = renderText(content, { people: [{ name: 'Alice' }, { name: 'Bob' }] });
    expect(result).toContain('Alice');
    expect(result).toContain('Bob');
  });

  it('renders conditional blocks', () => {
    const content = '{{#if show}}visible{{/if}}';
    const result = renderText(content, { show: true });
    expect(result).toBe('visible');
  });

  it('renders conditional comparisons', () => {
    const content = '{{#if status == "active"}}yes{{/if}}';
    const result = renderText(content, { status: 'active' });
    expect(result).toBe('yes');
  });

  it('preserves unreferenced variables as mustache tags', () => {
    const result = renderText('Hello {{missing}}!', {});
    expect(result).toBe('Hello {{missing}}!');
  });

  it('provides loop context variables (@index, @first, @last)', () => {
    const content = '{{#each items}}{{@index}}:{{this}} {{/each}}';
    const result = renderText(content, { items: ['Apple', 'Banana'] });
    expect(result).toContain('0:Apple');
    expect(result).toContain('1:Banana');
  });
});

// ---------------------------------------------------------------------------
// renderTemplate - field tracking for {{.}} / {{this}} in loops
// ---------------------------------------------------------------------------
describe('renderTemplate – {{.}} field tracking', () => {
  it('wraps filled array items with imported-value span when tracking enabled', () => {
    const content = '{{#each items}}{{.}}{{/each}}';
    const result = renderTracked(content, { items: ['Alpha', 'Beta'] });
    expect(result).toContain('class="legal-field imported-value"');
    expect(result).toContain('Alpha');
    expect(result).toContain('Beta');
  });

  it('wraps empty array items with missing-value span when tracking enabled', () => {
    const content = '{{#each items}}{{.}}{{/each}}';
    const result = renderTracked(content, { items: ['', ''] });
    expect(result).toContain('class="legal-field missing-value"');
  });

  it('wraps mixed empty/filled items correctly when tracking enabled', () => {
    const content = '{{#each items}}{{.}}|{{/each}}';
    const result = renderTracked(content, { items: ['', 'Filled', ''] });
    expect(result).toContain('class="legal-field missing-value"');
    expect(result).toContain('class="legal-field imported-value"');
    expect(result).toContain('Filled');
  });

  it('returns raw values without spans when tracking disabled', () => {
    const content = '{{#each items}}{{.}}{{/each}}';
    const result = renderText(content, { items: ['Alpha', ''] });
    expect(result).not.toContain('legal-field');
    expect(result).not.toContain('<span');
    expect(result).toContain('Alpha');
  });

  it('handles {{this}} the same as {{.}} when tracking enabled', () => {
    const content = '{{#each items}}{{this}}{{/each}}';
    const result = renderTracked(content, { items: ['Workers compensation', ''] });
    expect(result).toContain('class="legal-field imported-value"');
    expect(result).toContain('class="legal-field missing-value"');
    expect(result).toContain('Workers compensation');
  });
});
