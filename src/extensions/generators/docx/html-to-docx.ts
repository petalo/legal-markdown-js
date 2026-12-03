import * as fs from 'fs/promises';
import * as cheerio from 'cheerio';
import { ImageRun, type ParagraphChild } from 'docx';
import {
  AlignmentType,
  BorderStyle,
  Bookmark,
  ExternalHyperlink,
  HeadingLevel,
  InternalHyperlink,
  LevelFormat,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalMergeType,
  WidthType,
  type IParagraphOptions,
  type ITableCellOptions,
  type INumberingOptions,
} from 'docx';
import type { AnyNode, Element as DomElement } from 'domhandler';
import type { DocxStylesPreset } from './css-style-adapter.js';
import { resolveDocumentInput, type DocumentSource } from '../../../utils/path-confinement.js';
import { logger } from '../../../utils/logger.js';
import { hasFileSystem } from '../../../utils/runtime-environment.js';
import { fetchRemoteAsset, isRemoteAsset } from './remote-assets.js';

type OrderedListStyle = DocxStylesPreset['lists']['ordered'];
type BulletListStyle = DocxStylesPreset['lists']['bullet'];
type ParagraphAlignment = (typeof AlignmentType)[keyof typeof AlignmentType];
type NumberingLevelFormat = (typeof LevelFormat)[keyof typeof LevelFormat];

const ORDERED_REFERENCES: Record<OrderedListStyle, string> = {
  decimal: 'legalOrderedDecimal',
  lowerLetter: 'legalOrderedLowerLetter',
  upperLetter: 'legalOrderedUpperLetter',
  lowerRoman: 'legalOrderedLowerRoman',
  upperRoman: 'legalOrderedUpperRoman',
};

const BULLET_REFERENCES: Record<BulletListStyle, string> = {
  disc: 'legalBulletDisc',
  circle: 'legalBulletCircle',
  square: 'legalBulletSquare',
  dash: 'legalBulletDash',
};

/** The letters of `type` in an `<ol>` or an `<li>`. Case matters. */
const ORDERED_TYPES: Record<string, OrderedListStyle> = {
  '1': 'decimal',
  a: 'lowerLetter',
  A: 'upperLetter',
  i: 'lowerRoman',
  I: 'upperRoman',
};

const ORDERED_FORMATS: Record<OrderedListStyle, NumberingLevelFormat> = {
  decimal: LevelFormat.DECIMAL,
  lowerLetter: LevelFormat.LOWER_LETTER,
  upperLetter: LevelFormat.UPPER_LETTER,
  lowerRoman: LevelFormat.LOWER_ROMAN,
  upperRoman: LevelFormat.UPPER_ROMAN,
};

/** The deepest level of a numbering in Word */
const LAST_LEVEL = 8;

/** What an item goes on with: the column where Word puts its text, after the number */
const ITEM_INDENT = 720;

/** The indent of the style of a quote */
const QUOTE_INDENT = 720;

/** The width of a table inside an item, so that it ends where the text does */
const ITEM_TABLE_PERCENT = 92;

interface OrderedRun {
  style: OrderedListStyle;
  /** Letters that come before the one that Word counts */
  prefix: string;
  level: number;
  start: number;
}

/** The letters of a number as HTML writes them: after z, aa and ab. */
function letters(value: number): string {
  let text = '';
  for (let rest = value; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    text = String.fromCharCode(97 + ((rest - 1) % 26)) + text;
  }
  return text;
}

/**
 * How Word writes the number that HTML does. After z, Word goes on with aa, bb and cc: all
 * the letters but the last are text. HTML has no letters below 1, nor Roman numbers below
 * 1 and over 3999.
 */
function numbered(style: OrderedListStyle, number: number): Omit<OrderedRun, 'level'> {
  const roman = style === 'lowerRoman' || style === 'upperRoman';
  if (style === 'decimal' || number < 1 || (roman && number > 3999)) {
    return { style: 'decimal', prefix: '', start: number };
  }
  if (roman) return { style, prefix: '', start: number };
  const prefix = letters(Math.floor((number - 1) / 26));
  return {
    style,
    prefix: style === 'upperLetter' ? prefix.toUpperCase() : prefix,
    start: ((number - 1) % 26) + 1,
  };
}

/**
 * The numberings and the bookmarks of one DOCX. Every list that numbers on its own, and every jump in the
 * numbers of a list, has a definition: Word goes on with the numbers of one that is used
 * again, and so do other readers with two instances of the same definition.
 */
export class DocxNumbering {
  private bookmarks = 0;
  readonly definitions = new Map<string, OrderedRun>();

  /** The name of a new bookmark, which its body, header and footer do not repeat */
  bookmark(): string {
    this.bookmarks += 1;
    return `link${this.bookmarks}`;
  }

  orderedRun(run: OrderedRun): { reference: string } {
    const reference = `${ORDERED_REFERENCES[run.style]}${this.definitions.size + 1}`;
    this.definitions.set(reference, run);
    return { reference };
  }
}

interface RunFormatting {
  bold?: boolean;
  italics?: boolean;
  strike?: boolean;
  underline?: boolean;
  superScript?: boolean;
  style?: string;
  color?: string;
  /** Inside a link */
  link?: boolean;
  preserveWhitespace?: boolean;
}

interface BlockContext {
  inTableOfContents: boolean;
  /** Text and inline elements next to each other are one paragraph */
  groupInline?: boolean;
  /** The level of the lists that come next */
  listLevel?: number;
}

/** The item of a list, or the cell, that blocks are in. */
interface Holder {
  /** The number or bullet, until the first paragraph takes it */
  marker?: { reference: string; level: number };
  /** The indent of what comes after that paragraph */
  indent: number;
  alignment?: ParagraphAlignment;
  formatting?: RunFormatting;
}

export interface HtmlToDocxConversionOptions {
  styles: DocxStylesPreset;
  includeHighlighting: boolean;
  /** The numberings of the document, which its body, header and footer share */
  numbering: DocxNumbering;
  /** The targets of the links of the HTML, see {@link findAnchors} */
  anchors?: Anchors;
  /** The item or the cell that is being written */
  holder?: Holder;
  basePath?: string;
  /** Directories outside `basePath` that local images may also come from */
  importRoots?: readonly string[];
  /** The document, to name file and line when an image is rejected */
  source?: DocumentSource;
  /** What has already been warned about: the variants of a document share it */
  warned?: Set<string>;
}

