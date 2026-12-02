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

/** The values printed by one document. */
export class ValueTable {
  private readonly entries: ValueEntry[] = [];
  private readonly pattern: RegExp;
  private readonly open: string;
  private readonly close: string;
  private readonly digits: string[];

  /** @param alphabet - {@link VALUE_ALPHABET_SIZE} characters that are in no text of the document */
  constructor(alphabet: string[]) {
    [this.open, this.close, ...this.digits] = alphabet;
    this.pattern = new RegExp(`${this.open}([${this.digits.join('')}]+)${this.close}`);
  }

  /** Keeps an entry and returns its marker. */
  add(entry: ValueEntry): string {
    const id = String(this.entries.push(entry) - 1);
    return this.open + id.replace(/\d/g, digit => this.digits[Number(digit)]) + this.close;
  }

  /** The pieces of a text, with the markers as entries. */
  split(text: string): (string | ValueEntry)[] {
    return this.pieces(text).map(({ raw, entry }) => entry ?? raw);
  }

  /** The pieces of a text as it has them, the markers with their entries. */
  pieces(text: string): { raw: string; entry?: ValueEntry }[] {
    if (!text.includes(this.open)) return text ? [{ raw: text }] : [];
    // The odd pieces are the numbers of the markers
    return text
      .split(this.pattern)
      .map((piece, index) => {
        if (index % 2 === 0) return { raw: piece };
        const id = piece.replace(/./g, char => String(this.digits.indexOf(char)));
        return { raw: this.open + piece + this.close, entry: this.entries[Number(id)] };
      })
      .filter(({ raw }) => raw !== '');
  }

  /** The text with its values as they are. */
  toText(text: string): string {
    return this.split(text)
      .map(piece => (typeof piece === 'string' ? piece : piece.type === 'value' ? piece.text : ''))
      .join('');
  }
}
