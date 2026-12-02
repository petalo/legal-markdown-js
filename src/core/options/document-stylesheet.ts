/**
 * The stylesheet a document asks for with `force_commands: --css`.
 *
 * @module
 */

import * as path from 'path';
import { PATHS, RESOLVED_PATHS } from '../../constants/index.js';
import { DEFAULT_CONFIG } from '../../config/schema.js';
import { resolveDocumentInput, type DocumentScope } from '../../utils/path-confinement.js';

/**
 * Resolves the stylesheet named by a document. A configured `paths.styles` is
 * where stylesheets live and is allowed too; without one, the name is relative
 * to the document.
 *
 * @throws {InputReadError} When it is outside the roots of the document
 */
export function resolveDocumentStylesheet(css: string, scope: DocumentScope): string {
  if (PATHS.STYLES_DIR === DEFAULT_CONFIG.paths.styles) {
    return resolveDocumentInput(css, 'stylesheet', scope);
  }
  const stylesDir = RESOLVED_PATHS.STYLES_DIR;
  return resolveDocumentInput(
    path.resolve(stylesDir, css),
    'stylesheet',
    { ...scope, roots: [...(scope.roots ?? []), stylesDir] },
    css
  );
}