/** Targets of the internal links of an HTML: the bookmark of each id, and where it goes. */
interface Anchors {
  names: Map<string, string>;
  markers: Map<AnyNode, string>;
}

const BLOCK_TAGS = new Set(
  (
    'address article aside blockquote body caption center dd details dialog dir div dl dt ' +
    'fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr html legend li ' +
    'main menu nav ol p pre search section summary table tbody td tfoot th thead tr ul'
  ).split(' ')
);

/** Whether a node of an item or a cell is in a paragraph with those next to it. */
function flowsInline($: cheerio.CheerioAPI, node: AnyNode): boolean {
  if (!isElement(node)) return true;
  return (
    !BLOCK_TAGS.has(node.name) &&
    !$(node)
      .find('*')
      .toArray()
      .some(inner => BLOCK_TAGS.has(inner.name))
  );
}

/** One space where HTML shows one, and none at the ends of a line. */
function collapseSpaces($: cheerio.CheerioAPI, nodes: AnyNode[]): void {
  let space = true;
  let last: { data: string } | undefined;
  const endLine = () => {
    if (last) last.data = last.data.replace(/ $/, '');
    last = undefined;
    space = true;
  };
  const walk = (node: AnyNode): void => {
    if (node.type === 'text') {
      let text = node.data.replace(/[ \t\r\n\f]+/g, ' ');
      if (space) text = text.replace(/^ /, '');
      node.data = text;
      if (!text) return;
      last = node;
      space = text.endsWith(' ');
    } else if (isElement(node)) {
      if (node.name === 'br') endLine();
      else if (node.name === 'img') {
        last = undefined;
        space = false;
      } else node.children.forEach(walk);
    }
  };
  nodes.forEach(walk);
  endLine();
}

/** A paragraph. The first one of an item has its marker, and the others its indent. */
function paragraph(
  options: HtmlToDocxConversionOptions,
  properties: IParagraphOptions,
  ownIndent = 0
): Paragraph {
  const { holder } = options;
  if (!holder) return new Paragraph(properties);
  const { marker, indent, alignment } = holder;
  const own = { ...(alignment ? { alignment } : {}), ...properties };
  if (marker) {
    holder.marker = undefined;
    return new Paragraph({ ...own, numbering: marker });
  }
  return new Paragraph(indent ? { ...own, indent: { left: indent + ownIndent } } : own);
}

const INLINE_TAGS = new Set(
  (
    'a abbr b bdi bdo br cite code del dfn em i img ins kbd mark q s samp small span strike ' +
    'strong sub sup time u var wbr'
  ).split(' ')
);

function isInline(node: AnyNode): boolean {
  return getTextNodeData(node) !== null || (isElement(node) && INLINE_TAGS.has(node.name));
}

/** The id that a link of the same document names, or `undefined`. */
function internalTarget(href: string | undefined): string | undefined {
  if (!href?.startsWith('#') || href.length < 2) return undefined;
  try {
    return decodeURIComponent(href.slice(1));
  } catch {
    return href.slice(1);
  }
}

/** Where the bookmark of an element can go: in the first text that becomes a paragraph. */
function bookmarkPlace($: cheerio.CheerioAPI, target: DomElement): DomElement | undefined {
  const holds = /^(p|h[1-6]|li|pre)$/;
  let place: DomElement | undefined = target;
  while (place) {
    const element: DomElement = place;
    if (element.name === 'li') {
      const [first] = $(element)
        .contents()
        .toArray()
        .filter(node => isElement(node) || $(node).text().trim());
      if (first && isElement(first) && BLOCK_TAGS.has(first.name)) {
        place = first;
        continue;
      }
    }
    if (element.name !== 'img' && (holds.test(element.name) || INLINE_TAGS.has(element.name))) {
      return element;
    }
    const inner = $(element).find('p,h1,h2,h3,h4,h5,h6,li,pre,td,th').toArray().find(isElement);
    if (inner) {
      place = inner;
    } else if ($(element).text().trim()) {
      return element;
    } else {
      // Nothing to write here: what comes after it
      place = $(element).nextAll().toArray().find(isElement);
    }
  }
  return undefined;
}

/** Puts a marker in the target of every internal link. A link with no target is not one. */
function findAnchors($: cheerio.CheerioAPI, numbering: DocxNumbering): Anchors {
  const anchors: Anchors = { names: new Map(), markers: new Map() };
  const wanted = new Set(
    $('a[href]')
      .toArray()
      .map(link => internalTarget(link.attribs.href))
  );
  for (const target of $('[id], a[name]').toArray().filter(isElement)) {
    const id = target.attribs.id ?? target.attribs.name;
    if (!id || !wanted.has(id) || anchors.names.has(id)) continue;
    const place = bookmarkPlace($, target);
    if (!place) continue;
    const marker = $('<span></span>').get(0);
    if (!marker) continue;
    $(place).prepend(marker);
    const name = numbering.bookmark();
    anchors.names.set(id, name);
    anchors.markers.set(marker, name);
  }
  return anchors;
}

function isElement(node: AnyNode): node is DomElement {
  return node.type === 'tag';
}

function getTextNodeData(node: AnyNode): string | null {
  const maybeText = node as { type?: string; data?: unknown };
  if (maybeText.type !== 'text') {
    return null;
  }

  return typeof maybeText.data === 'string' ? maybeText.data : null;
}

function normalizeText(input: string, preserveWhitespace = false): string {
  const normalized = input.replace(/\u00a0/g, ' ');

  if (preserveWhitespace) {
    return normalized;
  }

  return normalized.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ');
}

function getClassList(node: DomElement): string[] {
  return (node.attribs?.class ?? '')
    .split(/\s+/)
    .map(item => item.trim())
    .filter(Boolean);
}

function parseStyleAttribute(styleAttribute: string | undefined): Map<string, string> {
  const declarations = new Map<string, string>();

  if (!styleAttribute) {
    return declarations;
  }

  for (const declaration of styleAttribute.split(';')) {
    const separator = declaration.indexOf(':');
    if (separator <= 0) {
      continue;
    }

    const property = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration
      .slice(separator + 1)
      .replace(/\s*!important\s*$/i, '')
      .trim();
    if (!property || !value) {
      continue;
    }

    declarations.set(property, value);
  }

  return declarations;
}

