/**
 * The logo a stylesheet names with `--logo-filename`, for PDF and DOCX.
 *
 * Nothing is read or requested when the stylesheet names none.
 *
 * @module
 */

import * as fs from 'fs/promises';
import { PDF_TEMPLATE_CONSTANTS, RESOLVED_PATHS } from '../../constants/index.js';
import { InputReadError } from '../../errors/index.js';
import { logger } from '../../utils/logger.js';
import { resolveDocumentInput, rootsOf, type DocumentScope } from '../../utils/path-confinement.js';
import { fetchRemoteAsset, isRemoteAsset } from './docx/remote-assets.js';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

/** The outcome of looking for a logo: its bytes, or why it cannot be used. */
export interface LogoResult {
  /** The PNG */
  data: Buffer | null;
  /** Why a logo that the stylesheet names is left out, when nobody has said it yet */
  problem?: string;
}

/**
 * The value of `--logo-filename` in a stylesheet, or `null`.
 *
 * Comments do not count: a logo that is commented out is not a logo.
 */
export function findLogo(css: string): string | null {
  const declared = /--logo-filename\s*:([^;}]*)/i.exec(css.replace(/\/\*[^]*?\*\//g, ''));
  const value = declared?.[1].trim().replace(/['"]/g, '') ?? '';
  return value === '' || value.toLowerCase() === 'none' ? null : value;
}

/**
 * Loads the logo a stylesheet names: a PNG of at most 500 KB, from `paths.images`
 * or a URL. A stylesheet can come from the document, so the logo is confined as
 * any other image: to `paths.images` and what the document may reach.
 *
 * @param css - The stylesheet
 * @param scope - What the document may reach, and the stylesheet as `source`
 * @throws {InputReadError} When a local logo is outside the allowed directories
 */
export async function loadLogo(css: string, scope: DocumentScope): Promise<LogoResult> {
  const name = findLogo(css);
  if (!name) return { data: null };

  let data: Buffer | undefined;
  if (isRemoteAsset(name)) {
    data = await fetchRemoteAsset(name);
    // It has already been logged
    if (!data) return { data: null };
  } else {
    const file = resolveDocumentInput(name, 'logo', {
      dir: RESOLVED_PATHS.IMAGES_DIR,
      roots: rootsOf(scope),
      source: scope.source,
    });
    try {
      data = await fs.readFile(file);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return { data: null, problem: `Logo "${name}" left out: ${reason}` };
    }
  }

  if (data.length < 24 || !data.subarray(0, 4).equals(PNG_SIGNATURE)) {
    return { data: null, problem: `Logo "${name}" left out: it is not a PNG` };
  }
  const max = PDF_TEMPLATE_CONSTANTS.MAX_LOGO_SIZE;
  if (data.length > max) {
    return { data: null, problem: `Logo "${name}" left out: it is larger than ${max} bytes` };
  }
  return { data };
}

/**
 * The logo of the stylesheet of a PDF. One that cannot be used is left out with a
 * warning.
 *
 * @param cssPath - The stylesheet, if the document has one of its own
 * @param scope - What the document may reach
 * @throws {InputReadError} When the stylesheet cannot be read, or its logo is outside
 *   the allowed directories
 */
export async function loadPdfLogo(
  cssPath: string | undefined,
  scope: DocumentScope
): Promise<Buffer | null> {
  if (!cssPath) return null;
  let css: string;
  try {
    css = await fs.readFile(cssPath, 'utf8');
  } catch (error) {
    throw new InputReadError(cssPath, error, 'stylesheet');
  }
  const { data, problem } = await loadLogo(css, { ...scope, source: { name: cssPath, text: css } });
  if (problem) logger.warn(problem);
  return data;
}

/** Width and height of a PNG, in pixels. */
export function pngSize(png: Buffer): { width: number; height: number } {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}
