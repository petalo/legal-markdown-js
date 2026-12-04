/**
 * Remark plugin that resolves the cross-references of a document.
 *
 * `|key|` at the start of the title of a legal header, followed by a blank and the
 * rest of the title, defines the key: `l. |pay| Payment`. Anywhere else it is a
 * reference, and prints what that header prints before its title (see
 * `LegalHeader.prefix`): there is no other numbering.
 *
 * A key has letters, digits, `_`, `.` and `-`. Only a key that is defined is replaced,
 * and only in text: code, HTML, addresses and the values of fields stay as they are. A
 * reference to a key that no header defines stays too, and counts as unresolved. Any
 * other text between pipes, such as `wire | cheque | cash`, is prose.
 *
 * A key at the end of a title that no header defines is the mistake of writing the
 * definition at the end (`l. Intro |intro|`): it is a reference like any other, and it
 * also gets a warning that says where and how to write it.
 *
 * @module plugins/remark/cross-references
 */

import type { Parent, Root } from 'mdast';
import type { Plugin } from 'unified';
import { visit } from 'unist-util-visit';
import type { ValueEntry, ValueTable } from '../../core/pipeline/value-table.js';
import { TemplateError } from '../../errors/index.js';
import type { FieldTracker } from '../../extensions/tracking/field-tracker.js';
import { reportUnresolved, reportWarning, type PluginFile } from './diagnostics.js';
import {
  appendText,
  isLegalHeader,
  isTitle,
  sliceText,
  type EscapedText,
  type LegalHeaderNode,
  type TitleNode,
} from './nodes.js';

/** Options of {@link remarkCrossReferences}. */
export interface CrossReferenceOptions {
  /** Receives how many keys the document defines */
  onDefinitions?: (count: number) => void;
  /** The values of the document: what a reference prints is one more */
  values: ValueTable;
  /** Records the references of the document */
  fieldTracker?: FieldTracker;
  /** Names the origin of a line of the assembled document, for the errors */
  locate: (line: number) => string;
  /** The text of a line of the assembled document, as the author wrote it */
  lineText: (line: number) => string | undefined;
}

interface Definition {
  header: LegalHeaderNode;
  /** Line of the assembled document */
  line?: number;
}

const KEY = '[\\p{L}\\p{M}\\p{N}_.-]+';
const DEFINITION = new RegExp(`^(\\s*)\\|(${KEY})\\|(\\s+|$)`, 'u');
const PIPED_KEY = new RegExp(`\\|(${KEY})\\|`, 'gu');
/** Only the first pipe is taken: the last one may be the first of another reference */
const REFERENCE = new RegExp(`\\|(?=(${KEY})\\|)`, 'gu');
const TRAILING_KEY = new RegExp(`\\|(${KEY})\\|\\s*$`, 'u');

/** A text as it is read, without the marks that print nothing. */
interface VisibleText {
  text: string;
  /** Where each character is in the node */
  offsets: number[];
  hidden: { at: number; raw: string; entry: ValueEntry }[];
}

/** A stretch of a text to replace, by its visible positions. */
interface Replacement {
  start: number;
  end: number;
  text: string;
}