function getInlineStyleProperty(node: DomElement, property: string): string | undefined {
  return parseStyleAttribute(node.attribs?.style).get(property.toLowerCase());
}

function parsePixelDimension(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseFloat(value.replace('px', '').trim());
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.round(parsed);
}

function isBreakDirective(value: string | undefined): boolean {
  if (!value) {
    return false;
  }

  const normalized = value.trim().toLowerCase();
  return (
    normalized === 'always' ||
    normalized === 'page' ||
    normalized === 'left' ||
    normalized === 'right'
  );
}

function hasPageBreakBefore(node: DomElement, classList: string[]): boolean {
  if (classList.includes('page-break') || classList.includes('page-break-before')) {
    return true;
  }

  return (
    isBreakDirective(getInlineStyleProperty(node, 'page-break-before')) ||
    isBreakDirective(getInlineStyleProperty(node, 'break-before'))
  );
}

function hasPageBreakAfter(node: DomElement, classList: string[]): boolean {
  if (classList.includes('page-break-after')) {
    return true;
  }

  return (
    isBreakDirective(getInlineStyleProperty(node, 'page-break-after')) ||
    isBreakDirective(getInlineStyleProperty(node, 'break-after'))
  );
}

function resolveParagraphAlignment(
  node: DomElement,
  classList: string[]
): ParagraphAlignment | undefined {
  if (classList.includes('text-center')) {
    return AlignmentType.CENTER;
  }

  const inlineAlignment = getInlineStyleProperty(node, 'text-align')?.toLowerCase();
  if (!inlineAlignment) {
    return undefined;
  }

  if (inlineAlignment === 'center') return AlignmentType.CENTER;
  if (inlineAlignment === 'right' || inlineAlignment === 'end') return AlignmentType.RIGHT;
  if (inlineAlignment === 'justify') return AlignmentType.JUSTIFIED;
  return AlignmentType.LEFT;
}

function resolveRunFormattingFromClasses(
  classList: string[],
  options: HtmlToDocxConversionOptions
): RunFormatting {
  const formatting: RunFormatting = {};

  if (classList.includes('text-muted')) {
    formatting.color = options.styles.colors.muted;
  }

  return formatting;
}

function resolveParagraphStyleId(
  classList: string[],
  options: HtmlToDocxConversionOptions,
  fallbackStyle: string
): string {
  if (classList.includes('confidential')) {
    return options.styles.styleIds.confidentialBanner;
  }

  if (classList.includes('separator')) {
    return options.styles.styleIds.separatorBanner;
  }

  if (classList.includes('algorithm')) {
    return options.styles.styleIds.algorithmBlock;
  }

  if (classList.includes('table-of-contents')) {
    return options.styles.styleIds.tocContainer;
  }

  return fallbackStyle;
}

/** The type that the HTML gives to a list or to an item, if it does. CSS is over `type`. */
function givenOrderedStyle(
  node: DomElement,
  stylesheet: OrderedListStyle
): OrderedListStyle | undefined {
  const css =
    getInlineStyleProperty(node, 'list-style-type') ?? getInlineStyleProperty(node, 'list-style');
  for (const value of css?.split(/\s+/) ?? []) {
    const style = parseOrderedListStyle(value);
    if (style) return style;
  }
  return stylesheet === 'decimal' ? ORDERED_TYPES[node.attribs?.type ?? ''] : undefined;
}

/** The integer of `start` or `value`, as HTML reads it. */
function integerAttribute(node: DomElement, name: string): number | undefined {
  const found = /^\s*([+-]?\d+)/.exec(node.attribs?.[name] ?? '');
  return found ? Number.parseInt(found[1], 10) : undefined;
}

function parseOrderedListStyle(rawValue: string | undefined): OrderedListStyle | undefined {
  if (!rawValue) {
    return undefined;
  }

  const value = rawValue.trim().toLowerCase();
  if (value === 'decimal') return 'decimal';
  if (value === 'lower-alpha' || value === 'lower-latin') return 'lowerLetter';
  if (value === 'upper-alpha' || value === 'upper-latin') return 'upperLetter';
  if (value === 'lower-roman') return 'lowerRoman';
  if (value === 'upper-roman') return 'upperRoman';
  return undefined;
}

function parseBulletListStyle(rawValue: string | undefined): BulletListStyle | undefined {
  if (!rawValue) {
    return undefined;
  }

  const value = rawValue.trim().toLowerCase();
  if (value === 'disc') return 'disc';
  if (value === 'circle') return 'circle';
  if (value === 'square') return 'square';
  if (value === 'dash') return 'dash';
  return undefined;
}

function suppressListMarkers(
  context: BlockContext,
  listStyleType: string | undefined,
  listNode: DomElement,
  classList: string[]
): boolean {
  if (context.inTableOfContents || classList.includes('table-of-contents')) {
    return true;
  }

  if (listStyleType?.trim().toLowerCase() === 'none') {
    return true;
  }

  const liStyleType = getInlineStyleProperty(listNode, 'list-style')?.trim().toLowerCase();
  if (liStyleType === 'none') {
    return true;
  }

  return false;
}

function createPageBreakParagraph(): Paragraph {
  return new Paragraph({
    pageBreakBefore: true,
    children: [new TextRun('')],
  });
}

function createTextRun(
  text: string,
  formatting: RunFormatting,
  options: HtmlToDocxConversionOptions
): TextRun {
  const { styleIds, colors, linkUnderline } = options.styles;
  // A run has one style: one of its own (code, highlight) keeps it and the underline
  const underline =
    formatting.underline || (formatting.link && formatting.style && linkUnderline)
      ? formatting.link && linkUnderline
        ? { color: colors.link }
        : {}
      : undefined;
  return new TextRun({
    text,
    bold: formatting.bold,
    italics: formatting.italics,
    strike: formatting.strike,
    underline,
    superScript: formatting.superScript,
    style: formatting.style ?? (formatting.link ? styleIds.link : undefined),
    color: formatting.color,
  });
}

