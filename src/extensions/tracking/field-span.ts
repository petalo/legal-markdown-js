import type { ValueSpan } from '../../core/pipeline/value-table.js';

const KIND_CLASSES: Record<ValueSpan['kind'], string> = {
  imported: 'imported-value',
  missing: 'missing-value',
  highlight: 'highlight',
  crossref: 'highlight',
};

/** Text of an attribute. A pipe would end the cell of a Markdown table. */
function escapeAttribute(text: string): string {
  return escapeHtml(text).replace(/\|/g, '&#124;');
}

/** Escapes a text for HTML, also between quotes. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Opening tag of a tracking span. */
export function fieldSpanStart({ field, kind, attributes = {} }: ValueSpan): string {
  const others = Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`)
    .join('');
  return `<span class="legal-field ${KIND_CLASSES[kind]}" data-field="${escapeAttribute(field)}"${others}>`;
}

export const FIELD_SPAN_END = '</span>';

/** A whole tracking span, with its content escaped for HTML. */
export function fieldSpan(field: string, content: string, kind: ValueSpan['kind']): string {
  const escaped = content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return fieldSpanStart({ field, kind }) + escaped + FIELD_SPAN_END;
}
