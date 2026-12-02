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

/** The properties of a tracking span as an element of a HTML tree. */
export function fieldSpanProperties({ field, kind, attributes = {} }: ValueSpan) {
  return { className: ['legal-field', KIND_CLASSES[kind]], 'data-field': field, ...attributes };
}

/** Opening tag of a tracking span. */
export function fieldSpanStart(span: ValueSpan): string {
  const { className, ...attributes } = fieldSpanProperties(span);
  const others = Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`)
    .join('');
  return `<span class="${className.join(' ')}"${others}>`;
}

export const FIELD_SPAN_END = '</span>';
