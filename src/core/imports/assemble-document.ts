/**
 * @fileoverview Assembly of a document: the first step of the pipeline.
 *
 * Before any template runs, a document and everything it imports become one
 * text. This module normalises line endings, parses the frontmatter, replaces
 * every `@import` with the text of the file (recursively and confined to the
 * roots of the document) and merges the frontmatter of the imports.
 *
 * ## The directive
 *
 * `@import` is a directive only on a line that holds nothing else:
 *
 * ```text
 * @import clauses/payment.md
 * @import "legal docs/standard terms.md"
 * @import clauses/payment.md#Fees
 * ```
 *
 * A line that starts like one but carries more text is an error. Inside a
 * sentence, a list item or a quote, and in code or comments, `@import` is plain
 * text. The imported text is always a block of its own.
 *
 * ## The source map
 *
 * {@link SourceMap} says where each line of the assembled text comes from.
 * `lines[n]` is the origin of line `n + 1`: an index into `files` and a 1-based
 * line of that file as it is on disk, frontmatter included. `files[0]` is the
 * main document; the rest are the imported files, once each, in order of
 * appearance. The blank lines that separate an imported block, and the comments
 * of `importTracing`, point to their directive. The map describes the assembled
 * text: steps that add or remove lines (clauses, templates) must look a line up
 * before they do. {@link locateLine} turns an entry into `contract.md:12`.
 *
 * @module core/imports/assemble-document
 */

import * as fs from 'fs';
import * as path from 'path';
import { visit } from 'unist-util-visit';
import { ImportProcessingError, TemplateError } from '../../errors/index.js';
import type { YamlValue } from '../../types.js';
import {
  canonicalPath,
  outsideRootsMessage,
  resolveWithinRoots,
  type DocumentSource,
} from '../../utils/path-confinement.js';
import { parseYamlFrontMatter } from '../parsers/yaml-parser.js';
import { hasFileSystem } from '../../utils/runtime-environment.js';
import { scanMarkdown } from '../utils/markdown-scan.js';

/** Longest chain of nested imports; the main document is not counted. */
export const MAX_IMPORT_DEPTH = 10;

/** Origin of a line of the assembled text. */
export interface LineOrigin {
  /** Index into {@link SourceMap.files} */
  file: number;
  /** 1-based line of that file, frontmatter included */
  line: number;
}

/** Where each line of an assembled document comes from. See the module comment. */
export interface SourceMap {
  /** The main document, then the imported files in order of appearance */
  files: DocumentSource[];
  /** Origin of each line of the assembled text, in order */
  lines: LineOrigin[];
}

/** A document with its imports resolved. */
export interface AssembledDocument {
  /** The text, without frontmatter and with `\n` line endings */
  content: string;
  /** Frontmatter of the main document */
  metadata: Record<string, YamlValue>;
  /** Frontmatter of the imported files that have one, in order of appearance */
  importedMetadata: Record<string, YamlValue>[];
  sourceMap: SourceMap;
  /** Each `@import` that is text because it is not alone on its line, with its place */
  warnings: string[];
}

/** How a document is assembled. */
export interface AssembleOptions {
  /** Directory of the document. Default: the current one */
  basePath?: string;
  /** Directories outside `basePath` that may also be imported from */
  importRoots?: readonly string[];
  /** The document, named in the errors. Default: the content, as `document` */
  source?: DocumentSource;
  /** Leave the `@import` lines as they are */
  noImports?: boolean;
  /** Surround each imported block with HTML comments */
  importTracing?: boolean;
}

/** `contract.md:12`, for a 1-based line of the assembled text. */
export function locateLine(map: SourceMap, line: number): string {
  const origin = map.lines[line - 1];
  return origin ? `${map.files[origin.file].name}:${origin.line}` : map.files[0].name;
}

/** Line endings of any platform become `\n`. */
export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

/**
 * Assembles a document.
 *
 * @param text - The document, frontmatter included
 * @param options - Where it may import from
 * @throws {YamlParsingError} When a frontmatter is invalid, also in an imported file
 * @throws {ImportProcessingError} When an import is missing, unreadable, outside
 * the roots, circular or too deep, or its section does not exist
 * @throws {TemplateError} When an `@import` line has more text
 */