function placeholderAwareRuns(
  text: string,
  options: HtmlToDocxConversionOptions,
  formatting: RunFormatting
): TextRun[] {
  if (!options.includeHighlighting || formatting.style) {
    return [createTextRun(text, formatting, options)];
  }

  const matches = Array.from(text.matchAll(/\{\{[^}]+\}\}/g));
  if (!matches.length) {
    return [createTextRun(text, formatting, options)];
  }

  const runs: TextRun[] = [];
  let cursor = 0;
  for (const match of matches) {
    const token = match[0];
    const start = match.index ?? -1;
    if (start < 0) {
      continue;
    }

    if (start > cursor) {
      runs.push(createTextRun(text.slice(cursor, start), formatting, options));
    }

    runs.push(
      createTextRun(token, { ...formatting, style: options.styles.styleIds.missingValue }, options)
    );
    cursor = start + token.length;
  }

  if (cursor < text.length) {
    runs.push(createTextRun(text.slice(cursor), formatting, options));
  }

  return runs.length ? runs : [createTextRun(text, formatting, options)];
}

/** Warns of something that is left out, unless `warned` already holds it. */
export function warnOnce(problem: string, warned?: Set<string>): void {
  if (warned?.has(problem)) return;
  warned?.add(problem);
  logger.warn(problem);
}

async function loadImageData(
  source: string,
  options: HtmlToDocxConversionOptions
): Promise<Buffer | undefined> {
  if (!source) {
    return undefined;
  }

  if (source.startsWith('data:image/')) {
    const commaIndex = source.indexOf(',');
    if (commaIndex < 0) {
      return undefined;
    }

    const encoded = source.slice(commaIndex + 1);
    return Buffer.from(encoded, 'base64');
  }

  if (isRemoteAsset(source)) {
    return fetchRemoteAsset(source);
  }

  if (!hasFileSystem()) {
    logger.warn('Skipping image: files cannot be read in the browser', { source });
    return undefined;
  }
  const resolved = resolveDocumentInput(source, 'image', {
    dir: options.basePath ?? process.cwd(),
    roots: options.importRoots,
    source: options.source,
  });

  try {
    return await fs.readFile(resolved);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    warnOnce(`Image "${source}" left out: ${reason}`, options.warned);
    return undefined;
  }
}

function headingForTag(
  tagName: string
): (typeof HeadingLevel)[keyof typeof HeadingLevel] | undefined {
  switch (tagName) {
    case 'h1':
      return HeadingLevel.HEADING_1;
    case 'h2':
      return HeadingLevel.HEADING_2;
    case 'h3':
      return HeadingLevel.HEADING_3;
    case 'h4':
      return HeadingLevel.HEADING_4;
    case 'h5':
      return HeadingLevel.HEADING_5;
    case 'h6':
      return HeadingLevel.HEADING_6;
    default:
      return undefined;
  }
}

function getHighlightStyleId(
  classList: string[],
  stylePreset: DocxStylesPreset,
  includeHighlighting: boolean
): string | undefined {
  if (!includeHighlighting) {
    return undefined;
  }

  if (classList.includes('imported-value')) {
    return stylePreset.styleIds.importedValue;
  }

  if (classList.includes('missing-value')) {
    return stylePreset.styleIds.missingValue;
  }

  if (classList.includes('highlight')) {
    return stylePreset.styleIds.logicHighlight;
  }

  return undefined;
}

async function runFromImage(
  node: DomElement,
  options: HtmlToDocxConversionOptions
): Promise<ImageRun | undefined> {
  const attributes = node.attribs ?? {};
  const src = attributes.src;
  if (!src) {
    return undefined;
  }

  const data = await loadImageData(src, options);
  if (!data) {
    return undefined;
  }

  const width = parsePixelDimension(attributes.width, 160);
  const height = parsePixelDimension(attributes.height, 48);
  const lowerSrc = src.toLowerCase();
  const imageType =
    lowerSrc.includes('image/jpeg') || lowerSrc.endsWith('.jpg') || lowerSrc.endsWith('.jpeg')
      ? 'jpg'
      : lowerSrc.includes('image/gif') || lowerSrc.endsWith('.gif')
        ? 'gif'
        : lowerSrc.includes('image/bmp') || lowerSrc.endsWith('.bmp')
          ? 'bmp'
          : 'png';

  return new ImageRun({
    data,
    type: imageType,
    transformation: {
      width,
      height,
    },
  });
}

async function nodesToRuns(
  $: cheerio.CheerioAPI,
  nodes: AnyNode[],
  options: HtmlToDocxConversionOptions,
  formatting: RunFormatting = {}
): Promise<ParagraphChild[]> {
  const runs: ParagraphChild[] = [];

  for (const node of nodes) {
    const textData = getTextNodeData(node);
    if (textData !== null) {
      const text = normalizeText(textData, formatting.preserveWhitespace === true);
      if (!text) {
        continue;
      }

      const lines = options.holder && formatting.preserveWhitespace ? text.split(/\r?\n/) : [text];
      for (const [index, line] of lines.entries()) {
        if (index) runs.push(new TextRun({ break: 1 }));
        if (line) runs.push(...placeholderAwareRuns(line, options, formatting));
      }
      continue;
    }

    if (!isElement(node)) {
      continue;
    }

    const tagName = node.name.toLowerCase();
    const children = $(node).contents().toArray();

    if (tagName === 'br') {
      runs.push(new TextRun({ break: 1 }));
      continue;
    }

    if (tagName === 'img') {
      const image = await runFromImage(node, options);
      if (image) {
        runs.push(image);
      }
      continue;
    }

    const marker = options.anchors?.markers.get(node);
    if (marker) {
      runs.push(new Bookmark({ id: marker, children: [] }));
      continue;
    }

    if (tagName === 'a') {
      const href = node.attribs?.href?.trim();
      const link = href && /^((https?:)?\/\/|mailto:|tel:)/i.test(href) ? href : undefined;
      const id = internalTarget(href);
      const anchor = id === undefined ? undefined : options.anchors?.names.get(id);
      const isLink = link !== undefined || anchor !== undefined;
      const linkChildren = await nodesToRuns($, children, options, {
        ...formatting,
        // The color of a link is its own, not that of the text around it
        ...(isLink ? { link: true, color: undefined } : {}),
      });
      if (!linkChildren.length) {
        continue;
      }

      if (link) {
        runs.push(new ExternalHyperlink({ link, children: linkChildren }));
      } else if (anchor) {
        runs.push(new InternalHyperlink({ anchor, children: linkChildren }));
      } else {
        runs.push(...linkChildren);
      }
      continue;
    }

    const classList = getClassList(node);
    const nextFormatting: RunFormatting = {
      ...formatting,
      ...resolveRunFormattingFromClasses(classList, options),
    };

    if (tagName === 'strong' || tagName === 'b') {
      nextFormatting.bold = true;
    }

    if (tagName === 'em' || tagName === 'i') {
      nextFormatting.italics = true;
    }

    if (tagName === 's' || tagName === 'strike' || tagName === 'del') {
      nextFormatting.strike = true;
    }

    if (tagName === 'u') {
      nextFormatting.underline = true;
    }

    if (tagName === 'sup') {
      nextFormatting.superScript = true;
    }

    if (tagName === 'code') {
      nextFormatting.style = options.styles.styleIds.inlineCode;
    }

    const highlightStyle = getHighlightStyleId(
      classList,
      options.styles,
      options.includeHighlighting
    );
    if (highlightStyle) {
      nextFormatting.style = highlightStyle;
    }

    const childRuns = await nodesToRuns($, children, options, nextFormatting);
    runs.push(...childRuns);
  }

  return runs;
}

