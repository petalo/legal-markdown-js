/**
 * What a reader sees in an HTML and in a DOCX, as lines that can be compared. Each side
 * is read on its own, from its own rules: the HTML as a browser lays it out, the DOCX as
 * Word does. Neither reading knows the converter.
 *
 * A line is a paragraph: its kind (`p`, `h2`, `pre`, `hr`), `quote`, its indent in twips
 * (480 for each list and 720 for each quote around it), the level and the marker that is printed before it, and its pieces of
 * text with what they are: `{b,i:text}`, `{link=https://x:text}`, `{img}`, `⏎`.
 */
import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';
import { JSDOM } from 'jsdom';
import JSZip from 'jszip';
import { markerReader, roman } from './docx-numbers.js';

const FLAGS = ['b', 'i', 's', 'u', 'code', 'sup', 'sub', 'imported', 'missing', 'logic'] as const;
type Flag = (typeof FLAGS)[number];

interface Piece {
  text: string;
  flags: Set<Flag>;
  link?: string;
}

interface Line {
  head: string;
  pieces: Piece[];
  /** Where an internal link goes is named after the text that is there */
  anchors: string[];
}

const same = (a: Piece, b: Piece) =>
  a.link === b.link && FLAGS.every(flag => a.flags.has(flag) === b.flags.has(flag));

function print(lines: Line[]): string[] {
  const places = new Map<string, string>();
  for (const [index, line] of lines.entries()) {
    const text = line.pieces.map(piece => piece.text).join('');
    const place = `${text.slice(0, 20).trim()}@${index}`;
    for (const anchor of line.anchors) if (!places.has(anchor)) places.set(anchor, place);
  }
  return lines.map(({ head, pieces }) => {
    const joined: Piece[] = [];
    for (const piece of pieces) {
      const last = joined.at(-1);
      if (last && same(last, piece)) last.text += piece.text;
      else if (piece.text) joined.push({ ...piece });
    }
    const text = joined.map(({ text: t, flags, link }) => {
      const target = link?.startsWith('#') ? `#${places.get(link.slice(1)) ?? '?'}` : link;
      const marks = [
        ...FLAGS.filter(flag => flags.has(flag)),
        ...(target === undefined ? [] : [`link=${target}`]),
      ];
      return marks.length ? `{${marks.join()}:${t}}` : t;
    });
    return [head, ...text].join('|');
  });
}

// --- HTML ---------------------------------------------------------------------------