export function assembleDocument(text: string, options: AssembleOptions = {}): AssembledDocument {
  const normalized = normalizeLineEndings(text);
  const { metadata, lines, firstLine } = readBody(normalized, options.source?.name);
  const source = options.source ?? { name: 'document', text };
  const dir = options.basePath || '.';

  if (options.noImports) {
    return {
      content: lines.join('\n'),
      metadata,
      importedMetadata: [],
      warnings: [],
      sourceMap: {
        files: [source],
        lines: lines.map((_line, index) => ({ file: 0, line: firstLine + index })),
      },
    };
  }

  const assembler = new Assembler([dir, ...(options.importRoots ?? [])], source, options);
  assembler.add(lines, {
    file: 0,
    firstLine,
    dir,
    stack: source.path ? [{ path: canonicalPath(source.path), name: source.name }] : [],
    depth: 0,
  });
  return {
    content: assembler.output.join('\n'),
    metadata,
    importedMetadata: assembler.importedMetadata,
    warnings: [...assembler.warnings.values()],
    // Whoever only has the document can still locate what its imports say
    sourceMap: {
      files: [{ ...source, imports: assembler.files.slice(1) }, ...assembler.files.slice(1)],
      lines: assembler.origins,
    },
  };
}

/** The file whose lines are being added. */
interface Frame {
  /** Index into the files of the source map */
  file: number;
  /** Line of the file where the added text starts */
  firstLine: number;
  /** Directory its imports are resolved from */
  dir: string;
  /** Files being imported, outermost first */
  stack: { path: string; name: string }[];
  /** Number of imports it is nested in */
  depth: number;
}

interface Directive {
  /** As written, without indentation */
  text: string;
  path: string;
  section?: string;
}

class Assembler {
  readonly output: string[] = [];
  readonly origins: LineOrigin[] = [];
  readonly importedMetadata: Record<string, YamlValue>[] = [];
  /** One per place: a file can be imported twice */
  readonly warnings = new Map<string, string>();
  readonly files: DocumentSource[];
  /** Index into `files` of the files read so far, by canonical path */
  private readonly fileIndex = new Map<string, number>();

  constructor(
    private readonly roots: readonly string[],
    source: DocumentSource,
    private readonly options: AssembleOptions
  ) {
    this.files = [source];
  }

  /** Adds lines of a file, with their imports resolved. */
  add(lines: string[], frame: Frame): void {
    const ranges = lines.some(line => line.includes('@import'))
      ? literalRanges(lines.join('\n'))
      : undefined;
    const literal = ranges && linesOf(lines, ranges);
    let afterImport = false;

    lines.forEach((line, index) => {
      const origin = { file: frame.file, line: frame.firstLine + index };
      const match = literal?.has(index) ? null : DIRECTIVE_LINE.exec(line);
      if (!match) {
        if (ranges && line.includes('@import')) this.warnOfText(lines, index, ranges, origin);
        if (afterImport) this.separate(origin, line);
        afterImport = false;
        this.push(line, origin);
        return;
      }

      const where = `${this.files[origin.file].name}:${origin.line}`;
      const directive = parseDirective(match[1], where);
      this.separate(origin);
      this.import(directive, frame, origin, where);
      afterImport = true;
    });
  }

  /** Warns of what looks like a directive in a line that has something else. */
  private warnOfText(
    lines: string[],
    index: number,
    literal: readonly Range[],
    origin: LineOrigin
  ): void {
    const offset = lines.slice(0, index).reduce((sum, line) => sum + line.length + 1, 0);
    for (const match of lines[index].matchAll(INLINE_DIRECTIVE)) {
      const at = offset + match.index;
      if (literal.some(([start, end]) => at >= start && at < end)) continue;
      this.warnings.set(
        `${origin.file}:${origin.line}:${match.index}`,
        `${this.files[origin.file].name}:${origin.line}: "${match[0]}" is not alone on its line: ` +
          'it is text, and nothing is imported'
      );
    }
  }

  private push(line: string, origin: LineOrigin): void {
    this.output.push(line);
    this.origins.push(origin);
  }

