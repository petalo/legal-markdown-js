import { processLegalMarkdown } from '../../src/index';
import type { LegalMarkdownProcessorOptions } from '../../src/extensions/remark/legal-markdown-processor';
import { renderTemplate, type RenderContext } from '../../src/extensions/template-loops';
import {
  escapeHtml,
  FIELD_SPAN_END,
  fieldSpanStart,
} from '../../src/extensions/tracking/field-span';
import { ValueTable, type ValueSpan, VALUE_ALPHABET_SIZE } from '../../src/core/pipeline/value-table';

const fieldSpan = (field: string, text: string, kind: ValueSpan['kind']): string =>
  fieldSpanStart({ field, kind }) + escapeHtml(text) + FIELD_SPAN_END;

type Data = Record<string, unknown>;

/**
 * The production pipeline with some metadata, for tests that process several texts.
 * `fields` and `metadata` are the ones of the last text.
 */
export function documentProcessor({
  metadata = {},
  ...options
}: LegalMarkdownProcessorOptions & { metadata?: Data }) {
  const processor = {
    fields: new Map<
      string,
      { status: string; value?: unknown; hasLogic: boolean; originalValue?: unknown }
    >(),
    metadata: {} as Data,
    totalFields: 0,
    unresolved: [] as string[],
    async process(text: string): Promise<string> {
      const result = await processLegalMarkdown(text, {
        ...options,
        additionalMetadata: metadata as LegalMarkdownProcessorOptions['additionalMetadata'],
      });
      processor.fields = result.fieldReport?.fields ?? new Map();
      processor.totalFields = result.fieldReport?.totalFields ?? 0;
      processor.metadata = result.metadata;
      processor.unresolved = result.unresolvedFields;
      return result.content;
    },
  };
  return processor;
}

function render(template: string, data: Data, options: Partial<RenderContext>) {
  const alphabet = Array.from({ length: VALUE_ALPHABET_SIZE }, (_, index) =>
    String.fromCharCode(0xe000 + index)
  );
  const values = new ValueTable(alphabet);
  const metadata = data as RenderContext['metadata'];
  return { values, text: renderTemplate(template, { metadata, values, ...options }) };
}

/** The template pass alone, with its values as text. */
export function renderText(template: string, data: Data): string {
  const { values, text } = render(template, data, {});
  return values.toText(text);
}

/** The template pass alone, with its values in tracking spans. */
export function renderTracked(
  template: string,
  data: Data,
  options: Partial<RenderContext> = {}
): string {
  const { values, text } = render(template, data, options);
  return values
    .split(text)
    .map(piece => {
      if (typeof piece === 'string') return piece;
      if (piece.type === 'start') return fieldSpanStart(piece.span);
      if (piece.type === 'end') return FIELD_SPAN_END;
      const { field, kind } = piece.span ?? {};
      return field && kind ? fieldSpan(field, piece.text, kind) : piece.text;
    })
    .join('');
}

type Result = Awaited<ReturnType<typeof processLegalMarkdown>>;

/** The fields that a document uses: not the ones it only declares. */
export function usedFields(result: Result) {
  const fields = [...(result.fieldReport?.fields ?? [])];
  return new Map(fields.filter(([, field]) => field.status !== 'declared'));
}