const BLOCKS = new Set(
  (
    'address article aside blockquote body center dd details dialog dir div dl dt fieldset figcaption ' +
    'figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr html legend li main menu nav ol p pre ' +
    'search section summary table tbody td tfoot th thead tr ul caption'
  ).split(' ')
);
const HIDDEN = new Set('script style template head title meta link noscript'.split(' '));
const isElement = (node: AnyNode): node is Element => node.type === 'tag';
const style = (node: Element, name: string) =>
  new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;!]+)`, 'i').exec(node.attribs.style ?? '')?.[1].trim();
const classes = (node: Element) => (node.attribs.class ?? '').split(/\s+/);
const breaks = (value?: string) => /^(always|page|left|right)$/i.test(value ?? '');

function letters(value: number): string {
  let out = '';
  for (let rest = value; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    out = String.fromCharCode(97 + ((rest - 1) % 26)) + out;
  }
  return out;
}

/** The number of an item as CSS writes it. */
function counter(value: number, type: string): string {
  const kind = type.toLowerCase();
  const upper = /^[AI]$/.test(type) || kind.startsWith('upper');
  let text = String(value);
  if (/^a$|alpha|latin/.test(kind) && value > 0) text = letters(value);
  if (/^i$|roman/.test(kind) && value > 0 && value < 4000) text = roman(value);
  return upper ? text.toUpperCase() : text;
}

const BULLETS: Record<string, string> = { disc: '•', circle: '◦', square: '▪' };
const listType = (node: Element) =>
  style(node, 'list-style-type') ?? style(node, 'list-style')?.split(/\s+/)[0];

interface Spot {
  quotes: number;
  /** In a cell of a table that is in a quote */
  inQuote?: boolean;
  /** What the inline elements around the block give to its text */
  flags: Set<Flag>;
  link?: string;
  /** Lists around */
  depth: number;
  marker: { text: string | undefined };
  align?: string;
  /** The indent that the default stylesheet gives a legal header, in twips */
  legal?: number;
}

/** The default stylesheet indents a legal header 1.5em (360 twips) more a level from 3 on. */
const legalIndent = (node: Element) => {
  const level = Number(
    /(?:^|\s)legal-header-level-(\d)(?:\s|$)/.exec(node.attribs.class ?? '')?.[1]
  );
  return level > 2 ? (level - 2) * 360 : 0;
};

/** The HTML without what its own styles hide, as a browser works it out. */
function shown(html: string): string {
  if (!/\bhidden\b|display\s*:\s*none/i.test(html)) return html;
  const dom = new JSDOM(html);
  for (const element of dom.window.document.body.querySelectorAll('*')) {
    if (dom.window.getComputedStyle(element).display === 'none') element.remove();
  }
  return dom.serialize();
}

export interface HtmlModelOptions {
  /** Whether the DOCX has an image. Default: all of them */
  image?: (src: string) => boolean;
  /** Whether the DOCX has the colors of the review */
  review?: boolean;
}

/** The lines of an HTML document, with the default stylesheet. */
export function htmlModel(
  html: string,
  { image = () => true, review: colors = true }: HtmlModelOptions = {}
): string[] {
  const $ = cheerio.load(shown(html));
  const lines: Line[] = [];
  let anchors: string[] = [];
  const ids = new Set(
    $('[id], a[name]')
      .toArray()
      .map(node => (node as Element).attribs.id ?? (node as Element).attribs.name)
  );

  const push = (head: string, pieces: Piece[] = []) => {
    const line = { head, pieces, anchors };
    anchors = [];
    lines.push(line);
    return line;
  };
  const headOf = (kind: string, spot: Spot) => {
    const { text } = spot.marker;
    spot.marker.text = undefined;
    const left = spot.depth * 480 + spot.quotes * 720 + (spot.legal ?? 0);
    const quote = kind === 'p' && (spot.quotes || spot.inQuote);
    return [quote ? 'quote' : kind, left ? `>${left}` : '', text ?? ''].filter(Boolean).join(' ');
  };

  const hasBlock = (node: Element) =>
    $(node)
      .find('*')
      .toArray()
      .some(inner => BLOCKS.has((inner as Element).name));
  const inline = (node: AnyNode) =>
    !isElement(node) || HIDDEN.has(node.name) || (!BLOCKS.has(node.name) && !hasBlock(node));

  const formatOf = (node: Element, flags: Set<Flag>, link?: string) => {
    const next = new Set(flags);
    const add = (names: string, flag: Flag) => {
      if (names.split(' ').includes(node.name)) next.add(flag);
    };
    add('strong b', 'b');
    add('em i cite dfn var', 'i');
    add('s strike del', 's');
    add('u ins', 'u');
    add('code kbd samp tt', 'code');
    if (next.has('code') && !flags.has('code')) {
      // A run has one style: the inner one
      for (const flag of ['imported', 'missing', 'logic'] as const) next.delete(flag);
    }
    add('sup', 'sup');
    add('sub', 'sub');
    const own = classes(node);
    const review = (
      [
        ['imported-value', 'imported'],
        ['missing-value', 'missing'],
        ['highlight', 'logic'],
      ] as const
    ).find(([name]) => own.includes(name))?.[1];
    if (review && colors) {
      for (const flag of ['imported', 'missing', 'logic'] as const) next.delete(flag);
      next.add(review);
      next.delete('code');
    }
    let target = link;
    const href = node.name === 'a' ? node.attribs.href?.trim() : undefined;
    if (href && /^((https?:)?\/\/|mailto:|tel:)/i.test(href)) target = href;
    else if (href?.startsWith('#') && href.length > 1) {
      let to = href.slice(1);
      try {
        to = decodeURIComponent(to);
      } catch {
        // As written
      }
      if (ids.has(to)) target = `#${to}`;
    }
    return { flags: next, link: target };
  };

  const inlinePieces = (nodes: AnyNode[], pre: boolean, spot: Spot): Piece[] => {
    const pieces: Piece[] = [];
    const walk = (node: AnyNode, flags: Set<Flag>, link: string | undefined) => {
      if (node.type === 'text') {
        pieces.push({
          text: pre ? node.data : node.data.replace(/[ \t\r\n\f]+/g, ' '),
          flags,
          link,
        });
        return;
      }
      if (!isElement(node) || HIDDEN.has(node.name)) return;
      const id = node.attribs.id ?? (node.name === 'a' ? node.attribs.name : undefined);
      if (id) anchors.push(id);
      if (node.name === 'br') return void pieces.push({ text: '⏎', flags: new Set(), link });
      if (node.name === 'img') {
        const { src } = node.attribs;
        if (src && image(src)) pieces.push({ text: '{img}', flags: new Set(), link });
        return;
      }
      if (node.name === 'input') {
        if (node.attribs.type === 'checkbox') {
          pieces.push({ text: 'checked' in node.attribs ? '☒' : '☐', flags, link });
        }
        return;
      }
      const { flags: next, link: target } = formatOf(node, flags, link);
      for (const child of node.children) walk(child, next, target);
    };
    for (const node of nodes) walk(node, spot.flags, spot.link);
    if (!pre) collapse(pieces);
    return pieces;
  };

  const group = (nodes: AnyNode[], spot: Spot) => {
    const mine = anchors;
    anchors = [];
    const pieces = inlinePieces(nodes, false, spot);
    anchors = [...mine, ...anchors];
    if (!pieces.some(piece => piece.text)) return;
    push(headOf('p', spot), pieces);
  };

  const blocks = (nodes: AnyNode[], spot: Spot) => {
    for (let index = 0; index < nodes.length; ) {
      const node = nodes[index];
      if (inline(node)) {
        let end = index;
        while (end < nodes.length && inline(nodes[end])) end += 1;
        group(nodes.slice(index, end), spot);
        index = end;
      } else {
        block(node as Element, spot);
        index += 1;
      }
    }
  };

  const block = (node: Element, spot: Spot) => {
    if (node.attribs.id) anchors.push(node.attribs.id);
    const own = classes(node);
    if (
      own.includes('page-break') ||
      own.includes('page-break-before') ||
      breaks(style(node, 'page-break-before')) ||
      breaks(style(node, 'break-before'))
    ) {
      push('PAGE');
    }
    const legal = legalIndent(node);
    content(node, legal ? { ...spot, legal } : spot);
    if (
      own.includes('page-break-after') ||
      breaks(style(node, 'page-break-after')) ||
      breaks(style(node, 'break-after'))
    ) {
      push('PAGE');
    }
  };

  const content = (node: Element, spot: Spot) => {
    if (/^h[1-6]$/.test(node.name)) {
      const pieces = inlinePieces(node.children, false, spot);
      if (pieces.some(piece => piece.text)) push(headOf(node.name, spot), pieces);
      return;
    }
    switch (node.name) {
      case 'hr':
        push(headOf('hr', spot));
        return;
      case 'pre': {
        const pieces = inlinePieces(node.children, true, spot);
        const last = pieces.at(-1);
        if (last) last.text = last.text.replace(/\n$/, '');
        const lined = pieces.flatMap(piece =>
          piece.text
            .split(/(\n)/)
            .map(text =>
              text === '\n'
                ? { text: '⏎', flags: new Set<Flag>(), link: piece.link }
                : { ...piece, text: text.replace(/\n/g, '\\n') }
            )
        );
        push(headOf('pre', spot), lined);
        return;
      }
      case 'ul':
      case 'ol':
        list(node, spot);
        return;
      case 'table':
        table(node, spot);
        return;
      case 'blockquote':
        blocks(node.children, { ...spot, quotes: spot.quotes + 1 });
        return;
      default:
        // Blocks inside an inline element have its format
        blocks(
          node.children,
          BLOCKS.has(node.name) ? spot : { ...spot, ...formatOf(node, spot.flags, spot.link) }
        );
    }
  };

  const list = (node: Element, spot: Spot) => {
    if (spot.marker.text !== undefined) push(headOf('p', spot));
    const parts: (Element | AnyNode[])[] = [];
    const mine = (inner: Element) =>
      !/^([uo]l|table)$/.test(inner.name) &&
      $(inner)
        .find('li')
        .toArray()
        .some(li => $(li).closest('ul,ol').get(0) === node);
    const collect = (parent: Element) => {
      for (const child of parent.children) {
        if (isElement(child) && child.name === 'li') parts.push(child);
        else if (isElement(child) && mine(child)) collect(child);
        else if (isElement(child) || (child.type === 'text' && child.data.trim())) {
          const last = parts.at(-1);
          if (Array.isArray(last)) last.push(child);
          else parts.push([child]);
        }
      }
    };
    collect(node);
    const items = parts.filter(part => !Array.isArray(part));
    const hidden = $(node).closest('.table-of-contents').length > 0;
    const int = (value?: string) =>
      /^\s*[+-]?\d/.test(value ?? '') ? parseInt(value!, 10) : undefined;
    const step = 'reversed' in node.attribs ? -1 : 1;
    let number = int(node.attribs.start) ?? (step < 0 ? items.length : 1);
    const bullet = ['disc', 'circle', 'square'][Math.min($(node).parents('ul,ol').length, 2)];
    for (const item of parts) {
      if (Array.isArray(item)) {
        blocks(item, { ...spot, depth: spot.depth + 1, marker: { text: undefined } });
        continue;
      }
      if (item.attribs.id) anchors.push(item.attribs.id);
      number = int(item.attribs.value) ?? number;
      const type =
        listType(item) ??
        item.attribs.type ??
        listType(node) ??
        node.attribs.type ??
        (node.name === 'ol' ? 'decimal' : bullet);
      const text =
        hidden || type === 'none'
          ? undefined
          : node.name === 'ul'
            ? (BULLETS[type.toLowerCase()] ?? type)
            : `${counter(number, type)}.`;
      number += step;
      const marker = { text: text === undefined ? undefined : `${spot.depth}:${text}` };
      const inner = { ...spot, depth: spot.depth + 1, marker };
      blocks(item.children, inner);
      // A marker is printed though there is nothing after it
      if (marker.text !== undefined) push(headOf('p', inner));
    }
  };

  const table = (node: Element, spot: Spot) => {
    const mine = (selector: string) =>
      $(node)
        .find(selector)
        .toArray()
        .filter(isElement)
        .filter(inner => $(inner).closest('table').get(0) === node);
    for (const caption of mine('caption')) blocks(caption.children, spot);
    if (spot.marker.text !== undefined) push(headOf('p', spot));
    push(headOf('TABLE', spot));
    const rows = mine('tr');
    const taken: boolean[][] = rows.map(() => []);
    const groupEnd = (row: number) => {
      let end = row;
      while (end + 1 < rows.length && rows[end + 1].parent === rows[row].parent) end += 1;
      return end + 1;
    };
    for (const [index, row] of rows.entries()) {
      const cells = row.children.filter(isElement).filter(cell => /^t[dh]$/.test(cell.name));
      if (!cells.length && !taken[index].some(Boolean)) continue;
      push('ROW');
      let column = 0;
      for (const cell of cells) {
        while (taken[index][column]) column += 1;
        const wide = Math.max(1, Number.parseInt(cell.attribs.colspan ?? '1', 10) || 1);
        const asked = Number.parseInt(cell.attribs.rowspan ?? '1', 10);
        const high = Math.min(
          asked === 0 ? Infinity : Math.max(1, asked || 1),
          groupEnd(index) - index
        );
        for (let r = index; r < index + high; r += 1) {
          for (let c = column; c < column + wide; c += 1) taken[r][c] = true;
        }
        const align = style(cell, 'text-align') ?? cell.attribs.align;
        push(`CELL ${column} ${wide}x${high}${align ? ` ${align.toLowerCase()}` : ''}`);
        if (cell.attribs.id) anchors.push(cell.attribs.id);
        blocks(cell.children, {
          quotes: 0,
          inQuote: spot.quotes > 0 || spot.inQuote,
          flags: spot.flags,
          link: spot.link,
          depth: 0,
          marker: { text: undefined },
        });
        column += wide;
      }
    }
    push('END');
  };

  blocks($('body').contents().toArray(), {
    quotes: 0,
    flags: new Set(),
    depth: 0,
    marker: { text: undefined },
  });
  return print(lines);
}

