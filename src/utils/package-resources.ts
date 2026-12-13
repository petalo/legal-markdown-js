/**
 * Resources that belong to the package itself: the default and highlight
 * stylesheets and the package version.
 *
 * They are embedded at build time (see scripts/generate-package-assets.cjs), so
 * the lookup is the same in the npm package, in sources and inside the compiled
 * binary, and never depends on the current working directory.
 */
import { DEFAULT_CSS, HIGHLIGHT_CSS, PACKAGE_VERSION } from '../generated/package-assets.js';

/** The default document stylesheet shipped with the package. */
export function getDefaultCss(): string {
  return DEFAULT_CSS;
}

/** The field-highlighting stylesheet shipped with the package. */
export function getHighlightCss(): string {
  return HIGHLIGHT_CSS;
}

/** The version of this package. */
export function getPackageVersion(): string {
  return PACKAGE_VERSION;
}
