/**
 * Where the name of a document ends and its extension begins.
 *
 * @module
 */

import * as path from 'path';

/** The extensions of a document, read or written. Anything else with a dot is part of the name. */
export const DOCUMENT_EXTENSION = /\.(?:md|markdown|txt|html?|pdf|docx)$/i;

/**
 * Splits the last name of a path: `contract v1.2` has no extension and
 * `contract v1.2.PDF` has `.PDF`.
 */
export function splitDocumentExtension(filePath: string): { name: string; ext: string } {
  const base = path.basename(filePath);
  const name = base.replace(DOCUMENT_EXTENSION, '') || base;
  return { name, ext: base.slice(name.length) };
}