async function elementToParagraph(
  $: cheerio.CheerioAPI,
  node: DomElement,
  options: HtmlToDocxConversionOptions,
  fallbackStyle: string,
  runFormatting: RunFormatting = {}
): Promise<Paragraph> {
  const classList = getClassList(node);
  const style = resolveParagraphStyleId(classList, options, fallbackStyle);
  const alignment = resolveParagraphAlignment(node, classList);
  const classRunFormatting = resolveRunFormattingFromClasses(classList, options);
  const contents = $(node).contents().toArray();
  if (options.holder && !runFormatting.preserveWhitespace) collapseSpaces($, contents);
  const children = await nodesToRuns($, contents, options, {
    ...options.holder?.formatting,
    ...runFormatting,
    ...classRunFormatting,
  });

  return paragraph(
    options,
    {
      style,
      ...(alignment ? { alignment } : {}),
      ...(hasPageBreakBefore(node, classList) ? { pageBreakBefore: true } : {}),
      children: children.length ? children : [new TextRun('')],
    },
    style === options.styles.styleIds.blockQuote ? QUOTE_INDENT : 0
  );
}

async function listToBlocks(
  $: cheerio.CheerioAPI,
  listNode: DomElement,
  options: HtmlToDocxConversionOptions,
  ordered: boolean,
  context: BlockContext
): Promise<Array<Paragraph | Table>> {
  const blocks: Array<Paragraph | Table> = [];
  const level = Math.min(context.listLevel ?? 0, LAST_LEVEL);
  const listClassList = getClassList(listNode);
  const inlineListStyle = getInlineStyleProperty(listNode, 'list-style-type');
  const hideMarkers = suppressListMarkers(context, inlineListStyle, listNode, listClassList);

  const stylesheetStyle = options.styles.lists.ordered;
  const listStyle = givenOrderedStyle(listNode, stylesheetStyle);
  const bulletStyle = parseBulletListStyle(inlineListStyle) ?? options.styles.lists.bullet;

  const liElements = $(listNode).children('li').toArray().filter(isElement);

  const step = 'reversed' in (listNode.attribs ?? {}) ? -1 : 1;
  let number = integerAttribute(listNode, 'start') ?? (step < 0 ? liElements.length : 1);
  // What Word writes next if the item goes on with the same numbering
  let current: { key: string; next: number; reference: string } | undefined;

  for (const li of liElements) {
    const liClassList = getClassList(li);
    const liListStyle = getInlineStyleProperty(li, 'list-style-type');
    const liHideMarker = liListStyle?.trim().toLowerCase() === 'none';

    number = integerAttribute(li, 'value') ?? number;
    let reference: string | undefined;
    if (!hideMarkers && !liHideMarker) {
      if (ordered) {
        const style = givenOrderedStyle(li, stylesheetStyle) ?? listStyle ?? stylesheetStyle;
        const run = { ...numbered(style, number), level };
        const key = `${run.style} ${run.prefix}`;
        if (current?.key !== key || current.next !== number) {
          current = { key, next: number, ...options.numbering.orderedRun(run) };
        }
        current.next += 1;
        reference = current.reference;
      } else {
        reference = BULLET_REFERENCES[bulletStyle];
      }
    }
    number += step;

    const holder: Holder = {
      marker: reference === undefined ? undefined : { reference, level },
      indent: reference === undefined ? 0 : ITEM_INDENT,
      alignment: resolveParagraphAlignment(li, liClassList),
      formatting: resolveRunFormattingFromClasses(liClassList, options),
    };
    const inner = { ...options, holder };
    const itemBlocks = await nodesToBlocks($, $(li).contents().toArray(), inner, {
      ...context,
      groupInline: true,
      listLevel: level + 1,
    });
    if (!itemBlocks.length || holder.marker) {
      itemBlocks.push(emptyParagraph(inner));
    }
    blocks.push(...itemBlocks);
  }

  return blocks;
}

function emptyParagraph(options: HtmlToDocxConversionOptions): Paragraph {
  return paragraph(options, {
    style: options.styles.styleIds.body,
    children: [new TextRun('')],
  });
}

/** A cell of a table, or the space that one takes in a row below or that none takes. */
interface PlacedCell {
  element?: DomElement;
  column: number;
  width: number;
  merge?: (typeof VerticalMergeType)[keyof typeof VerticalMergeType];
}

/** The cells of each row as HTML places them, with those that come down from rows above. */
function placeCells($: cheerio.CheerioAPI, rowElements: DomElement[]): PlacedCell[][] {
  const rows: PlacedCell[][] = rowElements.map(() => []);
  const takenBy = (row: number, column: number) =>
    rows[row].find(cell => cell.column <= column && column < cell.column + cell.width);

  for (const [row, rowElement] of rowElements.entries()) {
    // A cell does not go beyond its group of rows
    let groupRows = 1;
    while (rowElements[row + groupRows]?.parent === rowElement.parent) groupRows += 1;

    let column = 0;
    for (const element of $(rowElement).children('th,td').toArray().filter(isElement)) {
      while (takenBy(row, column)) column += 1;
      const asked = Math.min(Math.max(integerAttribute(element, 'colspan') ?? 1, 1), 1000);
      let width = 1;
      while (width < asked && !takenBy(row, column + width)) width += 1;
      const askedRows = integerAttribute(element, 'rowspan') ?? 1;
      const height = askedRows === 0 ? groupRows : Math.min(Math.max(askedRows, 1), groupRows);
      for (let below = 0; below < height; below += 1) {
        rows[row + below].push({
          column,
          width,
          ...(below === 0 ? { element } : {}),
          ...(height > 1
            ? { merge: below === 0 ? VerticalMergeType.RESTART : VerticalMergeType.CONTINUE }
            : {}),
        });
      }
      column += width;
    }
  }

  for (const cells of rows) {
    cells.sort((left, right) => left.column - right.column);
    for (let index = 0, column = 0; index < cells.length; index += 1) {
      const next = cells[index].column;
      if (next > column) cells.splice(index, 0, { column, width: next - column });
      column = cells[index].column + cells[index].width;
    }
  }
  return rows;
}