/** Resolves the cross-references of a document. */
const remarkCrossReferences: Plugin<[CrossReferenceOptions], Root> =
  ({ onDefinitions, values, fieldTracker, locate, lineText }) =>
  (tree: Root, file?: PluginFile) => {
    const definitions = new Map<string, Definition>();
    visit(tree, isLegalHeader, (header: LegalHeaderNode) => {
      const found = takeDefinition(header, values);
      if (!found) return;
      const previous = definitions.get(found.key);
      if (previous) throw duplicateError(found.key, found.line, previous.line, locate);
      definitions.set(found.key, { header, line: found.line });
    });

    // A loop repeats a line: one warning for each place
    const told = new Set<string>();
    visit(tree, isTitle, (title: TitleNode) => {
      const found = trailingKey(title, values);
      if (!found || definitions.has(found.key)) return;
      const message = misplacedKey(found.key, found.line, locate, lineText);
      if (told.has(message)) return;
      told.add(message);
      reportWarning(file, message);
    });

    const warned = new Set<string>();
    /** What a reference prints. */
    const print = (key: string, { header }: Definition): string => {
      const { prefix } = header.data.legalHeader;
      const field = `crossref.${key}`;
      fieldTracker?.trackField(field, {
        value: prefix,
        originalValue: `|${key}|`,
        hasLogic: true,
      });
      if (!prefix && !warned.has(key)) {
        warned.add(key);
        reportWarning(file, `The reference |${key}| prints nothing: its header has no number`);
      }
      const span = { field, kind: 'crossref' } as const;
      return values.add({ type: 'value', text: prefix, markdown: false, span });
    };

    visit(tree, 'text', (node: EscapedText, index, parent) => {
      if (!node.value.includes('|')) return;
      const visible = visibleText(node.value, values);
      const replacements: Replacement[] = [];
      const others: string[] = [];
      let position = 0;
      for (const { index: start, 1: key } of visible.text.matchAll(REFERENCE)) {
        const definition = definitions.get(key);
        if (start < position || !definition) continue;
        others.push(visible.text.slice(position, start));
        position = start + key.length + 2;
        replacements.push({ start, end: position, text: print(key, definition) });
      }
      others.push(visible.text.slice(position));
      for (const [reference, key] of others.flatMap(text => [...text.matchAll(PIPED_KEY)])) {
        reportUnresolved(file, reference);
        fieldTracker?.trackField(`crossref.${key}`, {
          value: '',
          originalValue: reference,
          hasLogic: false,
        });
      }
      if (replacements.length > 0) {
        parent!.children[index!] = replaceText(node, visible, replacements);
      }
    });

    onDefinitions?.(definitions.size);
  };

/** Takes the definition of a key out of the title of a header, if it has one. */
function takeDefinition(
  header: LegalHeaderNode,
  values: ValueTable
): { key: string; line?: number } | undefined {
  const [node, ...others] = header.children;
  if (node?.type !== 'text') return undefined;
  const visible = visibleText(node.value, values);
  const match = DEFINITION.exec(visible.text);
  if (!match) return undefined;

  const [whole, before, key, after] = match;
  const hasTitle = others.length > 0 ? after !== '' : visible.text.length > whole.length;
  if (!hasTitle) return undefined;

  header.children[0] = replaceText(node, visible, [{ start: 0, end: whole.length, text: '' }]);
  const from = visible.offsets[before.length];
  const to = visible.offsets[before.length + key.length + 1];
  const lines = visible.hidden
    .filter(({ at }) => at > from && at < to)
    .map(({ entry }) => lineOf(entry));
  return { key, line: lines.find(line => line !== undefined) };
}

/**
 * The key that ends a title, if it has one: the marker that says its line comes right
 * after it, so an escaped key, or one in code, is not one. A key that is the whole
 * title is a reference with no title, not a definition at the end.
 */
function trailingKey(
  title: TitleNode,
  values: ValueTable
): { key: string; line: number } | undefined {
  const leaves = leavesOf(title);
  const last = leaves.at(-1) as EscapedText | undefined;
  if (last?.type !== 'text') return undefined;
  const visible = visibleText(last.value, values);
  const match = TRAILING_KEY.exec(visible.text);
  if (!match) return undefined;
  const hasTitle = leaves.length > 1 || visible.text.slice(0, match.index).trim() !== '';
  if (!hasTitle) return undefined;

  const end = visible.offsets[match.index + match[0].trimEnd().length - 1] + 1;
  const marker = visible.hidden.find(({ at }) => at === end);
  const line = marker && lineOf(marker.entry);
  return line === undefined ? undefined : { key: match[1], line };
}