  /** Makes what follows a block of its own. */
  private separate(origin: LineOrigin, next?: string): void {
    const previous = this.output.at(-1) ?? '';
    if (previous.trim() !== '' && next?.trim() !== '') this.push('', origin);
  }

  private import(directive: Directive, frame: Frame, origin: LineOrigin, where: string): void {
    if (!hasFileSystem()) {
      throw new ImportProcessingError(
        `${where}: ${directive.text}: files cannot be imported in the browser. ` +
          'Paste the text of the file in its place, or use the legal-md command',
        directive.path
      );
    }
    const importPath = this.resolve(directive, frame, where);
    const { index, isNew, metadata, lines, firstLine } = this.read(
      importPath,
      directive,
      origin,
      where
    );
    if (isNew && Object.keys(metadata).length > 0) this.importedMetadata.push(metadata);

    const section = directive.section
      ? sectionRange(lines, directive.section)
      : { start: 0, end: lines.length };
    if (!section) {
      throw new ImportProcessingError(
        `${where}: ${directive.text}: there is no section "${directive.section}" in ${this.files[index].name}`,
        directive.path
      );
    }
    const { start, end } = trimBlankLines(lines, section.start, section.end);

    const traced = this.options.importTracing
      ? path.relative(canonicalPath(frame.dir), importPath)
      : undefined;
    if (traced !== undefined) {
      this.push(`<!-- start import: ${traced} -->`, origin);
      if (start < end) this.push('', origin);
    }
    this.add(lines.slice(start, end), {
      file: index,
      firstLine: firstLine + start,
      dir: path.dirname(importPath),
      stack: [...frame.stack, { path: importPath, name: this.files[index].name }],
      depth: frame.depth + 1,
    });
    if (traced !== undefined) {
      this.separate(origin);
      this.push(`<!-- end import: ${traced} -->`, origin);
    }
  }

  /** Canonical path of the file to import. */
  private resolve(directive: Directive, frame: Frame, where: string): string {
    const target = path.resolve(frame.dir, directive.path);
    const importPath = resolveWithinRoots(target, this.roots);
    if (importPath === null) {
      throw new ImportProcessingError(
        outsideRootsMessage(where, directive.text, canonicalPath(target)),
        directive.path
      );
    }

    const first = frame.stack.findIndex(file => file.path === importPath);
    if (first >= 0) {
      const chain = [...frame.stack.slice(first), frame.stack[first]].map(file => file.name);
      throw new ImportProcessingError(
        `${where}: ${directive.text}: circular import (${chain.join(' -> ')})`,
        directive.path,
        { importChain: chain }
      );
    }
    if (frame.depth >= MAX_IMPORT_DEPTH) {
      throw new ImportProcessingError(
        `${where}: ${directive.text}: imports are nested more than ${MAX_IMPORT_DEPTH} levels deep`,
        directive.path,
        { importChain: frame.stack.map(file => file.name) }
      );
    }
    return importPath;
  }

  private read(importPath: string, directive: Directive, origin: LineOrigin, where: string) {
    const known = this.fileIndex.get(importPath);
    if (known !== undefined) {
      const { text, name } = this.files[known];
      return { index: known, isNew: false, ...readBody(normalizeLineEndings(text), name) };
    }

    let text: string;
    try {
      text = fs.readFileSync(importPath, 'utf-8');
    } catch (error) {
      const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
      const reason = error instanceof Error ? error.message : String(error);
      throw new ImportProcessingError(
        `${where}: ${directive.text}: ${missing ? 'file not found' : `cannot read the file: ${reason}`}`,
        directive.path
      );
    }

    const importer = this.files[origin.file].name;
    const name = path.isAbsolute(directive.path)
      ? directive.path
      : path.join(path.dirname(importer), directive.path);
    const index = this.files.push({ name, text, path: importPath }) - 1;
    this.fileIndex.set(importPath, index);
    return { index, isNew: true, ...readBody(normalizeLineEndings(text), name) };
  }
}

/** A line that starts as a directive. Four spaces or a tab would make it code. */
const DIRECTIVE_LINE = /^ {0,3}(@import[ \t]+\S.*)$/;

/**
 * A directive that is not alone on its line. Its path has to be quoted or look like one
 * of a file: `@import` followed by any other word is prose.
 */