const NO_BORDER = { style: BorderStyle.NONE, color: 'FFFFFF', size: 0 };
const NO_BORDERS = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER };

/** The alignment of a cell: that of its column in Markdown is an `align`. */
function resolveCellAlignment(
  node: DomElement,
  classList: string[]
): ParagraphAlignment | undefined {
  const own = resolveParagraphAlignment(node, classList);
  if (own) return own;
  const align = node.attribs?.align?.trim().toLowerCase();
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'right') return AlignmentType.RIGHT;
  if (align === 'justify') return AlignmentType.JUSTIFIED;
  return align === 'left' ? AlignmentType.LEFT : undefined;
}

async function tableFromElement(
  $: cheerio.CheerioAPI,
  tableNode: DomElement,
  options: HtmlToDocxConversionOptions,
  context: BlockContext
): Promise<Table> {
  const classList = getClassList(tableNode);
  const isSignaturesTable = classList.includes('signatures');
  const { holder: around, ...cellOptions } = options;
  const indent = around?.indent ?? 0;
  const rowElements = $(tableNode)
    .find('tr')
    .toArray()
    .filter(isElement)
    .filter(row => $(row).closest('table').get(0) === tableNode)
    .filter(
      row => !isSignaturesTable || !$(row).children('th').length || $(row).children('td').length > 0
    );

  const rows: TableRow[] = [];

  for (const placed of placeCells($, rowElements)) {
    if (!placed.length) {
      continue;
    }

    const cells: TableCell[] = [];

    for (const { element, column, width, merge } of placed) {
      const spans: Partial<ITableCellOptions> = {
        ...(width > 1 ? { columnSpan: width } : {}),
        ...(merge ? { verticalMerge: merge } : {}),
      };
      const tag = element?.name.toLowerCase() ?? 'td';
      const holder: Holder | undefined = element && {
        indent: 0,
        alignment: resolveCellAlignment(element, getClassList(element)),
        formatting: resolveRunFormattingFromClasses(getClassList(element), options),
      };
      const blocks = element
        ? await nodesToBlocks(
            $,
            $(element).contents().toArray(),
            { ...cellOptions, holder },
            {
              inTableOfContents: context.inTableOfContents,
              groupInline: true,
            }
          )
        : [];
      // Word wants a paragraph at the end of a cell
      const blockChildren =
        blocks.at(-1) instanceof Paragraph
          ? blocks
          : [...blocks, new Paragraph({ style: options.styles.styleIds.body, children: [] })];

      if (!element && !merge) {
        cells.push(new TableCell({ ...spans, children: blockChildren, borders: NO_BORDERS }));
        continue;
      }

      const signatureBottomBorder = {
        style: BorderStyle.SINGLE,
        color: options.styles.colors.primary,
        size: 10,
      };

      const defaultBorders = {
        top: {
          style: BorderStyle.SINGLE,
          color: options.styles.table.borderColor,
          size: 4,
        },
        bottom: {
          style: BorderStyle.SINGLE,
          color: options.styles.table.borderColor,
          size: 4,
        },
        left: {
          style: BorderStyle.SINGLE,
          color: options.styles.table.borderColor,
          size: 4,
        },
        right: {
          style: BorderStyle.SINGLE,
          color: options.styles.table.borderColor,
          size: 4,
        },
      };

      cells.push(
        new TableCell({
          ...spans,
          children: blockChildren,
          ...(isSignaturesTable
            ? {}
            : {
                shading:
                  tag === 'th'
                    ? {
                        fill: options.styles.table.headerFill,
                        type: ShadingType.CLEAR,
                        color: options.styles.table.headerTextColor,
                      }
                    : {
                        fill: options.styles.table.cellFill,
                        type: ShadingType.CLEAR,
                        color: options.styles.table.headerTextColor,
                      },
              }),
          margins: {
            top: 80,
            bottom: 80,
            left: 120,
            right: 120,
          },
          ...(isSignaturesTable
            ? {
                width: {
                  size: column === 0 ? 33 : 67,
                  type: WidthType.PERCENTAGE,
                },
                borders: {
                  top: {
                    style: BorderStyle.NONE,
                    color: 'FFFFFF',
                    size: 0,
                  },
                  bottom: signatureBottomBorder,
                  left: {
                    style: BorderStyle.NONE,
                    color: 'FFFFFF',
                    size: 0,
                  },
                  right: {
                    style: BorderStyle.NONE,
                    color: 'FFFFFF',
                    size: 0,
                  },
                },
              }
            : { borders: defaultBorders }),
        })
      );
    }

    rows.push(new TableRow({ children: cells }));
  }

  return new Table({
    rows,
    width: {
      size: indent ? ITEM_TABLE_PERCENT : 100,
      type: WidthType.PERCENTAGE,
    },
    ...(indent ? { indent: { size: indent, type: WidthType.DXA } } : {}),
    borders: isSignaturesTable
      ? {
          top: {
            style: BorderStyle.NONE,
            color: 'FFFFFF',
            size: 0,
          },
          bottom: {
            style: BorderStyle.NONE,
            color: 'FFFFFF',
            size: 0,
          },
          left: {
            style: BorderStyle.NONE,
            color: 'FFFFFF',
            size: 0,
          },
          right: {
            style: BorderStyle.NONE,
            color: 'FFFFFF',
            size: 0,
          },
          insideHorizontal: {
            style: BorderStyle.NONE,
            color: 'FFFFFF',
            size: 0,
          },
          insideVertical: {
            style: BorderStyle.NONE,
            color: 'FFFFFF',
            size: 0,
          },
        }
      : {
          top: {
            style: BorderStyle.SINGLE,
            color: options.styles.table.borderColor,
            size: 4,
          },
          bottom: {
            style: BorderStyle.SINGLE,
            color: options.styles.table.borderColor,
            size: 4,
          },
          left: {
            style: BorderStyle.SINGLE,
            color: options.styles.table.borderColor,
            size: 4,
          },
          right: {
            style: BorderStyle.SINGLE,
            color: options.styles.table.borderColor,
            size: 4,
          },
          insideHorizontal: {
            style: BorderStyle.SINGLE,
            color: options.styles.table.borderColor,
            size: 4,
          },
          insideVertical: {
            style: BorderStyle.SINGLE,
            color: options.styles.table.borderColor,
            size: 4,
          },
        },
  });
}

