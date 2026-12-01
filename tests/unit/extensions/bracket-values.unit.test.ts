/**
 * Unit tests for bracket value detection
 *
 * Tests the detectBracketValues() functionality that identifies placeholder
 * values in metadata like [CLIENT NAME] or [VERSION_NUMBER] and treats them
 * as missing values.
 *
 * This addresses a critical gap: 0% test coverage for bracket value detection.
 *
 * @module
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { detectBracketValues } from '../../../src/extensions/ast-mixin-processor';
import { fieldTracker } from '../../../src/extensions/tracking/field-tracker';

describe('Bracket Value Detection', () => {
  beforeEach(() => {
    fieldTracker.clear();
  });

  describe('detectBracketValues() Function', () => {
    it('should detect simple bracket values', () => {
      const metadata = {
        client_name: '[CLIENT NAME]',
        description: '[PROJECT DESCRIPTION]',
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.has('client_name')).toBe(true);
      expect(bracketFields.has('description')).toBe(true);
      expect(bracketFields.size).toBe(2);
    });

    it('should detect bracket values with underscores', () => {
      const metadata = {
        doc_version: '[VERSION_NUMBER]',
        contact_email: '[EMAIL_ADDRESS]',
        payment_terms: '[PAYMENT_TERMS]',
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.has('doc_version')).toBe(true);
      expect(bracketFields.has('contact_email')).toBe(true);
      expect(bracketFields.has('payment_terms')).toBe(true);
      expect(bracketFields.size).toBe(3);
    });

    it('should detect bracket values in nested objects', () => {
      const metadata = {
        client: {
          name: '[CLIENT NAME]',
          address: '[ADDRESS]',
          contact_info: {
            email: '[EMAIL]',
            phone: '[PHONE]',
          },
        },
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.has('client.name')).toBe(true);
      expect(bracketFields.has('client.address')).toBe(true);
      expect(bracketFields.has('client.contact_info.email')).toBe(true);
      expect(bracketFields.has('client.contact_info.phone')).toBe(true);
      expect(bracketFields.size).toBe(4);
    });

    it('should NOT detect regular values as bracket values', () => {
      const metadata = {
        client_name: 'Acme Corp',
        amount: 1000,
        active: true,
        description: 'A real description without brackets',
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.size).toBe(0);
    });

    it('should handle mixed bracket and real values', () => {
      const metadata = {
        client_name: 'Acme Corp', // Real value
        client_address: '[ADDRESS]', // Placeholder
        client_email: 'contact@acme.com', // Real value
        client_phone: '[PHONE NUMBER]', // Placeholder
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.has('client_address')).toBe(true);
      expect(bracketFields.has('client_phone')).toBe(true);
      expect(bracketFields.has('client_name')).toBe(false);
      expect(bracketFields.has('client_email')).toBe(false);
      expect(bracketFields.size).toBe(2);
    });

    it('should detect bracket values with spaces inside', () => {
      const metadata = {
        field1: '[CLIENT NAME]', // With space
        field2: '[CLIENT_NAME]', // With underscore
        field3: '[CLIENTNAME]', // No separator
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.has('field1')).toBe(true);
      expect(bracketFields.has('field2')).toBe(true);
      expect(bracketFields.has('field3')).toBe(true);
      expect(bracketFields.size).toBe(3);
    });

    it('should handle empty brackets', () => {
      const metadata = {
        empty1: '[]',
        empty2: '[  ]',
      };

      const bracketFields = detectBracketValues(metadata);

      // Empty brackets should still be detected as placeholders
      expect(bracketFields.has('empty1')).toBe(true);
      expect(bracketFields.has('empty2')).toBe(true);
    });

    it('should NOT detect partial brackets', () => {
      const metadata = {
        partial1: '[INCOMPLETE',
        partial2: 'INCOMPLETE]',
        partial3: 'NO BRACKETS',
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.size).toBe(0);
    });

    it('should handle bracket values in arrays', () => {
      const metadata = {
        parties: [
          { name: '[PARTY_A]', role: 'Client' },
          { name: '[PARTY_B]', role: 'Provider' },
          { name: 'Real Party', role: '[ROLE]' },
        ],
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.has('parties[0].name')).toBe(true);
      expect(bracketFields.has('parties[1].name')).toBe(true);
      expect(bracketFields.has('parties[2].role')).toBe(true);
      expect(bracketFields.has('parties[2].name')).toBe(false);
    });

    it('should not flag escaped bracket literals as missing placeholders', () => {
      const metadata = {
        company: '\\[Acme Corp\\]',
      };

      const bracketFields = detectBracketValues(metadata);
      expect(bracketFields.has('company')).toBe(false);
      expect(bracketFields.size).toBe(0);
    });
  });

  describe('Edge Cases', () => {
    it('should handle bracket values with special characters inside', () => {
      const metadata = {
        field1: '[CLIENT-NAME]',
        field2: '[AMOUNT_$]',
        field3: '[DATE/TIME]',
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.has('field1')).toBe(true);
      expect(bracketFields.has('field2')).toBe(true);
      expect(bracketFields.has('field3')).toBe(true);
    });

    it('should handle bracket values that look like markdown links', () => {
      const metadata = {
        // This is a placeholder, not a markdown link
        field: '[LINK TEXT]',
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.has('field')).toBe(true);
    });

    it('should handle deeply nested bracket values', () => {
      const metadata = {
        level1: {
          level2: {
            level3: {
              level4: {
                value: '[DEEP VALUE]',
              },
            },
          },
        },
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.has('level1.level2.level3.level4.value')).toBe(true);
    });

    it('should handle metadata with only bracket values', () => {
      const metadata = {
        field1: '[VALUE1]',
        field2: '[VALUE2]',
        field3: '[VALUE3]',
      };

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.size).toBe(3);
    });

    it('should handle empty metadata', () => {
      const metadata = {};

      const bracketFields = detectBracketValues(metadata);

      expect(bracketFields.size).toBe(0);
    });
  });
});