/** The nodes of a title that hold no others, in order. */
function leavesOf(node: Parent): Parent['children'] {
  return node.children.flatMap(child => ('children' in child ? leavesOf(child) : [child]));
}

/** What to tell about a key at the end of a title: where, and how to write it. */
function misplacedKey(
  key: string,
  line: number,
  locate: (line: number) => string,
  lineText: (line: number) => string | undefined
): string {
  const proposal = proposedHeader(key, lineText(line) ?? '');
  const how = proposal === undefined ? '' : `; write "${proposal}"`;
  return `${locate(line)}: "|${key}|" at the end of a title does not define a reference${how}`;
}

/**
 * The header with its key at the start, written with the text of the document. A
 * Markdown heading has no such form (only `l.` defines a key), and a title that is not
 * plain text in the line, such as one cut by a template block, is not rewritten.
 */
function proposedHeader(key: string, text: string): string | undefined {
  const leader = /(?<![\p{L}\p{N}])(l{1,9})\.[ \t]+/u.exec(text);
  const end = text.lastIndexOf(`|${key}|`);
  if (!leader || end < leader.index + leader[0].length) return undefined;
  const title = text.slice(leader.index + leader[0].length, end).trim();
  const isPlain =
    title !== '' &&
    !/\{\{[#/^!>]/.test(title) &&
    !PIPED_KEY.test(title) &&
    title.split('[').length === title.split(']').length;
  PIPED_KEY.lastIndex = 0;
  return isPlain ? `${leader[1]}. |${key}| ${title}` : undefined;
}

function lineOf(entry: ValueEntry): number | undefined {
  return entry.type === 'value' ? entry.line : undefined;
}

function duplicateError(
  key: string,
  line: number | undefined,
  previous: number | undefined,
  locate: (line: number) => string
): TemplateError {
  const here = line === undefined ? '' : `${locate(line)}: `;
  const there = previous === undefined ? '' : ` at ${locate(previous)}`;
  return new TemplateError(`${here}the reference key "${key}" is already defined${there}`);
}

/** A text as it is read. What a field prints is not read: it is still a marker. */
function visibleText(raw: string, values: ValueTable): VisibleText {
  const visible: VisibleText = { text: '', offsets: [], hidden: [] };
  let at = 0;
  for (const { raw: piece, entry } of values.pieces(raw)) {
    if (entry && lineOf(entry) !== undefined) {
      visible.hidden.push({ at, raw: piece, entry });
    } else {
      visible.text += piece;
      for (let index = 0; index < piece.length; index++) visible.offsets.push(at + index);
    }
    at += piece.length;
  }
  return visible;
}

/** A text with some stretches replaced. The tracking spans that start or end there stay. */
function replaceText(
  node: EscapedText,
  { offsets, hidden }: VisibleText,
  replacements: Replacement[]
): EscapedText {
  const replaced: EscapedText = { type: 'text', value: '' };
  let position = 0;
  for (const { start, end, text } of replacements) {
    const [from, to] = [offsets[start], offsets[end - 1] + 1];
    const lines = hidden.filter(({ at }) => at >= from && at < to).map(({ raw }) => raw);
    const marks = (node.data?.marks ?? []).filter(({ at }) => at > from && at < to);
    const firstEnd = marks.findIndex(({ boundary }) => boundary.type === 'spanEnd');
    const opened = firstEnd < 0 ? marks.length : firstEnd;
    const before = marks.slice(0, opened).map(mark => ({ ...mark, at: 0 }));
    const value = lines.join('') + text;
    const after = marks.slice(opened).map(mark => ({ ...mark, at: value.length }));
    appendText(replaced, sliceText(node, position, from));
    appendText(replaced, { type: 'text', value, data: { marks: [...before, ...after] } });
    position = to;
  }
  appendText(replaced, sliceText(node, position));
  return replaced;
}

export default remarkCrossReferences;