function appendPageBreakAfterIfNeeded(
  blocks: Array<Paragraph | Table>,
  node: DomElement,
  classList: string[]
): void {
  if (hasPageBreakAfter(node, classList)) {
    blocks.push(createPageBreakParagraph());
  }
}

/** Whether an element has a list, which a single paragraph could not number. */
function hasList($: cheerio.CheerioAPI, node: DomElement): boolean {
  return $(node).find('ul,ol').length > 0;
}

/** The blocks of an element that has lists, with the style it gives to its text. */
async function containerToBlocks(
  $: cheerio.CheerioAPI,
  node: DomElement,
  options: HtmlToDocxConversionOptions,
  context: BlockContext,
  style: string
): Promise<Array<Paragraph | Table>> {
  const classList = getClassList(node);
  const body = resolveParagraphStyleId(classList, options, style);
  const blocks: Array<Paragraph | Table> = hasPageBreakBefore(node, classList)
    ? [createPageBreakParagraph()]
    : [];
  const inner = {
    ...options,
    styles: { ...options.styles, styleIds: { ...options.styles.styleIds, body } },
  };
  return blocks.concat(
    await nodesToBlocks($, $(node).contents().toArray(), inner, { ...context, groupInline: true })
  );
}

/** Whether inline nodes have a link, or the target of one. */
function hasLink(
  $: cheerio.CheerioAPI,
  nodes: AnyNode[],
  options: HtmlToDocxConversionOptions
): boolean {
  return nodes.some(
    node =>
      isElement(node) &&
      [node, ...$(node).find('*').toArray()].some(
        inner =>
          (inner.name === 'a' && inner.attribs.href !== undefined) ||
          options.anchors?.markers.has(inner)
      )
  );
}

function withoutEdgeSpaces(nodes: AnyNode[]): AnyNode[] {
  const edges: Array<[AnyNode | undefined, RegExp]> = [
    [nodes[0], /^\s+/],
    [nodes.at(-1), /\s+$/],
  ];
  for (const [node, spaces] of edges) {
    if (node?.type === 'text') node.data = node.data.replace(spaces, '');
  }
  return nodes;
}

