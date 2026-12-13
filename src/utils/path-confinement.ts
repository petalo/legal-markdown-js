/**
 * @fileoverview Confinement of the paths a document names.
 *
 * A document may only reach files under its own directory and under the roots
 * configured in `paths.imports` (or `--import-root`). Imports, the stylesheet of
 * `force_commands`, local DOCX images and `meta-*-output` files all go through
 * {@link resolveWithinRoots}. Paths given by the user on the command line, or by
 * the caller of the library, are not document paths and are not confined.
 *
 * Paths are compared by what they resolve to: symbolic links are followed, also
 * for a file that does not exist yet.
 *
 * @module utils/path-confinement
 */

import * as fs from 'fs';
import * as path from 'path';
import { InputReadError } from '../errors/index.js';

/** The text a confinement error points into. */
export interface DocumentSource {
  /** Name shown in messages, normally the path as the user typed it */
  name: string;
  /** Full text, frontmatter included, used to find the line */
  text: string;
  /** Path on disk, when the document has one: no document-named output may be this file */
  path?: string;
  /** The files it imports: what is not found in the document is looked up in them */
  imports?: readonly DocumentSource[];
}

/** What a document is allowed to reach. */
export interface DocumentScope {
  /** Directory of the document; relative paths in it are resolved from here */
  dir: string;
  /** Extra roots (`paths.imports`, `--import-root`) */
  roots?: readonly string[];
  /** The document, for error messages */
  source?: DocumentSource;
}

/** Longest chain of dangling symbolic links followed, as the kernel does. */
const MAX_LINKS = 40;

/**
 * Canonical form of a path that may not exist yet: the real path of its deepest
 * existing ancestor with the remaining names appended. A dangling symbolic link
 * counts as the file it points to, which is where a write would end up.
 */
export function canonicalPath(target: string): string {
  return canonicalize(path.resolve(target), 0);
}

function canonicalize(resolved: string, links: number): string {
  const pending: string[] = [];
  let current = resolved;
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(current), ...pending.reverse());
    } catch {
      const link = links < MAX_LINKS ? readLink(current) : undefined;
      if (link !== undefined) {
        // The link's own directory may be reached through other links
        const linkDir = canonicalize(path.dirname(current), links + 1);
        return canonicalize(path.resolve(linkDir, link, ...pending.reverse()), links + 1);
      }
      const parent = path.dirname(current);
      if (parent === current) return resolved;
      pending.push(path.basename(current));
      current = parent;
    }
  }
}

function readLink(target: string): string | undefined {
  try {
    return fs.readlinkSync(target);
  } catch {
    return undefined;
  }
}

function isInside(target: string, root: string): boolean {
  const relative = path.relative(root, target);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/**
 * Resolves a path and checks that it is one of the roots or under one of them.
 *
 * @param target - The path; relative ones are resolved from the first root
 * @param roots - Allowed directories
 * @returns The canonical path, with every symbolic link resolved, or `null` when
 * it is outside every root. Use the returned path to read or write.
 */
export function resolveWithinRoots(target: string, roots: readonly string[]): string | null {
  const canonical = canonicalPath(path.resolve(roots[0] ?? '.', target));
  return roots.some(root => isInside(canonical, canonicalPath(root))) ? canonical : null;
}

/** The roots of a document, its own directory first. */
export function rootsOf(scope: DocumentScope): string[] {
  return [scope.dir, ...(scope.roots ?? [])];
}

/**
 * `contract.md:12`, in the document or in a file it imports, or just the name of
 * the document when the text is in none of them.
 */
export function locateInSource(source: DocumentSource | undefined, needle: string): string {
  if (!source) return 'document';
  for (const { name, text } of [source, ...(source.imports ?? [])]) {
    const line = text.split(/\r\n?|\n/).findIndex(content => content.includes(needle)) + 1;
    if (line > 0) return `${name}:${line}`;
  }
  return source.name;
}

/**
 * Message for a path outside the roots: where the document names it and the
 * configuration that would allow it.
 *
 * @param what - The directive as written, e.g. `@import ../x.md`
 * @param resolved - The directory or file it resolves to
 */
export function outsideRootsMessage(where: string, what: string, resolved: string): string {
  return (
    `${where}: ${what} is outside the directory of the document. ` +
    `To allow it, add "${path.dirname(resolved)}" to paths.imports in the configuration, or pass it with --import-root`
  );
}

/**
 * Resolves a file a document asks to read (stylesheet, image).
 *
 * @param target - Path as written in the document
 * @param kind - What it is, for the message
 * @param scope - What the document may reach
 * @param needle - Text that identifies the line in the document
 * @returns The canonical path
 * @throws {InputReadError} When it is outside the roots
 */
export function resolveDocumentInput(
  target: string,
  kind: string,
  scope: DocumentScope,
  needle: string = target
): string {
  const allowed = resolveWithinRoots(target, rootsOf(scope));
  if (allowed !== null) return allowed;
  throw new InputReadError(
    target,
    outsideRootsMessage(
      locateInSource(scope.source, needle),
      `"${target}"`,
      canonicalPath(path.resolve(scope.dir, target))
    ),
    kind
  );
}
