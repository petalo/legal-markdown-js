/**
 * Diagnostics that the remark plugins attach to the file being processed.
 *
 * They live on the VFile, so each call has its own list: concurrent documents
 * never see each other's warnings or unresolved fields.
 *
 * @module
 */

import type { Transformer } from 'unified';
import { logger } from '../../utils/logger.js';

/** The file a remark plugin receives, undefined when a test calls the transformer directly. */
export type PluginFile = Parameters<Transformer>[1] | undefined;

/** Logs a non-fatal problem and records it for the caller of the library. */
export function reportWarning(
  file: PluginFile,
  message: string,
  data?: Record<string, unknown>
): void {
  logger.warn(message, data);
  file?.message(message);
}

/** Records a field or reference that stays literal in the output (once per name). */
export function reportUnresolved(file: PluginFile, name: string): void {
  if (!file) return;
  const unresolved = getUnresolved(file);
  if (!unresolved.includes(name)) unresolved.push(name);
  file.data.unresolvedFields = unresolved;
}

/** Fields and references left without a value, in order of appearance. */
export function getUnresolved(file: NonNullable<PluginFile>): string[] {
  return (file.data.unresolvedFields as string[] | undefined) ?? [];
}