export async function nodesToBlocks(
  $: cheerio.CheerioAPI,
  nodes: AnyNode[],
  options: HtmlToDocxConversionOptions,
  context: BlockContext = { inTableOfContents: false }
): Promise<Array<Paragraph | Table>> {
  const blocks: Array<Paragraph | Table> = [];
  // In a quote, the style of the body is that of the quote
  const { body: bodyStyle, blockQuote: quoteStyle } = options.styles.styleIds;
  const quoteIndent = bodyStyle === quoteStyle ? QUOTE_INDENT : 0;

  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (options.holder && flowsInline($, node)) {
      const group: AnyNode[] = [];
      while (index < nodes.length && flowsInline($, nodes[index])) group.push(nodes[index++]);
      index -= 1;
      collapseSpaces($, group);
      const runs = await nodesToRuns($, group, options, options.holder.formatting);
      if (runs.length) {
        blocks.push(
          paragraph(options, { style: options.styles.styleIds.body, children: runs }, quoteIndent)
        );
      }
      continue;
    }

    if (isInline(node)) {
      let end = index + 1;
      while (end < nodes.length && isInline(nodes[end])) end += 1;
      const group = nodes.slice(index, end);
      if (context.groupInline || hasLink($, group, options)) {
        index = end - 1;
        const runs = await nodesToRuns($, withoutEdgeSpaces(group), options);
        if (runs.length) {
          blocks.push(new Paragraph({ style: options.styles.styleIds.body, children: runs }));
        }
        continue;
      }
    }

    const textData = getTextNodeData(node);
    if (textData !== null) {
      const text = normalizeText(textData).trim();
      if (!text) {
        continue;
      }

      blocks.push(
        new Paragraph({
          style: options.styles.styleIds.body,
          children: placeholderAwareRuns(text, options, {}),
        })
      );
      continue;
    }

    if (!isElement(node)) {
      continue;
    }

    const tagName = node.name.toLowerCase();
    const classList = getClassList(node);

    if (tagName === 'ul' || tagName === 'ol') {
      if (hasPageBreakBefore(node, classList)) {
        blocks.push(createPageBreakParagraph());
      }
      if (options.holder?.marker) blocks.push(emptyParagraph(options));
      blocks.push(...(await listToBlocks($, node, options, tagName === 'ol', context)));
      appendPageBreakAfterIfNeeded(blocks, node, classList);
      continue;
    }

    if (tagName === 'table') {
      if (hasPageBreakBefore(node, classList)) {
        blocks.push(createPageBreakParagraph());
      }
      if (options.holder?.marker) blocks.push(emptyParagraph(options));
      blocks.push(await tableFromElement($, node, options, context));
      appendPageBreakAfterIfNeeded(blocks, node, classList);
      continue;
    }

    if (tagName === 'hr') {
      blocks.push(
        paragraph(options, {
          style: resolveParagraphStyleId(classList, options, options.styles.styleIds.body),
          border: {
            top: {
              style: BorderStyle.SINGLE,
              color: options.styles.table.borderColor,
              size: 6,
            },
          },
          spacing: {
            before: 200,
            after: 200,
          },
          ...(hasPageBreakBefore(node, classList) ? { pageBreakBefore: true } : {}),
        })
      );
      appendPageBreakAfterIfNeeded(blocks, node, classList);
      continue;
    }

    if (tagName === 'pre') {
      // The line break that ends the last line of the code
      const last = $(node).find('code').contents().get(-1);
      if (last?.type === 'text') last.data = last.data.replace(/\n$/, '');
      const fallbackStyle = classList.includes('algorithm')
        ? options.styles.styleIds.algorithmBlock
        : options.styles.styleIds.codeBlock;
      blocks.push(
        await elementToParagraph($, node, options, fallbackStyle, {
          preserveWhitespace: true,
        })
      );
      appendPageBreakAfterIfNeeded(blocks, node, classList);
      continue;
    }

    if (tagName === 'blockquote') {
      const { blockQuote } = options.styles.styleIds;
      if (options.holder || hasList($, node)) {
        blocks.push(...(await containerToBlocks($, node, options, context, blockQuote)));
      } else {
        blocks.push(await elementToParagraph($, node, options, blockQuote));
      }
      appendPageBreakAfterIfNeeded(blocks, node, classList);
      continue;
    }

    if (tagName === 'div') {
      const nextContext: BlockContext = {
        ...context,
        groupInline: false,
        inTableOfContents: context.inTableOfContents || classList.includes('table-of-contents'),
      };
      const hasOwnStyle =
        classList.includes('confidential') ||
        classList.includes('separator') ||
        classList.includes('algorithm');
      const renderAsSingleParagraph = hasOwnStyle && !hasList($, node);

      if (!hasOwnStyle && hasPageBreakBefore(node, classList)) {
        blocks.push(createPageBreakParagraph());
      }

      if (renderAsSingleParagraph) {
        blocks.push(await elementToParagraph($, node, options, options.styles.styleIds.body));
      } else if (hasOwnStyle) {
        const { body } = options.styles.styleIds;
        blocks.push(...(await containerToBlocks($, node, options, nextContext, body)));
      } else {
        const nested = await nodesToBlocks($, $(node).contents().toArray(), options, nextContext);
        blocks.push(...nested);
      }

      appendPageBreakAfterIfNeeded(blocks, node, classList);
      continue;
    }

    if (tagName === 'img') {
      const image = await runFromImage(node, options);
      if (image) {
        blocks.push(
          new Paragraph({
            alignment: resolveParagraphAlignment(node, classList) ?? AlignmentType.CENTER,
            ...(hasPageBreakBefore(node, classList) ? { pageBreakBefore: true } : {}),
            children: [image],
          })
        );
      }
      appendPageBreakAfterIfNeeded(blocks, node, classList);
      continue;
    }

    const headingLevel = headingForTag(tagName);
    if (headingLevel) {
      const headingAlignment = resolveParagraphAlignment(node, classList);
      const contents = $(node).contents().toArray();
      if (options.holder) collapseSpaces($, contents);
      const headingChildren = await nodesToRuns(
        $,
        contents,
        options,
        resolveRunFormattingFromClasses(classList, options)
      );
      blocks.push(
        paragraph(options, {
          heading: headingLevel,
          ...(headingAlignment ? { alignment: headingAlignment } : {}),
          ...(hasPageBreakBefore(node, classList) ? { pageBreakBefore: true } : {}),
          children: headingChildren.length ? headingChildren : [new TextRun($(node).text())],
        })
      );
      appendPageBreakAfterIfNeeded(blocks, node, classList);
      continue;
    }

    if (tagName === 'p' || tagName === 'section' || tagName === 'article') {
      const { body } = options.styles.styleIds;
      if (hasList($, node) || (options.holder && tagName !== 'p')) {
        blocks.push(...(await containerToBlocks($, node, options, context, body)));
      } else {
        blocks.push(await elementToParagraph($, node, options, body));
      }
      appendPageBreakAfterIfNeeded(blocks, node, classList);
      continue;
    }

    if (hasPageBreakBefore(node, classList)) {
      blocks.push(createPageBreakParagraph());
    }

    const nextContext: BlockContext = {
      ...context,
      groupInline: false,
      inTableOfContents: context.inTableOfContents || classList.includes('table-of-contents'),
    };
    const fallbackBlocks = await nodesToBlocks(
      $,
      $(node).contents().toArray(),
      options,
      nextContext
    );
    blocks.push(...fallbackBlocks);
    appendPageBreakAfterIfNeeded(blocks, node, classList);
  }

  return blocks;
}

export async function convertHtmlToDocxBlocks(
  htmlContent: string,
  options: HtmlToDocxConversionOptions
): Promise<Array<Paragraph | Table>> {
  const $ = cheerio.load(htmlContent);
  const rootNodes =
    $('body').length > 0 ? $('body').contents().toArray() : $.root().contents().toArray();
  return nodesToBlocks($, rootNodes, { ...options, anchors: findAnchors($, options.numbering) });
}

function bulletSequence(style: BulletListStyle): string[] {
  switch (style) {
    case 'circle':
      return ['◦', '•', '▪'];
    case 'square':
      return ['▪', '•', '◦'];
    case 'dash':
      return ['-', '•', '◦'];
    case 'disc':
    default:
      return ['•', '◦', '▪'];
  }
}

export function createDefaultNumbering(
  styles?: DocxStylesPreset,
  numbering?: DocxNumbering
): INumberingOptions {
  const bulletStyles = Object.keys(BULLET_REFERENCES) as BulletListStyle[];

  if (styles?.lists.bullet) {
    bulletStyles.sort((left, right) => {
      if (left === styles.lists.bullet) return -1;
      if (right === styles.lists.bullet) return 1;
      return 0;
    });
  }

  const orderedConfigs = [...(numbering?.definitions ?? [])].map(([reference, run]) => {
    const own = Math.min(run.level, LAST_LEVEL);
    return {
      reference,
      levels: Array.from({ length: 9 }, (_entry, level) => ({
        level,
        format: ORDERED_FORMATS[run.style],
        text: `${level === own ? run.prefix : ''}%${level + 1}.`,
        alignment: AlignmentType.LEFT,
        ...(level === own ? { start: run.start } : {}),
      })),
    };
  });

  const bulletConfigs = bulletStyles.map(style => {
    const sequence = bulletSequence(style);
    return {
      reference: BULLET_REFERENCES[style],
      levels: Array.from({ length: 9 }, (_entry, level) => ({
        level,
        format: LevelFormat.BULLET,
        text: sequence[level % sequence.length],
        alignment: AlignmentType.LEFT,
      })),
    };
  });

  return {
    config: [...orderedConfigs, ...bulletConfigs],
  };
}
