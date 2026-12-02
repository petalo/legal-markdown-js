/** Fields in a document: values, paths, dates, helpers and tracking. */

import { describe, it, expect } from 'vitest';
import { documentProcessor } from '../../../utils/process-document';

describe('Template Fields Plugin', () => {


  // ==========================================================================
  // SIMPLE VARIABLE SUBSTITUTION
  // ==========================================================================

  describe('Simple Variable Substitution', () => {
    it('should replace simple variable', async () => {
      const processor = documentProcessor({
          metadata: { name: 'John Doe' },
        });

      const result = await processor.process('Hello {{name}}!');
      expect(result.toString().trim()).toBe('Hello John Doe!');
    });

    it('should replace multiple variables', async () => {
      const processor = documentProcessor({
          metadata: { firstName: 'John', lastName: 'Doe' },
        });

      const result = await processor.process('{{firstName}} {{lastName}}');
      expect(result.toString().trim()).toBe('John Doe');
    });

    it('should handle variables with numbers', async () => {
      const processor = documentProcessor({
          metadata: { amount: 1234, quantity: 5 },
        });

      const result = await processor.process('Amount: {{amount}}, Quantity: {{quantity}}');
      expect(result.toString().trim()).toContain('1234');
      expect(result.toString().trim()).toContain('5');
    });

    it('should handle boolean values', async () => {
      const processor = documentProcessor({
          metadata: { active: true, archived: false },
        });

      const result = await processor.process('Active: {{active}}, Archived: {{archived}}');
      expect(result.toString().trim()).toContain('true');
      expect(result.toString().trim()).toContain('false');
    });

    it('should handle date values', async () => {
      const date = new Date('2025-03-15');
      const processor = documentProcessor({
          metadata: { contractDate: date },
        });

      const result = await processor.process('Date: {{contractDate}}');
      // Use ISO format to avoid timezone issues
      expect(result.toString().trim()).toContain(date.toISOString().split('T')[0]);
    });

    it('should preserve template pattern for undefined variables', async () => {
      const processor = documentProcessor({
          metadata: {},
        });

      const result = await processor.process('Hello {{undefinedVar}}!');
      expect(result.toString().trim()).toBe('Hello {{undefinedVar}}!');
    });

    it('should preserve template pattern for null values', async () => {
      const processor = documentProcessor({
          metadata: { value: null },
        });

      const result = await processor.process('Value: {{value}}');
      expect(result.toString().trim()).toBe('Value: {{value}}');
    });

    it('should preserve template pattern for empty strings', async () => {
      const processor = documentProcessor({
          metadata: { name: '' },
        });

      const result = await processor.process('Name: {{name}}');
      expect(result.toString().trim()).toBe('Name: {{name}}');
    });
  });

  // ==========================================================================
  // NESTED OBJECT ACCESS
  // ==========================================================================

  describe('Nested Object Access', () => {
    it('should resolve nested object properties', async () => {
      const processor = documentProcessor({
          metadata: {
            client: {
              name: 'ACME Corp',
              contact: {
                email: 'info@acme.com',
              },
            },
          },
        });

      const result = await processor.process('{{client.name}} - {{client.contact.email}}');
      expect(result.toString().trim()).toBe('ACME Corp - info@acme.com');
    });

    it('should handle deeply nested properties', async () => {
      const processor = documentProcessor({
          metadata: {
            company: {
              department: {
                team: {
                  lead: {
                    name: 'Alice',
                  },
                },
              },
            },
          },
        });

      const result = await processor.process('Lead: {{company.department.team.lead.name}}');
      expect(result.toString().trim()).toBe('Lead: Alice');
    });

    it('should handle missing intermediate properties', async () => {
      const processor = documentProcessor({
          metadata: {
            client: {
              name: 'ACME Corp',
            },
          },
        });

      const result = await processor.process('Email: {{client.contact.email}}');
      expect(result.toString().trim()).toBe('Email: {{client.contact.email}}');
    });
  });

  // ==========================================================================
  // ARRAY ACCESS
  // ==========================================================================

  describe('Array Access', () => {
    it('should access array elements by index', async () => {
      const processor = documentProcessor({
          metadata: {
            parties: ['Alice', 'Bob', 'Charlie'],
          },
        });

      const result = await processor.process('First: {{parties.0}}, Second: {{parties.1}}');
      expect(result.toString().trim()).toBe('First: Alice, Second: Bob');
    });

    it('should access nested properties in array elements', async () => {
      const processor = documentProcessor({
          metadata: {
            parties: [
              { name: 'Alice', role: 'Buyer' },
              { name: 'Bob', role: 'Seller' },
            ],
          },
        });

      const result = await processor.process('{{parties.0.name}} ({{parties.0.role}})');
      expect(result.toString().trim()).toBe('Alice (Buyer)');
    });

    it('should handle out of bounds array access', async () => {
      const processor = documentProcessor({
          metadata: {
            items: ['A', 'B'],
          },
        });

      const result = await processor.process('Item: {{items.10}}');
      // Pattern should be preserved (remark-stringify may escape brackets)
      expect(result.toString()).toContain('items');
      expect(result.toString()).toContain('10');
    });
  });

  // ==========================================================================
  // @TODAY SYNTAX
  // ==========================================================================

  describe('@today Syntax', () => {
    it('should not replace bare @today outside {{...}}', async () => {
      const processor = documentProcessor({
          metadata: {},
        });

      const result = await processor.process('Date: @today');
      expect(result.toString().trim()).toBe('Date: @today');
    });

    it('should replace @today in template field', async () => {
      const processor = documentProcessor({
          metadata: {},
        });

      const result = await processor.process('Date: {{@today}}');
      const today = new Date().toLocaleDateString('sv'); // Local date, in ISO
      expect(result.toString().trim()).toContain(today);
    });

    it('should handle @today with ISO format', async () => {
      const processor = documentProcessor({
          metadata: {},
        });

      const result = await processor.process('Date: {{@today[iso]}}');
      const today = new Date().toLocaleDateString('sv'); // Local date, in ISO
      expect(result.toString().trim()).toContain(today);
    });

    it('should handle @today with long format', async () => {
      const processor = documentProcessor({
          metadata: {},
        });

      const result = await processor.process('Date: {{@today[long]}}');
      const today = new Date();
      const longFormat = today.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
      expect(result.toString().trim()).toBe(`Date: ${longFormat}`);
    });

    it('should handle @today with european format', async () => {
      const processor = documentProcessor({
          metadata: {},
        });

      const result = await processor.process('Date: {{@today[european]}}');
      const today = new Date();
      const europeanFormat = today.toLocaleDateString('en-GB');
      expect(result.toString().trim()).toBe(`Date: ${europeanFormat}`);
    });
  });

  // ==========================================================================
  // HANDLEBARS HELPER FUNCTIONS (Current Standard)
  // ==========================================================================

  describe('Handlebars Helper Functions', () => {
    it('should call helper with single argument', async () => {
      const processor = documentProcessor({
          metadata: { text: 'hello world' },
        });

      const result = await processor.process('{{upper text}}');
      expect(result.toString().trim()).toBe('HELLO WORLD');
    });

    it('should call helper with multiple arguments', async () => {
      const processor = documentProcessor({
          metadata: { price: 10, quantity: 5 },
        });

      const result = await processor.process('Total: {{multiply price quantity}}');
      expect(result.toString().trim()).toBe('Total: 50');
    });

    it('should call helper with string literal argument', async () => {
      const testDate = new Date('2025-03-15');
      const processor = documentProcessor({
          metadata: { date: testDate },
        });

      const result = await processor.process('{{formatDate date "MMMM Do, YYYY"}}');
      expect(result.toString().trim()).toContain('March');
      expect(result.toString().trim()).toContain('2025');
    });

    it('should handle formatDate helper when metadata date is a string', async () => {
      const processor = documentProcessor({
          metadata: { date: '2025-03-15' },
        });

      const result = await processor.process('{{formatDate date "YYYY-MM-DD"}}');
      expect(result.toString().trim()).toBe('2025-03-15');
    });

    it('should handle formatDate helper when metadata date is a Date object', async () => {
      const processor = documentProcessor({
          metadata: { date: new Date('2025-03-15') },
        });

      const result = await processor.process('{{formatDate date "YYYY-MM-DD"}}');
      expect(result.toString().trim()).toBe('2025-03-15');
    });

    it('should call helper with number literal', async () => {
      const processor = documentProcessor({
          metadata: { base: 10 },
        });

      const result = await processor.process('{{add base 5}}');
      expect(result.toString().trim()).toBe('15');
    });

    it('should handle subexpressions (nested helpers)', async () => {
      const processor = documentProcessor({
          metadata: { start: new Date('2025-01-15') },
        });

      const result = await processor.process('{{formatDate (addYears start 2) "YYYY-MM-DD"}}');
      expect(result.toString().trim()).toBe('2027-01-15');
    });

    it('should handle string helpers', async () => {
      const processor = documentProcessor({
          metadata: { name: 'john doe' },
        });

      const result = await processor.process('{{capitalize name}}');
      expect(result.toString().trim()).toBe('John doe');
    });

    it('should handle number formatting helpers', async () => {
      const processor = documentProcessor({
          metadata: { amount: 1234.56 },
        });

      const result = await processor.process('{{formatCurrency amount}}');
      expect(result.toString().trim()).toContain('1,234.56');
    });

    it('should reject an unknown helper', async () => {
      const processor = documentProcessor({ metadata: { value: 'test' } });
      await expect(processor.process('{{unknownHelper value}}')).rejects.toThrow(
        'document:1: {{unknownHelper value}}: there is no helper "unknownHelper"'
      );
    });

    it('should name the place of a helper that fails', async () => {
      const processor = documentProcessor({ metadata: { value: 'invalid' } });
      await expect(processor.process('x\n\n{{formatDate value "YYYY-MM-DD"}}')).rejects.toThrow(
        'document:3: {{formatDate value "YYYY-MM-DD"}}: error in the helper "formatDate": Invalid date: invalid'
      );
    });
  });

  // ==========================================================================
  // LEGACY HELPER SYNTAX (Deprecated, to be removed in v4.0)
  // ==========================================================================

  

  // ==========================================================================
  // FIELD TRACKING INTEGRATION
  // ==========================================================================

  describe('Field Tracking', () => {
    it('should track filled fields', async () => {
      const processor = documentProcessor({
          metadata: { name: 'John Doe' },
          enableFieldTracking: true,
        });

      await processor.process('Hello {{name}}!');

      expect(processor.fields.size).toBe(1);
      expect(processor.fields.get('name')?.status).toBe('filled');
    });

    it('should track empty fields', async () => {
      const processor = documentProcessor({
          metadata: {},
          enableFieldTracking: true,
        });

      await processor.process('Hello {{undefinedName}}!');

      expect(processor.fields.size).toBe(1);
      expect(processor.fields.get('undefinedName')?.status).toBe('empty');
    });

    it('should track the field a helper reads', async () => {
      const processor = documentProcessor({
          metadata: { name: 'x' },
          enableFieldTracking: true,
        });

      await processor.process('{{upper name}}');

      expect(processor.fields.get('name')).toMatchObject({ status: 'filled', value: 'x' });
    });

    it('should wrap filled fields with highlight span when enabled', async () => {
      const processor = documentProcessor({
          metadata: { name: 'John' },
          enableFieldTracking: true,
        });

      const result = await processor.process('{{name}}');
      expect(result.toString()).toContain('<span class="legal-field imported-value"');
      expect(result.toString()).toContain('data-field="name"');
      expect(result.toString()).toContain('John');
    });

    it('should wrap empty fields with missing-value class', async () => {
      const processor = documentProcessor({
          metadata: {},
          enableFieldTracking: true,
        });

      const result = await processor.process('{{missingField}}');
      expect(result.toString()).toContain('<span class="legal-field missing-value"');
      expect(result.toString()).toContain('data-field="missingField"');
    });

    it('should wrap the value of a helper with highlight class', async () => {
      const processor = documentProcessor({
          metadata: { active: true },
          enableFieldTracking: true,
        });

      const result = await processor.process('{{eq active true}}');
      expect(result.toString()).toContain('<span class="legal-field highlight"');
    });

    it('should not wrap fields when tracking disabled', async () => {
      const processor = documentProcessor({
          metadata: { name: 'John' },
          enableFieldTracking: false,
        });

      const result = await processor.process('{{name}}');
      expect(result.toString()).not.toContain('<span class="legal-field');
      expect(result.toString().trim()).toBe('John');
    });
  });

  // ==========================================================================
  // AST NODE PROCESSING
  // ==========================================================================

  describe('AST Node Processing', () => {
    it('should process text nodes', async () => {
      const processor = documentProcessor({
          metadata: { name: 'Test' },
        });

      const result = await processor.process('Plain text: {{name}}');
      expect(result.toString().trim()).toBe('Plain text: Test');
    });

    it('should process fields in bold text', async () => {
      const processor = documentProcessor({
          metadata: { name: 'Test' },
        });

      const result = await processor.process('**Bold: {{name}}**');
      expect(result.toString()).toContain('Bold: Test');
    });

    it('should process fields in italic text', async () => {
      const processor = documentProcessor({
          metadata: { name: 'Test' },
        });

      const result = await processor.process('*Italic: {{name}}*');
      expect(result.toString()).toContain('Italic: Test');
    });

    it('should process fields in headers', async () => {
      const processor = documentProcessor({
          metadata: { title: 'Contract' },
        });

      const result = await processor.process('# {{title}}');
      expect(result.toString()).toContain('Contract');
    });

    it('should process fields in list items', async () => {
      const processor = documentProcessor({
          metadata: { item1: 'First', item2: 'Second' },
        });

      const result = await processor.process('- {{item1}}\n- {{item2}}');
      expect(result.toString()).toContain('First');
      expect(result.toString()).toContain('Second');
    });

    

    

    

    

    

    

    

    

    

    it('should preserve inline tracking spans when serializing list items', async () => {
      const processor = documentProcessor({
          metadata: { item: 'Tracked item' },
          enableFieldTracking: true,
        });

      const result = await processor.process('- {{item}}');
      const output = result.toString();
      expect(output).toMatch(/^[*-] <span class="legal-field imported-value"/m);
      expect(output).toContain('Tracked item');
    });

    

    
  });

  // ==========================================================================
  // EDGE CASES AND ERROR HANDLING
  // ==========================================================================

  describe('Edge Cases', () => {
    it('should handle empty metadata', async () => {
      const processor = documentProcessor({
          metadata: {},
        });

      const result = await processor.process('{{field}}');
      expect(result.toString().trim()).toBe('{{field}}');
    });

    it('should handle whitespace in field names', async () => {
      const processor = documentProcessor({
          metadata: { name: 'Test' },
        });

      const result = await processor.process('{{ name }}');
      expect(result.toString().trim()).toBe('Test');
    });

    it('should handle multiple fields in same line', async () => {
      const processor = documentProcessor({
          metadata: { a: '1', b: '2', c: '3' },
        });

      const result = await processor.process('{{a}} {{b}} {{c}}');
      expect(result.toString().trim()).toBe('1 2 3');
    });

    it('should handle fields at start and end of text', async () => {
      const processor = documentProcessor({
          metadata: { start: 'BEGIN', end: 'END' },
        });

      const result = await processor.process('{{start}} middle {{end}}');
      expect(result.toString().trim()).toBe('BEGIN middle END');
    });

    it('should handle very long field names', async () => {
      const longFieldName = 'a'.repeat(100);
      const processor = documentProcessor({
          metadata: { [longFieldName]: 'value' },
        });

      const result = await processor.process(`{{${longFieldName}}}`);
      expect(result.toString().trim()).toBe('value');
    });

    it('should handle special characters in values', async () => {
      const processor = documentProcessor({
          metadata: { special: 'Value with "quotes" & <tags>' },
        });

      const result = await processor.process('{{special}}');
      // remark-stringify may escape some special characters
      expect(result.toString()).toContain('Value with');
      expect(result.toString()).toContain('quotes');
    });

    it('should handle Unicode characters', async () => {
      const processor = documentProcessor({
          metadata: { unicode: 'Hello 世界 🌍' },
        });

      const result = await processor.process('{{unicode}}');
      expect(result.toString()).toContain('Hello 世界 🌍');
    });

  });

});
