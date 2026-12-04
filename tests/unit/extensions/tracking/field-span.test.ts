import { describe, it, expect } from 'vitest';
import type { ValueSpan } from '../../../../src/core/pipeline/value-table';
import {
  escapeHtml,
  FIELD_SPAN_END,
  fieldSpanStart,
} from '../../../../src/extensions/tracking/field-span';

const fieldSpan = (field: string, text: string, kind: ValueSpan['kind']): string =>
  fieldSpanStart({ field, kind }) + escapeHtml(text) + FIELD_SPAN_END;

describe('fieldSpan', () => {
  it('renders imported field span with escaped content/attributes', () => {
    expect(fieldSpan('name', 'John', 'imported')).toBe(
      '<span class="legal-field imported-value" data-field="name">John</span>'
    );
  });

  it('escapes attribute XSS payloads', () => {
    expect(fieldSpan('x" onmouseover="alert(1)', 'val', 'imported')).toBe(
      '<span class="legal-field imported-value" data-field="x&quot; onmouseover=&quot;alert(1)">val</span>'
    );
  });

  it('escapes content XSS payloads', () => {
    expect(fieldSpan('name', '<script>alert(1)</script>', 'imported')).toBe(
      '<span class="legal-field imported-value" data-field="name">&lt;script&gt;alert(1)&lt;/script&gt;</span>'
    );
  });

  it('uses highlight class for crossref kind', () => {
    expect(fieldSpan('name', 'val', 'crossref')).toBe(
      '<span class="legal-field highlight" data-field="name">val</span>'
    );
  });

  it('maps all FieldKind values to expected classes', () => {
    const expected: Record<ValueSpan['kind'], string> = {
      imported: 'legal-field imported-value',
      missing: 'legal-field missing-value',
      highlight: 'legal-field highlight',
      crossref: 'legal-field highlight',
    };

    (Object.keys(expected) as ValueSpan['kind'][]).forEach(kind => {
      const output = fieldSpan('f', 'v', kind);
      expect(output).toContain(`class="${expected[kind]}"`);
    });
  });
});
