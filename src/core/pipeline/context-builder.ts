/**
 * Phase 1: Processing Context Builder
 *
 * This module implements Phase 1 of the 3-phase pipeline architecture.
 * It handles document parsing, force-commands resolution, and creates
 * a unified processing context for subsequent phases.
 *
 * Key responsibilities:
 * - Parse YAML frontmatter
 * - Resolve the options, with the document's force-commands when honoured
 * - Create ProcessingContext for Phase 2
 *
 * @module core/pipeline/context-builder
 */

import { CalendarDate } from '../dates/calendar-date.js';
import { parseYamlFrontMatter } from '../parsers/yaml-parser.js';
import { describeIgnoredCommands, readForceCommands } from '../parsers/force-commands-parser.js';
import { resolveOptions } from '../options/resolve-options.js';
import type { ProcessingContext, ProcessingOptions } from '../../types/pipeline.js';
import type { YamlValue } from '../../types.js';
import { ValidationError } from '../../errors/index.js';
import { logger } from '../../utils/logger.js';

/**
 * Build a processing context from raw content and options
 *
 * This is the entry point for Phase 1. It:
 * 1. Parses YAML frontmatter to extract metadata
 * 2. Resolves the options; `force_commands` count only with `honorForceCommands`
 * 3. Merges the additional metadata
 * 4. Creates a unified ProcessingContext for Phase 2
 *
 * @param rawContent - Raw markdown content with optional YAML frontmatter
 * @param cliOptions - Options from CLI or API call
 * @param basePath - Base path for file resolution
 * @returns ProcessingContext ready for Phase 2 processing
 *
 * @example
 * ```typescript
 * const context = await buildProcessingContext(
 *   fileContent,
 *   { pdf: true, highlight: true },
 *   '/path/to/input/dir'
 * );
 * // context.options contains the resolved options
 * // context.metadata contains parsed YAML + additional metadata
 * ```
 */
export async function buildProcessingContext(
  rawContent: string,
  cliOptions: Partial<ProcessingOptions> = {},
  basePath: string = '.'
): Promise<ProcessingContext> {
  const startTime = Date.now();

  if (cliOptions.debug) {
    logger.debug('Phase 1: Building processing context', {
      basePath,
      cliOptions: Object.keys(cliOptions),
    });
  }

  // Step 1: Parse YAML frontmatter
  const { content, metadata } = parseYamlFrontMatter(rawContent, cliOptions.source?.name);

  if (cliOptions.debug) {
    logger.debug('Parsed YAML frontmatter', {
      metadataKeys: Object.keys(metadata || {}),
      hasMetadata: !!metadata,
    });
  }

  // Step 2: Resolve the options, with the document's own when the caller honours them
  const forceCommands = cliOptions.honorForceCommands ? readForceCommands(metadata) : null;
  const {
    options: effectiveOptions,
    applied,
    unused,
    overridden,
  } = resolveOptions({
    given: { ...cliOptions, basePath },
    commands: forceCommands?.commands,
  });
  if (forceCommands) {
    const ignored = describeIgnoredCommands([...forceCommands.ignored, ...unused]);
    if (ignored) logger.warn(ignored);
    for (const message of overridden) logger.warn(message);
    if (cliOptions.debug) logger.debug('Applied force commands', { commands: applied });
  }

  // Step 3: Merge additional metadata if provided
  const finalMetadata = {
    ...(metadata || {}),
    ...(cliOptions.additionalMetadata || {}),
  };

  const processingTime = Date.now() - startTime;

  if (cliOptions.debug) {
    logger.debug('Phase 1 complete', {
      processingTime: `${processingTime}ms`,
      finalOptions: Object.keys(effectiveOptions),
      metadataKeys: Object.keys(finalMetadata),
    });
  }

  return {
    content,
    rawContent,
    metadata: finalMetadata,
    // Already applied: Phase 2 must not apply them again
    options: { ...effectiveOptions, honorForceCommands: false },
    basePath,
  };
}

/**
 * Merge multiple metadata objects with proper handling of nested objects
 *
 * This function is used when combining metadata from multiple sources:
 * - Document YAML frontmatter
 * - Imported file metadata
 * - Additional metadata from API/CLI
 *
 * @param target - Target metadata object to merge into
 * @param source - Source metadata to merge from
 * @returns Merged metadata object
 * @internal
 */
export function mergeMetadata(
  target: Record<string, YamlValue>,
  source: Record<string, YamlValue>
): Record<string, YamlValue> {
  const result = { ...target };

  for (const [key, value] of Object.entries(source)) {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      !(value instanceof CalendarDate)
    ) {
      // Recursively merge nested objects
      result[key] = mergeMetadata(
        (result[key] || {}) as Record<string, YamlValue>,
        value as Record<string, YamlValue>
      );
    } else {
      // Direct assignment for primitives and arrays
      result[key] = value;
    }
  }

  return result;
}

/**
 * Validate processing context for Phase 2
 *
 * Ensures that the context has all required fields and valid values.
 * This helps catch configuration errors early in the pipeline.
 *
 * @param context - Processing context to validate
 * @throws Error if context is invalid
 * @internal
 */
export function validateProcessingContext(context: ProcessingContext): void {
  if (!context) {
    throw new ValidationError('Processing context is null or undefined', 'context');
  }

  if (typeof context.content !== 'string') {
    throw new ValidationError('Processing context content must be a string', 'content');
  }

  if (!context.metadata || typeof context.metadata !== 'object') {
    throw new ValidationError('Processing context metadata must be an object', 'metadata');
  }

  if (!context.options || typeof context.options !== 'object') {
    throw new ValidationError('Processing context options must be an object', 'options');
  }

  if (typeof context.basePath !== 'string') {
    throw new ValidationError('Processing context basePath must be a string', 'basePath');
  }
}
