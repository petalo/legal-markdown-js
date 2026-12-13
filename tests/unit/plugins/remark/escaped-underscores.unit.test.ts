/** Fields with underscores in bold, italics, links and headings. */

import { describe, it, expect } from 'vitest';
import { documentProcessor } from '../../../utils/process-document';

describe('Escaped Underscores in Formatting Contexts', () => {
  describe('Variables with Underscores in Bold Text', () => {
    it('should process variables with underscores inside bold markers', async () => {
      const processor = documentProcessor({
          metadata: { client_name: 'Acme Corp' },
          enableFieldTracking: false,
        });

      const input = '**Client: {{client_name}}**';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Acme Corp');
      expect(result.toString()).not.toContain('{{client_name}}');
    });

    it('should handle multiple variables with underscores in bold', async () => {
      const processor = documentProcessor({
          metadata: {
            client_name: 'Acme Corp',
            contact_person: 'John Doe',
            account_number: '12345',
          },
          enableFieldTracking: false,
        });

      const input = '**{{client_name}} - {{contact_person}} - {{account_number}}**';
      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('Acme Corp');
      expect(output).toContain('John Doe');
      expect(output).toContain('12345');
    });

    it('should handle variables with multiple underscores in bold', async () => {
      const processor = documentProcessor({
          metadata: { long_var_name_with_many_underscores: 'Value' },
          enableFieldTracking: false,
        });

      const input = '**{{long_var_name_with_many_underscores}}**';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Value');
    });
  });

  describe('Variables with Underscores in Italic Text', () => {
    it('should process variables with underscores inside italic markers', async () => {
      const processor = documentProcessor({
          metadata: { contact_email: 'test@example.com' },
          enableFieldTracking: false,
        });

      const input = '*Contact: {{contact_email}}*';
      const result = await processor.process(input);

      expect(result.toString()).toContain('test@example.com');
      expect(result.toString()).not.toContain('{{contact_email}}');
    });

    it('should handle multiple variables with underscores in italic', async () => {
      const processor = documentProcessor({
          metadata: {
            first_name: 'John',
            last_name: 'Doe',
            middle_initial: 'M',
          },
          enableFieldTracking: false,
        });

      const input = '*{{first_name}} {{middle_initial}} {{last_name}}*';
      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('John');
      expect(output).toContain('M');
      expect(output).toContain('Doe');
    });

    it('should handle underscore-heavy variables in italic', async () => {
      const processor = documentProcessor({
          metadata: { __private__field__: 'Secret' },
          enableFieldTracking: false,
        });

      const input = '*{{__private__field__}}*';
      const result = await processor.process(input);
      expect(result.toString().trim()).toBe('*Secret*');
    });
  });

  describe('Variables with Underscores in Links', () => {
    it('should process variables with underscores in link text', async () => {
      const processor = documentProcessor({
          metadata: { page_title: 'Terms and Conditions' },
          enableFieldTracking: false,
        });

      const input = '[{{page_title}}](/terms)';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Terms and Conditions');
      expect(result.toString()).toContain('/terms');
    });

    it('should process variables with underscores in link URLs', async () => {
      const processor = documentProcessor({
          metadata: { page_url: '/terms_and_conditions' },
          enableFieldTracking: false,
        });

      const input = '[Read More]({{page_url}})';
      const result = await processor.process(input);
      expect(result.toString().trim()).toBe('[Read More](/terms_and_conditions)');
    });

    it('should process variables with underscores in both link text and URL', async () => {
      const processor = documentProcessor({
          metadata: {
            link_text: 'Privacy Policy',
            link_url: '/privacy_policy',
          },
          enableFieldTracking: false,
        });

      const input = '[{{link_text}}]({{link_url}})';
      const result = await processor.process(input);
      const output = result.toString();
      expect(output.trim()).toBe('[Privacy Policy](/privacy_policy)');
    });
  });

  describe('Variables with Underscores in Headers', () => {
    it('should process variables with underscores in h2 headers', async () => {
      const processor = documentProcessor({
          metadata: { section_title: 'Payment Terms' },
          enableFieldTracking: false,
        });

      const input = '## {{section_title}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Payment Terms');
      expect(result.toString()).not.toContain('{{section_title}}');
    });

    it('should process variables with underscores in h1 headers', async () => {
      const processor = documentProcessor({
          metadata: { document_title: 'Service Agreement' },
          enableFieldTracking: false,
        });

      const input = '# {{document_title}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Service Agreement');
    });

    it('should process variables with underscores in h3-h6 headers', async () => {
      const processor = documentProcessor({
          metadata: {
            h3_title: 'Section 1',
            h4_title: 'Subsection A',
            h5_title: 'Item 1',
            h6_title: 'Detail',
          },
          enableFieldTracking: false,
        });

      const input = `### {{h3_title}}

#### {{h4_title}}

##### {{h5_title}}

###### {{h6_title}}`;

      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('Section 1');
      expect(output).toContain('Subsection A');
      expect(output).toContain('Item 1');
      expect(output).toContain('Detail');
    });
  });

  describe('Complex Formatting Scenarios', () => {
    it('should handle variables with underscores in bold AND italic', async () => {
      const processor = documentProcessor({
          metadata: { important_note: 'Critical Information' },
          enableFieldTracking: false,
        });

      const input = '***{{important_note}}***';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Critical Information');
    });

    it('should handle variables with underscores in nested formatting', async () => {
      const processor = documentProcessor({
          metadata: {
            client_name: 'Acme Corp',
            contact_email: 'contact@acme.com',
          },
          enableFieldTracking: false,
        });

      const input = '**Client:** *{{client_name}}* ({{contact_email}})';
      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('Acme Corp');
      expect(output).toContain('contact@acme.com');
    });

    it('should handle variables with underscores in lists with formatting', async () => {
      const processor = documentProcessor({
          metadata: {
            item_one: 'First Item',
            item_two: 'Second Item',
            item_three: 'Third Item',
          },
          enableFieldTracking: false,
        });

      const input = `- **{{item_one}}**
- *{{item_two}}*
- {{item_three}}`;

      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('First Item');
      expect(output).toContain('Second Item');
      expect(output).toContain('Third Item');
    });

    it('should handle variables with underscores in blockquotes', async () => {
      const processor = documentProcessor({
          metadata: { quoted_text: 'Important Quote' },
          enableFieldTracking: false,
        });

      const input = '> {{quoted_text}}';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Important Quote');
    });

    it('should handle variables with underscores in tables', async () => {
      const processor = documentProcessor({
          metadata: {
            header_one: 'Name',
            header_two: 'Value',
            row_one_col_one: 'Client',
            row_one_col_two: 'Acme Corp',
          },
          enableFieldTracking: false,
        });

      const input = `| {{header_one}} | {{header_two}} |
|---------|--------|
| {{row_one_col_one}} | {{row_one_col_two}} |`;

      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('Name');
      expect(output).toContain('Value');
      expect(output).toContain('Client');
      expect(output).toContain('Acme Corp');
    });
  });

  describe('Real-world Legal Document Scenarios', () => {
    it('should handle legal document with multiple formatted variables with underscores', async () => {
      const processor = documentProcessor({
          metadata: {
            party_a_name: 'TechCorp Inc.',
            party_b_name: 'ClientCorp LLC',
            effective_date: '2024-01-01',
            contract_amount: '$50,000',
            payment_terms: '30 days net',
            late_fee_percentage: '1.5%',
          },
          enableFieldTracking: false,
        });

      const input = `# Service Agreement

This agreement is between **{{party_a_name}}** and **{{party_b_name}}**.

## Terms

- Effective Date: *{{effective_date}}*
- Contract Amount: **{{contract_amount}}**
- Payment Terms: {{payment_terms}}
- Late Fee: {{late_fee_percentage}} per month`;

      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('TechCorp Inc.');
      expect(output).toContain('ClientCorp LLC');
      expect(output).toContain('2024-01-01');
      expect(output).toContain('$50,000');
      expect(output).toContain('30 days net');
      expect(output).toContain('1.5%');
    });

    it('should handle signature section with underscored variables in formatting', async () => {
      const processor = documentProcessor({
          metadata: {
            client_representative: 'John Doe',
            provider_representative: 'Jane Smith',
            witness_name: 'Bob Johnson',
          },
          enableFieldTracking: false,
        });

      const input = `## SIGNATURES

**Client Representative:** {{client_representative}}

Signature: __________

**Service Provider:** {{provider_representative}}

Signature: __________

**Witness:** *{{witness_name}}*

Signature: __________`;

      const result = await processor.process(input);
      const output = result.toString();
      expect(output).toContain('John Doe');
      expect(output).toContain('Jane Smith');
      expect(output).toContain('Bob Johnson');
      expect(output).toContain('Signature: <span class="signature-line">__________</span>');
    });
  });

  describe('Edge Cases with Escaped Underscores', () => {
    it('should handle variables with leading underscores in formatting', async () => {
      const processor = documentProcessor({
          metadata: { _private_field: 'Private Value' },
          enableFieldTracking: false,
        });

      const input = '**{{_private_field}}**';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Private Value');
    });

    it('should handle variables with trailing underscores in formatting', async () => {
      const processor = documentProcessor({
          metadata: { field_: 'Trailing Value' },
          enableFieldTracking: false,
        });

      const input = '*{{field_}}*';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Trailing Value');
    });

    it('should handle variables with double underscores in formatting', async () => {
      const processor = documentProcessor({
          metadata: { field__name: 'Double Underscore' },
          enableFieldTracking: false,
        });

      const input = '**{{field__name}}**';
      const result = await processor.process(input);

      expect(result.toString()).toContain('Double Underscore');
    });

    it('should handle variables mixing underscores and numbers in formatting', async () => {
      const processor = documentProcessor({
          metadata: {
            field_1: 'First',
            field_2_name: 'Second',
            v1_2_3: 'Version',
          },
          enableFieldTracking: false,
        });

      const input = '**{{field_1}}** *{{field_2_name}}* {{v1_2_3}}';
      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('First');
      expect(output).toContain('Second');
      expect(output).toContain('Version');
    });
  });
});
