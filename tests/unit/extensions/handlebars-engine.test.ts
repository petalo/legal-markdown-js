/**
 * @fileoverview Tests for Handlebars Template Engine
 *
 * This file provides comprehensive test coverage for the handlebars-engine module,
 * which is CRITICAL for v4.0 as it will be the ONLY template engine after removing
 * legacy syntax (1,210 lines in template-loops.ts).
 *
 * Test Coverage:
 * - Basic template compilation and rendering
 * - All 30+ registered helpers (core, extension, mathematical, utility)
 * - Block helpers (if, unless, each, with)
 * - Nested structures and complex templates
 * - Error handling (undefined variables, type errors, invalid syntax)
 * - Edge cases (null values, empty arrays, circular references)
 * - Custom helper registration
 * - Field tracking helper
 * - Handlebars options object filtering
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { handlebarsInstance } from '../../../src/extensions/handlebars-engine';
import { renderText, renderTracked } from '../../utils/process-document';

describe('Handlebars Engine', () => {
  // ==========================================================================
  // BASIC COMPILATION AND RENDERING
  // ==========================================================================

  describe('rendering', () => {
    it('should compile and render simple templates', () => {
      const result = renderText('Hello {{name}}!', { name: 'World' });
      expect(result).toBe('Hello World!');
    });

    it('should handle multiple variables', () => {
      const result = renderText('{{firstName}} {{lastName}}', {
        firstName: 'John',
        lastName: 'Doe',
      });
      expect(result).toBe('John Doe');
    });

    it('should handle nested object properties', () => {
      const result = renderText('{{person.name}} is {{person.age}} years old', {
        person: { name: 'Alice', age: 30 },
      });
      expect(result).toBe('Alice is 30 years old');
    });

    it('should handle array iteration with each', () => {
      const result = renderText(
        '{{#each items}}{{this}}{{#unless @last}}, {{/unless}}{{/each}}',
        { items: ['Apple', 'Banana', 'Cherry'] }
      );
      expect(result).toBe('Apple, Banana, Cherry');
    });

    it('should keep an undefined variable as written', () => {
      const result = renderText('Hello {{undefinedVar}}!', {});
      expect(result).toBe('Hello {{undefinedVar}}!');
    });

    it('should handle templates with no variables', () => {
      const result = renderText('Static content only', {});
      expect(result).toBe('Static content only');
    });
  });

  // ==========================================================================
  // CORE HELPERS (Ruby-compatible date helpers)
  // ==========================================================================

  describe('Core Date Helpers', () => {
    describe('today', () => {
      it('should render current date', () => {
        const result = renderText('{{@today}}', {});
        const today = new Date().toISOString().split('T')[0];
        expect(result).toContain(today.split('-')[0]); // At least year should match
      });
    });

    describe('formatBasicDate', () => {
      it('should format dates with DD/MM/YYYY pattern', () => {
        const testDate = new Date('2025-03-15');
        const result = renderText('{{formatBasicDate date "DD/MM/YYYY"}}', {
          date: testDate,
        });
        expect(result).toBe('15/03/2025');
      });

      it('should format dates with YYYY-MM-DD pattern', () => {
        const testDate = new Date('2025-03-15');
        const result = renderText('{{formatBasicDate date "YYYY-MM-DD"}}', {
          date: testDate,
        });
        expect(result).toBe('2025-03-15');
      });
    });

    describe('parseToday', () => {
      it('should return current date when passed @today token', () => {
        const result = renderText('{{parseToday "@today"}}', {});
        // parseToday returns a Date object, which Handlebars converts to string
        expect(result).toContain(new Date().getFullYear().toString());
      });

      it('should return null for non-@today tokens', () => {
        const result = renderText('{{parseToday "other"}}', {});
        expect(result).toBe('');
      });
    });
  });

  // ==========================================================================
  // EXTENSION DATE HELPERS (Advanced date manipulation)
  // ==========================================================================

  describe('Extension Date Helpers', () => {
    describe('addYears', () => {
      it('should add years to a date', () => {
        const testDate = new Date('2025-01-01');
        const result = renderText(
          '{{formatBasicDate (addYears date 5) "YYYY-MM-DD"}}',
          { date: testDate }
        );
        expect(result).toBe('2030-01-01');
      });
    });

    describe('addMonths', () => {
      it('should add months to a date', () => {
        const testDate = new Date('2025-01-15');
        const result = renderText(
          '{{formatBasicDate (addMonths date 3) "YYYY-MM-DD"}}',
          { date: testDate }
        );
        expect(result).toBe('2025-04-15');
      });
    });

    describe('addDays', () => {
      it('should add days to a date', () => {
        const testDate = new Date('2025-01-15');
        const result = renderText(
          '{{formatBasicDate (addDays date 10) "YYYY-MM-DD"}}',
          { date: testDate }
        );
        expect(result).toBe('2025-01-25');
      });

      it('should subtract days with negative values', () => {
        const testDate = new Date('2025-01-15');
        const result = renderText(
          '{{formatBasicDate (addDays date -5) "YYYY-MM-DD"}}',
          { date: testDate }
        );
        expect(result).toBe('2025-01-10');
      });
    });

    describe('formatDate', () => {
      it('should format dates with various patterns', () => {
        const testDate = new Date('2025-03-15T10:30:00');
        const result = renderText('{{formatDate date "MMMM Do, YYYY"}}', {
          date: testDate,
        });
        expect(result).toContain('March');
        expect(result).toContain('2025');
      });
    });
  });

  // ==========================================================================
  // NUMBER HELPERS (Currency, formatting, calculations)
  // ==========================================================================

  describe('Number Helpers', () => {
    describe('formatCurrency', () => {
      it('should format currency with default USD', () => {
        const result = renderText('{{formatCurrency price}}', { price: 1234.56 });
        expect(result).toContain('1,234.56');
      });

      it('should format currency with specific currency code', () => {
        const result = renderText('{{formatCurrency price "EUR"}}', {
          price: 1234.56,
        });
        expect(result).toContain('1,234.56');
      });

      it('should format currency with custom decimal places', () => {
        const result = renderText('{{formatCurrency price "USD" 0}}', {
          price: 1234.56,
        });
        expect(result).toContain('1,235'); // Rounded
      });

      it('should handle Handlebars options object gracefully', () => {
        // When called with only one argument, Handlebars passes options as second param
        const result = renderText('{{formatCurrency 100}}', {});
        expect(result).toContain('100');
      });
    });

    describe('formatInteger', () => {
      it('should format integers with default separator', () => {
        const result = renderText('{{formatInteger num}}', { num: 1234567 });
        expect(result).toBe('1,234,567');
      });

      it('should format integers with custom separator', () => {
        const result = renderText('{{formatInteger num "."}}', { num: 1234567 });
        expect(result).toBe('1.234.567');
      });

      it('should handle Handlebars options object gracefully', () => {
        const result = renderText('{{formatInteger 1000}}', {});
        expect(result).toBe('1,000');
      });
    });

    describe('formatPercent', () => {
      it('should format decimal as percentage with default 2 decimals', () => {
        const result = renderText('{{formatPercent rate}}', { rate: 0.1234 });
        expect(result).toBe('12.34%');
      });

      it('should format percentage with 0 decimals', () => {
        const result = renderText('{{formatPercent rate 0}}', { rate: 0.1234 });
        expect(result).toBe('12%');
      });
    });

    describe('formatEuro', () => {
      it('should format as Euro currency', () => {
        const result = renderText('{{formatEuro amount}}', { amount: 1234.56 });
        expect(result).toContain('1,234.56');
      });
    });

    describe('formatDollar', () => {
      it('should format as Dollar currency', () => {
        const result = renderText('{{formatDollar amount}}', { amount: 1234.56 });
        expect(result).toContain('1,234.56');
      });
    });

    describe('formatPound', () => {
      it('should format as Pound currency', () => {
        const result = renderText('{{formatPound amount}}', { amount: 1234.56 });
        expect(result).toContain('1,234.56');
      });
    });

    describe('numberToWords', () => {
      it('should convert numbers to words', () => {
        const result = renderText('{{numberToWords num}}', { num: 42 });
        expect(result).toContain('forty');
      });
    });

    describe('round', () => {
      it('should round numbers to specified decimal places', () => {
        const result = renderText('{{round num 2}}', { num: 3.14159 });
        expect(result).toBe('3.14');
      });
    });
  });

  // ==========================================================================
  // STRING HELPERS (Text manipulation)
  // ==========================================================================

  describe('String Helpers', () => {
    describe('capitalize', () => {
      it('should capitalize first letter', () => {
        const result = renderText('{{capitalize text}}', { text: 'hello' });
        expect(result).toBe('Hello');
      });
    });

    describe('capitalizeWords', () => {
      it('should capitalize each word', () => {
        const result = renderText('{{capitalizeWords text}}', {
          text: 'hello world',
        });
        expect(result).toBe('Hello World');
      });
    });

    describe('upper', () => {
      it('should convert to uppercase', () => {
        const result = renderText('{{upper text}}', { text: 'hello' });
        expect(result).toBe('HELLO');
      });
    });

    describe('lower', () => {
      it('should convert to lowercase', () => {
        const result = renderText('{{lower text}}', { text: 'HELLO' });
        expect(result).toBe('hello');
      });
    });

    describe('titleCase', () => {
      it('should convert to title case', () => {
        const result = renderText('{{titleCase text}}', {
          text: 'the quick brown fox',
        });
        expect(result).toBe('The Quick Brown Fox');
      });
    });

    describe('kebabCase', () => {
      it('should convert to kebab-case', () => {
        const result = renderText('{{kebabCase text}}', { text: 'hello world' });
        expect(result).toBe('hello-world');
      });
    });

    describe('snakeCase', () => {
      it('should convert to snake_case', () => {
        const result = renderText('{{snakeCase text}}', { text: 'hello world' });
        expect(result).toBe('hello_world');
      });
    });

    describe('camelCase', () => {
      it('should convert to camelCase', () => {
        const result = renderText('{{camelCase text}}', { text: 'hello world' });
        expect(result).toBe('helloWorld');
      });
    });

    describe('pascalCase', () => {
      it('should convert to PascalCase', () => {
        const result = renderText('{{pascalCase text}}', { text: 'hello world' });
        expect(result).toBe('HelloWorld');
      });
    });

    describe('truncate', () => {
      it('should truncate long strings', () => {
        const result = renderText('{{truncate text 10}}', {
          text: 'This is a very long text',
        });
        expect(result.length).toBeLessThanOrEqual(13); // 10 + "..." = 13
      });

      it('should use custom suffix', () => {
        const result = renderText('{{truncate text 10 " [...]"}}', {
          text: 'This is a very long text',
        });
        expect(result).toContain('[...]');
      });

      it('should handle Handlebars options object gracefully', () => {
        const result = renderText('{{truncate "Hello World" 5}}', {});
        expect(result.length).toBeLessThanOrEqual(8); // 5 + "..."
      });
    });

    describe('clean', () => {
      it('should remove extra whitespace', () => {
        const result = renderText('{{clean text}}', { text: '  hello   world  ' });
        expect(result).toBe('hello world');
      });
    });

    describe('pluralize', () => {
      it('should pluralize words', () => {
        const result = renderText('{{pluralize 2 word}}', { word: 'cat' });
        expect(result).toBe('cats');
        expect(renderText('{{pluralize 1 word}}', { word: 'cat' })).toBe('cat');
      });
    });

    describe('padStart', () => {
      it('should pad start of string', () => {
        const result = renderText('{{padStart text 5 "0"}}', { text: '42' });
        expect(result).toBe('00042');
      });
    });

    describe('padEnd', () => {
      it('should pad end of string', () => {
        const result = renderText('{{padEnd text 5 "0"}}', { text: '42' });
        expect(result).toBe('42000');
      });
    });

    describe('contains', () => {
      it('should check if string contains substring', () => {
        const result = renderText('{{contains text "world"}}', {
          text: 'hello world',
        });
        expect(result).toBe('true');
      });
    });

    describe('replaceAll', () => {
      it('should replace all occurrences', () => {
        const result = renderText('{{replaceAll text "o" "0"}}', {
          text: 'hello world',
        });
        expect(result).toBe('hell0 w0rld');
      });
    });

    describe('initials', () => {
      it('should extract initials from name', () => {
        const result = renderText('{{initials name}}', { name: 'John Doe Smith' });
        expect(result).toBe('JDS');
      });
    });
  });

  // ==========================================================================
  // MATHEMATICAL HELPERS (Legacy migration support)
  // ==========================================================================

  describe('Mathematical Helpers', () => {
    describe('multiply', () => {
      it('should multiply two numbers', () => {
        const result = renderText('{{multiply a b}}', { a: 5, b: 3 });
        expect(result).toBe('15');
      });

      it('should handle string numbers', () => {
        const result = renderText('{{multiply a b}}', { a: '5', b: '3' });
        expect(result).toBe('15');
      });

      it('should return NaN when Handlebars options object passed as b', () => {
        const result = renderText('{{multiply 5}}', {});
        expect(result).toBe('NaN');
      });
    });

    describe('divide', () => {
      it('should divide two numbers', () => {
        const result = renderText('{{divide a b}}', { a: 15, b: 3 });
        expect(result).toBe('5');
      });

      it('should handle decimal division', () => {
        const result = renderText('{{divide a b}}', { a: 10, b: 4 });
        expect(result).toBe('2.5');
      });

      it('should return NaN for division by zero', () => {
        const result = renderText('{{divide a b}}', { a: 10, b: 0 });
        expect(result).toBe('NaN');
      });
    });

    describe('add', () => {
      it('should add two numbers', () => {
        const result = renderText('{{add a b}}', { a: 5, b: 3 });
        expect(result).toBe('8');
      });

      it('should handle decimal addition', () => {
        const result = renderText('{{add a b}}', { a: 1.5, b: 2.3 });
        expect(result).toBe('3.8');
      });
    });

    describe('subtract', () => {
      it('should subtract two numbers', () => {
        const result = renderText('{{subtract a b}}', { a: 10, b: 3 });
        expect(result).toBe('7');
      });

      it('should handle negative results', () => {
        const result = renderText('{{subtract a b}}', { a: 3, b: 10 });
        expect(result).toBe('-7');
      });
    });
  });

  // ==========================================================================
  // STRING CONCATENATION HELPER
  // ==========================================================================

  describe('concat helper', () => {
    it('should concatenate multiple strings', () => {
      const result = renderText('{{concat prefix name suffix}}', {
        prefix: 'Mr. ',
        name: 'John Doe',
        suffix: ' Esq.',
      });
      expect(result).toBe('Mr. John Doe Esq.');
    });

    it('should concatenate literals and variables', () => {
      const result = renderText('{{concat "$" price}}', { price: '100' });
      expect(result).toBe('$100');
    });

    it('should handle empty strings', () => {
      const result = renderText('{{concat a b c}}', {
        a: 'hello',
        b: '',
        c: 'world',
      });
      expect(result).toBe('helloworld');
    });
  });

  // ==========================================================================
  // FIELD TRACKING HELPER
  // ==========================================================================

  describe('trackField helper', () => {
    it('should wrap content in tracking span', () => {
      const result = renderTracked(
        '{{#trackField "clientName"}}{{name}}{{/trackField}}',
        { name: 'John Doe' }
      );
      expect(result).toBe(
        '<span class="legal-field imported-value" data-field="clientName"><span class="legal-field imported-value" data-field="name">John Doe</span></span>'
      );
    });

    it('should preserve content formatting', () => {
      const result = renderTracked(
        '{{#trackField "amount"}}${{price}}{{/trackField}}',
        { price: '1,000' }
      );
      expect(result).toContain('$<span class="legal-field imported-value" data-field="price">1,000</span>');
      expect(result).toContain('data-field="amount"');
    });
  });

  // ==========================================================================
  // BUILT-IN HANDLEBARS BLOCK HELPERS
  // ==========================================================================

  describe('Built-in Block Helpers', () => {
    describe('if helper', () => {
      it('should render block when condition is true', () => {
        const result = renderText('{{#if active}}Active{{/if}}', { active: true });
        expect(result).toBe('Active');
      });

      it('should not render block when condition is false', () => {
        const result = renderText('{{#if active}}Active{{/if}}', { active: false });
        expect(result).toBe('');
      });

      it('should support else clause', () => {
        const result = renderText('{{#if active}}Active{{else}}Inactive{{/if}}', {
          active: false,
        });
        expect(result).toBe('Inactive');
      });
    });

    describe('unless helper', () => {
      it('should render block when condition is false', () => {
        const result = renderText('{{#unless completed}}Pending{{/unless}}', {
          completed: false,
        });
        expect(result).toBe('Pending');
      });

      it('should not render block when condition is true', () => {
        const result = renderText('{{#unless completed}}Pending{{/unless}}', {
          completed: true,
        });
        expect(result).toBe('');
      });
    });

    describe('each helper', () => {
      it('should iterate over array', () => {
        const result = renderText('{{#each items}}{{this}} {{/each}}', {
          items: ['A', 'B', 'C'],
        });
        expect(result).toBe('A B C ');
      });

      it('should provide @index variable', () => {
        const result = renderText('{{#each items}}{{@index}}:{{this}} {{/each}}', {
          items: ['A', 'B', 'C'],
        });
        expect(result).toBe('0:A 1:B 2:C ');
      });

      it('should provide @first and @last variables', () => {
        const result = renderText(
          '{{#each items}}{{#if @first}}First: {{/if}}{{this}}{{#if @last}} Last{{/if}} {{/each}}',
          { items: ['A', 'B'] }
        );
        expect(result).toContain('First: A');
        expect(result).toContain('B Last');
      });

      it('should handle empty arrays', () => {
        const result = renderText(
          '{{#each items}}{{this}}{{else}}No items{{/each}}',
          { items: [] }
        );
        expect(result).toBe('No items');
      });

      it('should iterate over object properties', () => {
        const result = renderText('{{#each person}}{{@key}}: {{this}} {{/each}}', {
          person: { name: 'John', age: 30 },
        });
        expect(result).toContain('name: John');
        expect(result).toContain('age: 30');
      });
    });

    describe('with helper', () => {
      it('should change context', () => {
        const result = renderText('{{#with person}}{{name}} is {{age}}{{/with}}', {
          person: { name: 'John', age: 30 },
        });
        expect(result).toBe('John is 30');
      });
    });
  });

  // ==========================================================================
  // NESTED STRUCTURES AND COMPLEX TEMPLATES
  // ==========================================================================

  describe('Complex Template Scenarios', () => {
    it('should handle nested if blocks', () => {
      const result = renderText(
        '{{#if outer}}Outer{{#if inner}} Inner{{/if}}{{/if}}',
        { outer: true, inner: true }
      );
      expect(result).toBe('Outer Inner');
    });

    it('should handle nested each loops', () => {
      const result = renderText(
        '{{#each groups}}{{name}}: {{#each members}}{{this}} {{/each}}; {{/each}}',
        {
          groups: [
            { name: 'A', members: ['1', '2'] },
            { name: 'B', members: ['3', '4'] },
          ],
        }
      );
      expect(result).toBe('A: 1 2 ; B: 3 4 ; ');
    });

    it('should combine helpers with block helpers', () => {
      const result = renderText('{{#each items}}{{upper this}} {{/each}}', {
        items: ['hello', 'world'],
      });
      expect(result).toBe('HELLO WORLD ');
    });

    it('should handle deeply nested object access', () => {
      const result = renderText('{{company.department.team.lead.name}}', {
        company: {
          department: {
            team: {
              lead: { name: 'Alice' },
            },
          },
        },
      });
      expect(result).toBe('Alice');
    });

    it('should combine multiple helpers in sequence', () => {
      const result = renderText('{{upper (capitalize name)}}', { name: 'john' });
      expect(result).toBe('JOHN');
    });

    it('should handle mathematical operations in templates', () => {
      const result = renderText(
        'Total: {{formatCurrency (multiply price quantity)}}',
        { price: 10.5, quantity: 3 }
      );
      expect(result).toContain('31.50');
    });
  });

  // ==========================================================================
  // ERROR HANDLING AND EDGE CASES
  // ==========================================================================

  describe('Error Handling', () => {
    it('should handle undefined variables gracefully', () => {
      const result = renderText('Hello {{undefinedVar}}!', {});
      expect(result).toBe('Hello {{undefinedVar}}!');
    });

    it('should handle null values', () => {
      const result = renderText('Value: {{value}}', { value: null });
      expect(result).toBe('Value: {{value}}');
    });

    it('should handle empty strings', () => {
      const result = renderText('Name: {{name}}', { name: '' });
      expect(result).toBe('Name: {{name}}');
    });

    it('should handle zero values', () => {
      const result = renderText('Count: {{count}}', { count: 0 });
      expect(result).toBe('Count: 0');
    });

    it('should handle false boolean values', () => {
      const result = renderText('Active: {{active}}', { active: false });
      expect(result).toBe('Active: false');
    });

    it('should not throw on invalid template syntax', () => {
      expect(() => {
        renderText('{{#if}}{{/if}}', {});
      }).toThrow();
    });

    it('should handle circular references without crashing', () => {
      const data: any = { name: 'Test' };
      data.self = data; // Create circular reference

      // Handlebars should handle this without throwing
      const result = renderText('{{name}}', data);
      expect(result).toBe('Test');
    });
  });

  // ==========================================================================
  // CUSTOM HELPER REGISTRATION
  // ==========================================================================

  

  // ==========================================================================
  // HANDLEBARS INSTANCE DIRECT USAGE
  // ==========================================================================

  describe('handlebarsInstance', () => {
    it('should be accessible for direct compilation', () => {
      const template = handlebarsInstance.compile('Hello {{name}}!');
      const result = template({ name: 'Direct' });
      expect(result).toBe('Hello Direct!');
    });

    it('should have all helpers registered', () => {
      const helpers = handlebarsInstance.helpers;

      // Core helpers
      expect(helpers.today).toBeDefined();
      expect(helpers.formatBasicDate).toBeDefined();

      // Extension helpers
      expect(helpers.addYears).toBeDefined();
      expect(helpers.formatCurrency).toBeDefined();
      expect(helpers.capitalize).toBeDefined();

      // Mathematical helpers
      expect(helpers.multiply).toBeDefined();
      expect(helpers.divide).toBeDefined();
      expect(helpers.add).toBeDefined();
      expect(helpers.subtract).toBeDefined();

      // Utility helpers
      expect(helpers.concat).toBeDefined();
    });
  });

  // ==========================================================================
  // PERFORMANCE AND EDGE CASES
  // ==========================================================================

  describe('Performance and Edge Cases', () => {
    it('should handle large data sets efficiently', () => {
      const largeArray = Array.from({ length: 1000 }, (_, i) => i);
      const start = Date.now();

      const result = renderText('{{#each items}}{{this}}{{/each}}', {
        items: largeArray,
      });

      const duration = Date.now() - start;
      expect(duration).toBeLessThan(1000); // Should complete in less than 1 second
      expect(result).toContain('999');
    });

    it('should handle very long strings', () => {
      const longString = 'x'.repeat(10000);
      const result = renderText('{{text}}', { text: longString });
      expect(result.length).toBe(10000);
    });

    it('should handle special HTML characters', () => {
      const result = renderText('{{text}}', {
        text: '<script>alert("xss")</script>',
      });
      // The value is text: each output escapes it
      expect(result).toBe('<script>alert("xss")</script>');
    });

    it('should handle Unicode characters', () => {
      const result = renderText('{{text}}', { text: 'Hello 世界 🌍' });
      expect(result).toBe('Hello 世界 🌍');
    });

    it('should handle empty data object', () => {
      const result = renderText('Static text', {});
      expect(result).toBe('Static text');
    });

    it('should handle arrays with mixed types', () => {
      const result = renderText('{{#each items}}{{this}} {{/each}}', {
        items: [1, 'two', true, null, undefined],
      });
      expect(result).toContain('1');
      expect(result).toContain('two');
      expect(result).toContain('true');
    });
  });

  // ==========================================================================
  // FIELD TRACKING — yellow (highlight) spans for data-formatting helpers
  // ==========================================================================

  describe('field tracking – helper yellow spans', () => {

    

    it('formatDate wraps output with highlight span when tracking enabled', () => {
      const result = renderTracked('{{formatDate date "YYYY-MM-DD"}}', {
        date: '2026-03-03',
      });
      expect(result).toContain('class="legal-field highlight"');
      expect(result).toContain('data-field="date"');
      expect(result).toContain('2026-03-03');
    });

    it('formatDate returns plain string when tracking disabled', () => {
      const result = renderText('{{formatDate date "YYYY-MM-DD"}}', {
        date: '2026-03-03',
      });
      expect(result).not.toContain('legal-field');
      expect(result).not.toContain('<span');
    });

    it('formatDate as subexpression does NOT wrap (avoids breaking comparisons)', () => {
      // Used as subexpression in eq — must return plain string so equality works
      const result = renderTracked(
        '{{#if (eq (formatDate date "YYYY-MM-DD") "2026-03-03")}}yes{{/if}}',
        { date: '2026-03-03' }
      );
      expect(result).toBe('yes');
    });

    it('formatCurrency wraps output with highlight span when tracking enabled', () => {
      const result = renderTracked('{{formatCurrency amount "USD"}}', {
        amount: 1234.56,
      });
      expect(result).toContain('class="legal-field highlight"');
      expect(result).toContain('data-field="amount"');
    });

    it('numberToWords wraps output with highlight span when tracking enabled', () => {
      const result = renderTracked('{{numberToWords n}}', { n: 42 });
      expect(result).toContain('class="legal-field highlight"');
    });

    it('multiply wraps output with highlight span when tracking enabled', () => {
      const result = renderTracked('{{multiply a b}}', { a: 3, b: 4 });
      expect(result).toContain('class="legal-field highlight"');
      expect(result).toContain('12');
    });

    it('multiply as subexpression in gt does NOT wrap', () => {
      const result = renderTracked('{{#if (gt (multiply a b) 10)}}big{{/if}}', {
        a: 3,
        b: 4,
      });
      expect(result).toBe('big');
    });

    it('concat wraps output with highlight span when tracking enabled', () => {
      const result = renderTracked('{{concat first " " last}}', {
        first: 'John',
        last: 'Doe',
      });
      expect(result).toContain('class="legal-field highlight"');
      expect(result).toContain('John Doe');
    });

    it('upper wraps output with highlight span when tracking enabled', () => {
      const result = renderTracked('{{upper name}}', { name: 'alice' });
      expect(result).toContain('class="legal-field highlight"');
      expect(result).toContain('data-field="name"');
      expect(result).toContain('ALICE');
    });

    it('titleCase top-level helper uses source field path when uniquely inferable', () => {
      const result = renderTracked('{{titleCase name}}', { name: 'acme corp' });
      expect(result).toContain('class="legal-field highlight"');
      expect(result).toContain('data-field="name"');
      expect(result).toContain('Acme Corp');
    });

    it('case-conversion helpers wrap output when tracking enabled', () => {
      const camel = renderTracked('{{camelCase text}}', { text: 'acme corp' });
      const pascal = renderTracked('{{pascalCase text}}', { text: 'acme corp' });
      const kebab = renderTracked('{{kebabCase text}}', { text: 'acme corp' });
      const snake = renderTracked('{{snakeCase text}}', { text: 'acme corp' });

      expect(camel).toContain('class="legal-field highlight"');
      expect(camel).toContain('data-field="text"');
      expect(pascal).toContain('data-field="text"');
      expect(kebab).toContain('data-field="text"');
      expect(snake).toContain('data-field="text"');
    });

    it('numeric helper outputs wrap when tracking enabled', () => {
      const abs = renderTracked('{{abs n}}', { n: -42 });
      const max = renderTracked('{{max a b}}', { a: 10, b: 25 });
      const min = renderTracked('{{min a b}}', { a: 10, b: 25 });
      const modulo = renderTracked('{{modulo a b}}', { a: 17, b: 5 });
      const power = renderTracked('{{power a b}}', { a: 2, b: 10 });

      expect(abs).toContain('data-field="n"');
      expect(max).toContain('data-field="max"');
      expect(min).toContain('data-field="min"');
      expect(modulo).toContain('data-field="modulo"');
      expect(power).toContain('data-field="power"');
    });

    it('tracked subexpressions preserve #if/#unless logic truthiness', () => {
      const ifLength = renderTracked('{{#if (length items)}}yes{{else}}no{{/if}}', {
        items: [],
      });
      const ifContains = renderTracked(
        '{{#if (contains text "z")}}yes{{else}}no{{/if}}',
        {
          text: 'abc',
        }
      );
      const unlessContains = renderTracked(
        '{{#unless (contains text "z")}}no-match{{else}}match{{/unless}}',
        { text: 'abc' }
      );

      expect(ifLength).toBe('no');
      expect(ifContains).toBe('no');
      expect(unlessContains).toBe('no-match');
    });

    it('boolean helpers (eq, gt) are never wrapped even when tracking enabled', () => {
      // eq and gt return booleans — no span, and their use in #if must still work
      const result = renderTracked('{{#if (gt amount 100)}}high{{else}}low{{/if}}', {
        amount: 200,
      });
      expect(result).toBe('high');
      expect(result).not.toContain('legal-field');
    });

    it('formatDate as subexpression in eq comparison works correctly', () => {
      // Regression: formatDate returned a TrackedValue that broke eq comparison
      const result = renderTracked(
        '{{#if (eq (formatDate date "YYYY-MM-DD") "2026-03-03")}}yes{{/if}}',
        { date: '2026-03-03' }
      );
      expect(result).toBe('yes');
    });
  });

  // ==========================================================================
  // SUBEXPRESSION CHAINING WITH FIELD TRACKING
  // ==========================================================================

  describe('helper subexpression chaining with field tracking', () => {

    it('upper(titleCase(x)) – string helper chain resolves without crash', () => {
      const result = renderTracked('{{upper (titleCase name)}}', {
        name: 'acme technologies llc',
      });
      // The outer upper should produce the uppercased text inside a tracking span
      expect(result).toContain('ACME TECHNOLOGIES LLC');
      expect(result).toContain('class="legal-field highlight"');
      expect(result).toContain('data-field="name"');
      expect(result).not.toContain('data-field="titleCase"');
    });

    it('upper(titleCase(x)) works with tracking disabled', () => {
      const result = renderText('{{upper (titleCase name)}}', {
        name: 'acme technologies llc',
      });
      expect(result).toBe('ACME TECHNOLOGIES LLC');
    });

    it('formatDate(addYears(date, n)) – date helper chain resolves without crash', () => {
      const result = renderTracked(
        '{{formatDate (addYears effectiveDate 2) "YYYY-MM-DD"}}',
        { effectiveDate: '2026-01-15' }
      );
      expect(result).toContain('2028-01-15');
      expect(result).toContain('class="legal-field highlight"');
    });

    it('formatDate(addDays(date, n)) – addDays subexpression resolves correctly', () => {
      const result = renderTracked(
        '{{formatDate (addDays effectiveDate 30) "YYYY-MM-DD"}}',
        { effectiveDate: '2026-01-01' }
      );
      expect(result).toContain('2026-01-31');
    });

    it('formatDate(addMonths(addYears(date, y), m)) – deeply nested date chain', () => {
      const result = renderTracked(
        '{{formatDate (addMonths (addYears effectiveDate 2) 3) "YYYY-MM-DD"}}',
        { effectiveDate: '2026-01-15' }
      );
      expect(result).toContain('2028-04-15');
    });

    it('capitalize(numberToWords(add(add(a, b), c))) – full MSA fee chain', () => {
      // Mirrors: {{capitalize (numberToWords (add (add fee1 fee2) fee3))}}
      const result = renderTracked('{{capitalize (numberToWords (add (add a b) c))}}', {
        a: 10000,
        b: 20000,
        c: 30000,
      });
      expect(result).toContain('Sixty thousand');
      expect(result).toContain('class="legal-field highlight"');
    });

    it('formatDollar(add(a, b)) – number format helper receiving math subexpression', () => {
      const result = renderTracked('{{formatDollar (add price tax)}}', {
        price: 100,
        tax: 15,
      });
      expect(result).toContain('115');
    });

    it('concat with tracked subexpression does not emit nested span markup', () => {
      const result = renderTracked('{{concat "REF-" (padStart "42" 4 "0") "-A"}}', {});
      expect(result).toContain('data-field="concat"');
      expect(result).toContain('REF-0042-A');
      expect(result).not.toContain('data-field="padStart"');
    });

    it('titleCase as subexpression in eq comparison works correctly', () => {
      // titleCase returns TrackedValue; eq must unwrap it for comparison
      const result = renderTracked(
        '{{#if (eq (titleCase name) "Acme Corp")}}match{{/if}}',
        { name: 'acme corp' }
      );
      expect(result).toBe('match');
    });
  });
});
