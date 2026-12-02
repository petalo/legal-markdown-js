/**
 * Unit tests for special characters in variable names
 *
 * Tests edge cases with special characters, particularly underscores,
 * in various positions within variable names.
 *
 * This addresses potential edge cases with:
 * - Leading/trailing underscores
 * - Multiple consecutive underscores
 * - Underscores mixed with numbers
 * - Unconventional but valid variable names
 *
 * @module
 */

import { describe, it, expect } from 'vitest';
import { documentProcessor } from '../../../utils/process-document';

describe('Special Characters in Variable Names', () => {
  describe('Leading Underscores', () => {
    it('should process variables starting with a single underscore', async () => {
      const processor = documentProcessor({
          metadata: { _private: 'Private Value' },
          enableFieldTracking: false,
        });

      const input = 'Value: {{_private}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Private Value');
    });

    it('should process variables starting with double underscores', async () => {
      const processor = documentProcessor({
          metadata: { __internal: 'Internal Value' },
          enableFieldTracking: false,
        });

      const input = 'Value: {{__internal}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Internal Value');
    });

    it('should process variables with leading underscore and regular name', async () => {
      const processor = documentProcessor({
          metadata: { _client_name: 'Acme Corp' },
          enableFieldTracking: false,
        });

      const input = 'Client: {{_client_name}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Acme Corp');
    });
  });

  describe('Trailing Underscores', () => {
    it('should process variables ending with a single underscore', async () => {
      const processor = documentProcessor({
          metadata: { field_: 'Trailing Value' },
          enableFieldTracking: false,
        });

      const input = 'Value: {{field_}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Trailing Value');
    });

    it('should process variables ending with double underscores', async () => {
      const processor = documentProcessor({
          metadata: { field__: 'Double Trailing' },
          enableFieldTracking: false,
        });

      const input = 'Value: {{field__}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Double Trailing');
    });

    it('should process variables with regular name and trailing underscore', async () => {
      const processor = documentProcessor({
          metadata: { client_name_: 'Acme Corp' },
          enableFieldTracking: false,
        });

      const input = 'Client: {{client_name_}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Acme Corp');
    });
  });

  describe('Double Underscores', () => {
    it('should process variables with double underscores in the middle', async () => {
      const processor = documentProcessor({
          metadata: { field__name: 'Double Underscore Value' },
          enableFieldTracking: false,
        });

      const input = 'Value: {{field__name}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Double Underscore Value');
    });

    it('should process variables with multiple double underscores', async () => {
      const processor = documentProcessor({
          metadata: { first__middle__last: 'Multi Double' },
          enableFieldTracking: false,
        });

      const input = 'Value: {{first__middle__last}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Multi Double');
    });

    it('should process variables with triple underscores', async () => {
      const processor = documentProcessor({
          metadata: { field___name: 'Triple Underscore' },
          enableFieldTracking: false,
        });

      const input = 'Value: {{field___name}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Triple Underscore');
    });
  });

  describe('Underscores with Numbers', () => {
    it('should process variables with numbers and underscores', async () => {
      const processor = documentProcessor({
          metadata: {
            field_1: 'First',
            field_2: 'Second',
            field_3: 'Third',
          },
          enableFieldTracking: false,
        });

      const input = '{{field_1}}, {{field_2}}, {{field_3}}';
      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('First');
      expect(output).toContain('Second');
      expect(output).toContain('Third');
    });

    it('should process variables with numbers between underscores', async () => {
      const processor = documentProcessor({
          metadata: { field_1_name: 'Numbered Field' },
          enableFieldTracking: false,
        });

      const input = 'Value: {{field_1_name}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Numbered Field');
    });

    it('should process version-style variables', async () => {
      const processor = documentProcessor({
          metadata: {
            v1_0_0: '1.0.0',
            v2_1_3: '2.1.3',
          },
          enableFieldTracking: false,
        });

      const input = 'Versions: {{v1_0_0}}, {{v2_1_3}}';
      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('1.0.0');
      expect(output).toContain('2.1.3');
    });

    it('should process variables starting with numbers after underscore', async () => {
      const processor = documentProcessor({
          metadata: { section_1_title: 'Introduction' },
          enableFieldTracking: false,
        });

      const input = '# {{section_1_title}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Introduction');
    });
  });

  describe('Complex Underscore Patterns', () => {
    it('should process variables with underscores at both ends', async () => {
      const processor = documentProcessor({
          metadata: { _special_: 'Both Ends' },
          enableFieldTracking: false,
        });

      const input = 'Value: {{_special_}}';
      const result = await processor.process(input);
      expect(result.toString().trim()).toBe('Value: Both Ends');
    });

    it('should process mixed underscore patterns', async () => {
      const processor = documentProcessor({
          metadata: {
            _field1: 'Leading',
            field2_: 'Trailing',
            field__3: 'Double',
            field_4_name: 'Mixed',
          },
          enableFieldTracking: false,
        });

      const input = '{{_field1}}, {{field2_}}, {{field__3}}, {{field_4_name}}';
      const result = await processor.process(input);
      const output = result.toString();
      expect(output.trim()).toBe('Leading, Trailing, Double, Mixed');
    });

    it('should process very long variable names with underscores', async () => {
      const processor = documentProcessor({
          metadata: {
            very_long_variable_name_with_many_underscores_and_words: 'Long Value',
          },
          enableFieldTracking: false,
        });

      const input = 'Value: {{very_long_variable_name_with_many_underscores_and_words}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Long Value');
    });
  });

  describe('Nested Objects with Special Characters', () => {
    it('should process nested objects with underscores in property names', async () => {
      const processor = documentProcessor({
          metadata: {
            client_info: {
              company_name: 'Acme Corp',
              contact_person: 'John Doe',
            },
          },
          enableFieldTracking: false,
        });

      const input = 'Company: {{client_info.company_name}}, Contact: {{client_info.contact_person}}';
      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('Acme Corp');
      expect(output).toContain('John Doe');
    });

    it('should process deeply nested objects with underscores', async () => {
      const processor = documentProcessor({
          metadata: {
            project_data: {
              client_info: {
                primary_contact: {
                  first_name: 'John',
                  last_name: 'Doe',
                },
              },
            },
          },
          enableFieldTracking: false,
        });

      const input = 'Contact: {{project_data.client_info.primary_contact.first_name}} {{project_data.client_info.primary_contact.last_name}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('John Doe');
    });
  });

  describe('Real-world Naming Conventions', () => {
    it('should handle snake_case convention', async () => {
      const processor = documentProcessor({
          metadata: {
            client_name: 'Acme Corp',
            contract_date: '2024-01-01',
            payment_terms: '30 days',
            late_fee_percentage: '1.5%',
          },
          enableFieldTracking: false,
        });

      const input = `# Service Agreement

Client: {{client_name}}
Date: {{contract_date}}
Terms: {{payment_terms}}
Late Fee: {{late_fee_percentage}}`;

      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('Acme Corp');
      expect(output).toContain('2024-01-01');
      expect(output).toContain('30 days');
      expect(output).toContain('1.5%');
    });

    it('should handle database-style naming', async () => {
      const processor = documentProcessor({
          metadata: {
            user_id: '12345',
            created_at: '2024-01-01',
            updated_at: '2024-01-15',
            is_active: true,
          },
          enableFieldTracking: false,
        });

      const input = 'ID: {{user_id}}, Created: {{created_at}}, Updated: {{updated_at}}, Active: {{is_active}}';
      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('12345');
      expect(output).toContain('2024-01-01');
      expect(output).toContain('2024-01-15');
      expect(output).toContain('true');
    });

    it('should process technical/programming conventions', async () => {
      const processor = documentProcessor({
          metadata: {
            __version__: '1.0.0',
            _internal_state: 'active',
            DEBUG_MODE: true,
            max_retries_: 3,
          },
          enableFieldTracking: false,
        });

      const input = 'Version: {{__version__}}, State: {{_internal_state}}, Debug: {{DEBUG_MODE}}, Retries: {{max_retries_}}';
      const result = await processor.process(input);
      const output = result.toString();
      expect(output.trim()).toBe('Version: 1.0.0, State: active, Debug: true, Retries: 3');
    });
  });

  describe('Edge Cases', () => {
    it('should process empty string with special characters', async () => {
      const processor = documentProcessor({
          metadata: {
            _field: '',
            field_: '',
            field__name: '',
          },
          enableFieldTracking: false,
        });

      const input = 'Values: {{_field}}, {{field_}}, {{field__name}}';
      const result = await processor.process(input);
      expect(result.toString().trim()).toBe('Values: {{_field}}, {{field_}}, {{field__name}}');
    });

    it('should process null values with special characters', async () => {
      const processor = documentProcessor({
          metadata: {
            _field: null,
            field_: null,
            field__name: null,
          },
          enableFieldTracking: false,
        });

      const input = 'Values: {{_field}}, {{field_}}, {{field__name}}';
      const result = await processor.process(input);
      expect(result.toString().trim()).toBe('Values: {{_field}}, {{field_}}, {{field__name}}');
    });

    it('should process boolean false with special characters', async () => {
      const processor = documentProcessor({
          metadata: {
            _enabled: false,
            is_active_: false,
          },
          enableFieldTracking: false,
        });

      const input = 'Enabled: {{_enabled}}, Active: {{is_active_}}';
      const result = await processor.process(input);
      expect(result.toString().trim()).toBe('Enabled: false, Active: false');
    });

    it('should process zero values with special characters', async () => {
      const processor = documentProcessor({
          metadata: {
            _count: 0,
            total_amount_: 0,
          },
          enableFieldTracking: false,
        });

      const input = 'Count: {{_count}}, Amount: {{total_amount_}}';
      const result = await processor.process(input);
      const output = result.toString();
      expect(output.trim()).toBe('Count: 0, Amount: 0');
    });
  });
});
