/**
 * Unit tests for remark signature lines plugin
 *
 * Tests the signature line detection and wrapping functionality including
 * various underscore lengths, CSS class application, and edge cases.
 *
 * @module
 */

import { describe, it, expect } from 'vitest';
import { documentProcessor } from '../../../utils/process-document';

describe('remarkSignatureLines Plugin', () => {
  describe('Basic Signature Line Detection', () => {
    it('should wrap 10 consecutive underscores with CSS class', async () => {
      const processor = documentProcessor({});
      const input = 'Signature: __________';
      const result = await processor.process(input);

      expect(result.toString().trim()).toBe(
        'Signature: <span class="signature-line">__________</span>'
      );
    });

    it('should wrap 20 consecutive underscores with CSS class', async () => {
      const processor = documentProcessor({});
      const input = 'Signature: ____________________';
      const result = await processor.process(input);

      expect(result.toString().trim()).toBe(
        'Signature: <span class="signature-line">____________________</span>'
      );
    });

    it('should not wrap 9 consecutive underscores (below minimum)', async () => {
      const processor = documentProcessor({});
      const input = 'Signature: _________';
      const result = await processor.process(input);

      expect(result.toString().trim()).toBe('Signature: _________');
    });

    it('should handle multiple signature lines in same text', async () => {
      const processor = documentProcessor({});
      const input = 'Client: __________ Date: __________';
      const result = await processor.process(input);

      expect(result.toString().trim()).toBe(
        'Client: <span class="signature-line">__________</span> Date: <span class="signature-line">__________</span>'
      );
    });
  });

  describe('Real-world Document Scenarios', () => {
    it('should process signature blocks in legal documents', async () => {
      const processor = documentProcessor({});
      const input = `# Agreement

**SIGNATURES**

**Client Representative**

Signature: __________________________

Date: ____________________

**Service Provider**

Signature: __________________________

Date: ____________________`;

      const result = await processor.process(input);
      const output = result.toString();

      // Should wrap all 4 signature lines
      const signatureSpans = (output.match(/<span class="signature-line">/g) || []).length;
      expect(signatureSpans).toBe(4);

      // Should preserve structure
      expect(output).toContain('# Agreement');
      expect(output).toContain('**SIGNATURES**');
      expect(output).toContain('**Client Representative**');
    });

    it('should handle signature lines in lists', async () => {
      const processor = documentProcessor({});
      const input = `- Client Name: __________________________
- Client Signature: __________________________
- Date: ____________________`;

      const result = await processor.process(input);
      const output = result.toString();

      // Should wrap all 3 signature lines
      const signatureSpans = (output.match(/<span class="signature-line">/g) || []).length;
      expect(signatureSpans).toBe(3);
    });

    it('should handle signature lines in tables', async () => {
      const processor = documentProcessor({});
      const input = `| Party | Signature | Date |
|-------|-----------|------|
| Client A | __________________________ | __________ |
| Client B | __________________________ | __________ |`;

      const result = await processor.process(input);
      const output = result.toString();

      // Should wrap all signature lines in the table
      const signatureSpans = (output.match(/<span class="signature-line">/g) || []).length;
      expect(signatureSpans).toBeGreaterThan(0);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty input', async () => {
      const processor = documentProcessor({});
      const input = '';
      const result = await processor.process(input);

      expect(result.toString().trim()).toBe('');
    });

    it('should handle input with no underscores', async () => {
      const processor = documentProcessor({});
      const input = 'This document has no signature lines.';
      const result = await processor.process(input);

      expect(result.toString().trim()).toBe('This document has no signature lines.');
    });

    it('should handle very long underscore sequences', async () => {
      const processor = documentProcessor({});
      const longUnderscores = '_'.repeat(100);
      const input = `Signature: ${longUnderscores}`;
      const result = await processor.process(input);

      expect(result.toString()).toContain('<span class="signature-line">');
      expect(result.toString()).toContain('_'.repeat(100));
    });

    it('should handle underscores in code blocks (should not process)', async () => {
      const processor = documentProcessor({});
      const input = '```\nlet signature = "__________";\n```';
      const result = await processor.process(input);

      // Code blocks should not be processed
      expect(result.toString()).not.toContain('<span class="signature-line">');
    });

    it('should handle underscores in inline code (should not process)', async () => {
      const processor = documentProcessor({});
      const input = 'Use `__________` for signatures.';
      const result = await processor.process(input);

      // Inline code should not be processed
      expect(result.toString()).not.toContain('<span class="signature-line">');
    });

    it('should handle mixed content with signature lines', async () => {
      const processor = documentProcessor({});
      const input = `This is a paragraph.

Signature: __________

This is another paragraph.`;

      const result = await processor.process(input);
      const output = result.toString();

      expect(output).toContain('<span class="signature-line">__________</span>');
      expect(output).toContain('This is a paragraph.');
      expect(output).toContain('This is another paragraph.');
    });
  });

  describe('Integration with Other Formatting', () => {
    it('should work with bold text', async () => {
      const processor = documentProcessor({});
      const input = '**Signature:** __________';
      const result = await processor.process(input);

      expect(result.toString().trim()).toContain('**Signature:**');
      expect(result.toString().trim()).toContain('<span class="signature-line">__________</span>');
    });

    it('should work with italic text', async () => {
      const processor = documentProcessor({});
      const input = '*Sign here:* __________';
      const result = await processor.process(input);

      expect(result.toString().trim()).toContain('*Sign here:*');
      expect(result.toString().trim()).toContain('<span class="signature-line">__________</span>');
    });

    it('should work with links', async () => {
      const processor = documentProcessor({});
      const input = '[Print and sign](example.com): __________';
      const result = await processor.process(input);

      expect(result.toString().trim()).toContain('[Print and sign]');
      expect(result.toString().trim()).toContain('<span class="signature-line">__________</span>');
    });
  });
});