const INLINE_DIRECTIVE =
  /(?<![\p{L}\p{N}_.\\@/-])@import[ \t]+(?:"[^"]+"|[^\s#"|[\]{}()<>*,;]*\.[\p{L}\p{N}]+(?![\p{L}\p{N}])|[^\s#"|[\]{}()<>*,;.]+\/[^\s#"|[\]{}()<>*,;.]+)(?:#[^\s|[\]{}()<>*,;.]+)?/gu;

/** A path, quoted or without spaces, and an optional section. */
const DIRECTIVE = /^@import[ \t]+(?:"([^"]+)"|([^\s#"]+))(?:#(\S+))?$/;

function parseDirective(line: string, where: string): Directive {
  const text = line.trimEnd();
  const match = DIRECTIVE.exec(text);
  if (!match) {
    throw new TemplateError(
      `${where}: "${text}" has text besides the path. "@import path" must be alone on its line; ` +
        'use double quotes for a path with spaces'
    );
  }
  return { text, path: (match[1] ?? match[2]).trim(), section: match[3] };
}

/** Frontmatter of a file, and the lines of its body with where they start. */
function readBody(text: string, name?: string) {
  const { content, metadata } = parseYamlFrontMatter(text, name);
  // The body ends the file, but the parser may trim the white space around it
  const start = text.trimEnd().length - content.trimEnd().length;
  return {
    metadata,
    lines: content.split('\n'),
    firstLine: text.slice(0, start).split('\n').length,
  };
}

/** Parts of a raw HTML node whose content is not Markdown. */
const LITERAL_HTML =
  /<!--[^]*?(?:-->|$)|<(pre|script|style|textarea)(?=[\s>])[^]*?(?:<\/\1\s*>|$)/gi;

const TEMPLATE_COMMENT = /\{\{~?!--[^]*?--~?\}\}|\{\{~?!(?!--)[^}]*\}\}/g;

/** A stretch of a text: where it starts and where it ends. */
type Range = [number, number];

/** Indexes of the lines that some stretches of them touch. */
function linesOf(lines: string[], ranges: readonly Range[]): Set<number> {
  const text = lines.join('\n');
  const touched = new Set<number>();
  for (const [start, end] of ranges) {
    const first = text.slice(0, start).split('\n').length - 1;
    const last = first + text.slice(start, end).split('\n').length - 1;
    for (let line = first; line <= last; line++) touched.add(line);
  }
  return touched;
}

/** The code and the comments of a text, where nothing is a directive. */
function literalRanges(text: string): Range[] {
  const ranges: Range[] = [];
  const addRange = (offset: number, length: number): void => {
    ranges.push([offset, offset + length]);
  };

  visit(scanMarkdown(text).tree, node => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    if (node.type === 'code' || node.type === 'inlineCode') {
      addRange(start, end - start);
    } else if (node.type === 'html') {
      for (const match of text.slice(start, end).matchAll(LITERAL_HTML)) {
        addRange(start + match.index, match[0].length);
      }
    }
  });
  for (const match of text.matchAll(TEMPLATE_COMMENT)) addRange(match.index, match[0].length);
  return ranges;
}

const HEADING = /^(#{1,6})\s+(.+)$/;

/** Lines under a heading, up to the next one of the same or a higher level. */
function sectionRange(lines: string[], title: string): { start: number; end: number } | undefined {
  const literal = linesOf(lines, literalRanges(lines.join('\n')));
  const headings = lines.flatMap((line, index) => {
    const match = literal.has(index) ? null : HEADING.exec(line.trim());
    return match ? [{ index, level: match[1].length, title: match[2].toLowerCase() }] : [];
  });

  const found = headings.findIndex(heading => heading.title === title.toLowerCase());
  if (found < 0) return undefined;
  const next = headings.slice(found + 1).find(heading => heading.level <= headings[found].level);
  return { start: headings[found].index + 1, end: next?.index ?? lines.length };
}

function trimBlankLines(lines: string[], start: number, end: number) {
  while (start < end && lines[start].trim() === '') start++;
  while (end > start && lines[end - 1].trim() === '') end--;
  return { start, end };
}