/** Spaces as a browser shows them: one, and none at the ends of a line. */
function collapse(pieces: Piece[]): void {
  let space = true;
  for (const piece of pieces) {
    if (piece.text === '⏎') {
      space = true;
      continue;
    }
    if (space) piece.text = piece.text.replace(/^ /, '');
    if (piece.text) space = piece.text.endsWith(' ');
  }
  let end = true;
  for (const piece of [...pieces].reverse()) {
    if (piece.text === '⏎') end = true;
    else if (piece.text) {
      if (end) piece.text = piece.text.replace(/ $/, '');
      end = end && piece.text === '';
    }
  }
}

// --- DOCX ---------------------------------------------------------------------------

/** The lines of the body of a DOCX. */
export async function docxModel(docx: Uint8Array): Promise<string[]> {
  const zip = await JSZip.loadAsync(docx);
  const read = async (name: string) =>
    cheerio.load((await zip.file(name)?.async('string')) ?? '', { xml: true });
  const $ = await read('word/document.xml');
  const rels = await read('word/_rels/document.xml.rels');
  const marker = markerReader(await zip.file('word/numbering.xml')!.async('string'));
  const styles = await read('word/styles.xml');
  const targets = new Map(
    rels('Relationship')
      .toArray()
      .map(rel => [rel.attribs.Id, rel.attribs.Target])
  );
  const lines: Line[] = [];
  let anchors: string[] = [];
  const push = (head: string, pieces: Piece[] = []) => {
    lines.push({ head, pieces, anchors });
    anchors = [];
  };
  const kids = (node: Element, name: string) =>
    node.children.filter(isElement).filter(child => child.name === name);
  const value = (node: Element | undefined, path: string, name = 'w:val'): string | undefined => {
    let at = node;
    for (const step of path.split('/')) at = at && kids(at, step)[0];
    return at?.attribs[name];
  };
  const on = (props: Element | undefined, name: string) => {
    const found = props && kids(props, name)[0];
    return Boolean(found) && !/^(false|0|none)$/.test(found?.attribs['w:val'] ?? '');
  };
  const indentOf = (styleId: string): number => {
    const found = styles(`w\\:style[w\\:styleId="${styleId}"]`).get(0);
    return Number(value(found, 'w:pPr/w:ind', 'w:left') ?? 0);
  };

  const REVIEW: Record<string, Flag> = {
    inlineCode: 'code',
    importedValue: 'imported',
    missingValue: 'missing',
    logicHighlight: 'logic',
  };

  const paragraph = (p: Element) => {
    const props = kids(p, 'w:pPr')[0];
    const pieces: Piece[] = [];
    const run = (r: Element, link?: string) => {
      const rPr = kids(r, 'w:rPr')[0];
      const flags = new Set<Flag>();
      if (on(rPr, 'w:b')) flags.add('b');
      if (on(rPr, 'w:i')) flags.add('i');
      if (on(rPr, 'w:strike')) flags.add('s');
      if (on(rPr, 'w:u') && !link) flags.add('u');
      if (value(rPr, 'w:vertAlign') === 'superscript') flags.add('sup');
      if (value(rPr, 'w:vertAlign') === 'subscript') flags.add('sub');
      const own = REVIEW[value(rPr, 'w:rStyle') ?? ''];
      if (own) flags.add(own);
      for (const child of r.children.filter(isElement)) {
        if (child.name === 'w:t') {
          // A line break of the XML is not one of the text
          pieces.push({ text: $(child).text().replace(/\n/g, '\\n'), flags, link });
        }
        if (child.name === 'w:br') pieces.push({ text: '⏎', flags: new Set(), link });
        if (child.name === 'w:drawing') pieces.push({ text: '{img}', flags: new Set(), link });
      }
    };
    const walk = (node: Element, link?: string) => {
      for (const child of node.children.filter(isElement)) {
        if (child.name === 'w:r') run(child, link);
        if (child.name === 'w:bookmarkStart') anchors.push(child.attribs['w:name']);
        if (child.name === 'w:hyperlink') {
          const anchor = child.attribs['w:anchor'];
          walk(child, anchor ? `#${anchor}` : targets.get(child.attribs['r:id']));
        }
      }
    };
    walk(p);
    if (on(props, 'w:pageBreakBefore')) push('PAGE');
    const styleId = value(props, 'w:pStyle') ?? '';
    const heading = /^Heading(\d)$/.exec(styleId)?.[1];
    const rule = props && value(props, 'w:pBdr/w:top') !== undefined;
    const mark = marker(
      value(props, 'w:numPr/w:numId'),
      Number(value(props, 'w:numPr/w:ilvl') ?? 0)
    );
    if (!mark && !rule && styleId !== 'codeBlock' && !pieces.some(piece => piece.text)) return;
    const kind = rule
      ? 'hr'
      : heading
        ? `h${heading}`
        : { codeBlock: 'pre', algorithmBlock: 'p', blockQuote: 'quote' }[styleId];
    const left = Number(
      value(props, 'w:ind', 'w:left') ??
        (mark
          ? marker.indent(
              value(props, 'w:numPr/w:numId')!,
              Number(value(props, 'w:numPr/w:ilvl') ?? 0)
            )
          : indentOf(styleId))
    );
    push(
      [kind ?? 'p', left ? `>${left}` : '', mark ? `${value(props, 'w:numPr/w:ilvl')}:${mark}` : '']
        .filter(Boolean)
        .join(' '),
      pieces
    );
  };

  const table = (tbl: Element) => {
    const indent = Number(value(tbl, 'w:tblPr/w:tblInd', 'w:w') ?? 0);
    push(indent > 0 ? `TABLE >${indent}` : 'TABLE');
    const rows = kids(tbl, 'w:tr').map(row => {
      let column = 0;
      return kids(row, 'w:tc').map(cell => {
        const wide = Number(value(cell, 'w:tcPr/w:gridSpan') ?? 1);
        const at = column;
        column += wide;
        const merge = cell.children.filter(isElement).flatMap(props => kids(props, 'w:vMerge'))[0];
        const merged = merge && (merge.attribs['w:val'] ?? 'continue');
        return { cell, at, wide, merged };
      });
    });
    for (const [index, row] of rows.entries()) {
      push('ROW');
      for (const { cell, at, wide, merged } of row) {
        if (merged === 'continue') continue;
        const none = ['top', 'bottom', 'left', 'right'].every(
          side => value(cell, `w:tcPr/w:tcBorders/w:${side}`) === 'none'
        );
        if (none && !$(cell).text()) continue;
        let high = 1;
        if (merged === 'restart') {
          while (rows[index + high]?.some(c => c.at === at && c.merged === 'continue')) high += 1;
        }
        const align = cell.children
          .filter(isElement)
          .map(p => value(p, 'w:pPr/w:jc'))
          .find(Boolean);
        push(`CELL ${at} ${wide}x${high}${align ? ` ${align}` : ''}`);
        body(cell);
      }
    }
    push('END');
  };

  const body = (parent: Element) => {
    for (const child of parent.children.filter(isElement)) {
      if (child.name === 'w:p') paragraph(child);
      if (child.name === 'w:tbl') table(child);
    }
  };
  body($('w\\:body').get(0)!);
  return print(lines);
}
