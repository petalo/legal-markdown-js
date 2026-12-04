/**
 * What the platform the code runs on can do.
 *
 * @module utils/runtime-environment
 */

/** Whether there are files to read and write. The browser bundle has none. */
export function hasFileSystem(): boolean {
  return typeof process !== 'undefined' && Boolean(process.versions?.node);
}
