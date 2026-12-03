/**
 * The values a document prints, outside of its text.
 *
 * The template pass never writes a value into the text. It writes an opaque
 * marker and keeps the value here, in a table of the call. No later step can read
 * a value as a heading, a reference, an import or a template, and two documents
 * processed at once share nothing. `remarkValues` puts the values in the Markdown
 * tree once every other plugin has run.
 *
 * A marker is made of characters found neither in the document nor in its
 * metadata, and markers are replaced in one pass: a value that looks like a
 * marker is just text.
 *
 * @module core/pipeline/value-table
 */

/** The digits of a marker, and what opens and closes it. */
export const VALUE_ALPHABET_SIZE = 12;

/** The span around a tracked value. */
export interface ValueSpan {
  field: string;
  kind: 'imported' | 'missing' | 'highlight' | 'crossref';
  /** Other attributes, by name */
  attributes?: Record<string, string>;
}

/** What a marker stands for. */
export type ValueEntry =
  /** A value. `markdown`: it has inline Markdown (`{{{field}}}`) */
  | {
      type: 'value';
      text: string;
      markdown: boolean;
      span?: ValueSpan;
      /** It prints nothing: it says which line of the assembled document is at its place */
      line?: number;
    }
  /** The start of a tracked stretch of the document, and its end: both have the same span */
  | { type: 'start'; span: ValueSpan }
  | { type: 'end'; span: ValueSpan };

/** A start or an end of a tracked stretch, and where it is in a text that does not have it. */
export interface BoundaryAt {
  offset: number;
  entry: Exclude<ValueEntry, { type: 'value' }>;
}

/** The values printed by one document. */
export class ValueTable {
  private readonly entries: ValueEntry[] = [];
  /** Apart, so that the values have the same markers with and without tracking */
  private readonly boundaries: ValueEntry[] = [];
  private readonly pattern: RegExp;
  private readonly open: string;
  private readonly close: string;
  private readonly digits: string[];

  /** @param alphabet - {@link VALUE_ALPHABET_SIZE} characters that are in no text of the document */
  constructor(alphabet: string[]) {
    [this.open, this.close, ...this.digits] = alphabet;
    this.pattern = new RegExp(
      `${this.open}(${this.open}?)([${this.digits.join('')}]+)${this.close}`,
      'g'
    );
  }

  /** Keeps an entry and returns its marker. */
  add(entry: ValueEntry): string {
    const isValue = entry.type === 'value';
    const id = String((isValue ? this.entries : this.boundaries).push(entry) - 1);
    return (
      (isValue ? this.open : this.open + this.open) +
      id.replace(/\d/g, digit => this.digits[Number(digit)]) +
      this.close
    );
  }

  /** The pieces of a text, with the markers as entries. */
  split(text: string): (string | ValueEntry)[] {
    return this.pieces(text).map(({ raw, entry }) => entry ?? raw);
  }

  /** The pieces of a text as it has them, the markers with their entries. */
  pieces(text: string): { raw: string; entry?: ValueEntry }[] {
    if (!text.includes(this.open)) return text ? [{ raw: text }] : [];
    const pieces: { raw: string; entry?: ValueEntry }[] = [];
    let position = 0;
    for (const { 0: raw, 1: limit, 2: digits, index } of text.matchAll(this.pattern)) {
      pieces.push({ raw: text.slice(position, index) });
      const id = digits.replace(/./g, char => String(this.digits.indexOf(char)));
      pieces.push({ raw, entry: (limit ? this.boundaries : this.entries)[Number(id)] });
      position = index + raw.length;
    }
    pieces.push({ raw: text.slice(position) });
    return pieces.filter(({ raw }) => raw !== '');
  }

  /**
   * Takes the limits of the tracked stretches out of a text, which is then the one of a
   * document without tracking. A stretch with nothing inside has no limits.
   */
  takeBoundaries(text: string): { text: string; boundaries: BoundaryAt[] } {
    let clean = '';
    const boundaries: BoundaryAt[] = [];
    const starts = new Map<ValueSpan, number>();
    const empty = new Set<ValueSpan>();
    for (const { raw, entry } of this.pieces(text)) {
      if (!entry || entry.type === 'value') {
        clean += raw;
        continue;
      }
      const offset = clean.length;
      if (entry.type === 'start') starts.set(entry.span, offset);
      else if (starts.get(entry.span) === offset) empty.add(entry.span);
      boundaries.push({ offset, entry });
    }
    return { text: clean, boundaries: boundaries.filter(({ entry }) => !empty.has(entry.span)) };
  }

  /** The text with its values as they are. */
  toText(text: string): string {
    return this.split(text)
      .map(piece => (typeof piece === 'string' ? piece : piece.type === 'value' ? piece.text : ''))
      .join('');
  }
}
