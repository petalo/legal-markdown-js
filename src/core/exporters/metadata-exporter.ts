/**
 * Metadata Export System for Legal Markdown Documents
 *
 * This module provides functionality for exporting document metadata to external
 * files in various formats. It supports YAML and JSON export formats with
 * configurable output paths and metadata filtering.
 *
 * Features:
 * - Metadata export to YAML and JSON formats
 * - Configurable output paths and filenames
 * - Metadata filtering and processing
 * - Internal metadata key removal
 * - Directory creation for output files
 * - Error handling and logging
 * - Support for custom export configurations
 *
 * @example
 * ```typescript
 * import { exportMetadata } from './metadata-exporter.js';
 *
 * // Export metadata to YAML
 * const result = exportMetadata(metadata, 'yaml', './output');
 * console.log('Exported files:', result.exportedFiles);
 *
 * // Export with custom configuration
 * const metadata = {
 *   title: 'Legal Agreement',
 *   'meta-yaml-output': 'custom-metadata.yaml',
 *   'meta-json-output': 'custom-metadata.json'
 * };
 * const result = exportMetadata(metadata);
 * ```
 *
 * @module
 */

import * as fs from 'fs';
import { logger } from '../../utils/logger.js';
import { MetadataExportError } from '../../errors/index.js';
import * as path from 'path';
import * as yaml from 'js-yaml';
import type { ExportFormat, YamlValue } from '../../types.js';
import { MetadataExportResult } from '../../types.js';
import { exportFile, exportFormats } from './export-target.js';
import { assertOutputsAreNotInput } from '../../utils/output-guard.js';
import { hasFileSystem } from '../../utils/runtime-environment.js';
import {
  canonicalPath,
  locateInSource,
  outsideRootsMessage,
  resolveWithinRoots,
  type DocumentScope,
} from '../../utils/path-confinement.js';

/**
 * Exports document metadata to external files
 *
 * Processes document metadata and exports it to specified formats (YAML/JSON)
 * with support for custom output paths and metadata filtering. Handles directory
 * creation and provides comprehensive error handling.
 *
 * @function exportMetadata
 * @param {Record<string, any>} metadata - Document metadata to export
 * @param {ExportFormat | ExportFormat[]} [format] - What to export: yaml, json or both, and nothing
 *   else. Without it, the formats the document names with `meta-yaml-output` and `meta-json-output`
 * @param {string} [outputPath] - A directory, or the file of the one format asked for
 * @param {DocumentScope} [scope] - What the document may reach; its directory defaults to the cwd.
 *   `outputPath` comes from the caller and is used as given; a file wins over the `meta-*` name
 *   of its format. The `meta-*` paths come from the document: they must resolve inside the scope,
 *   or inside the directory of `outputPath`.
 * @returns {MetadataExportResult} Result object with list of exported files
 * @throws {MetadataExportError} When a `meta-*` path is outside the scope, or the two formats go to
 *   one file, before writing anything
 * @throws {OutputCollisionError} When a `meta-*` path is the document itself
 * @example
 * ```typescript
 * import { exportMetadata } from './metadata-exporter.js';
 *
 * // Basic metadata export
 * const metadata = {
 *   title: 'Service Agreement',
 *   author: 'Legal Team',
 *   version: '1.0',
 *   date: '2023-01-01'
 * };
 *
 * const result = exportMetadata(metadata, 'yaml', './output');
 * console.log('Exported to:', result.exportedFiles);
 *
 * // Export with custom filenames
 * const customMetadata = {
 *   title: 'Contract',
 *   'meta-yaml-output': 'contract-metadata.yaml',
 *   'meta-json-output': 'contract-metadata.json',
 *   'meta-output-path': './custom-output'
 * };
 *
 * const customResult = exportMetadata(customMetadata);
 * ```
 */
export function exportMetadata(
  metadata: Record<string, YamlValue>,
  format?: ExportFormat | readonly ExportFormat[],
  outputPath?: string,
  scope: DocumentScope = { dir: '.' }
): MetadataExportResult {
  if (!hasFileSystem()) {
    throw new MetadataExportError(
      'The metadata cannot be written to a file in the browser: it is in the result',
      outputPath ?? ''
    );
  }
  const exportedFiles: string[] = [];
  const formats = exportFormats(format);
  const requestedFile = exportFile(outputPath);
  if (requestedFile && formats.length > 1) {
    throw new MetadataExportError(
      `Cannot write metadata export "${requestedFile}": one file cannot hold YAML and JSON. Give a directory`,
      requestedFile
    );
  }

  // Extract export configuration from metadata
  const yamlOutput = metadata['meta-yaml-output'] as string;
  const jsonOutput = metadata['meta-json-output'] as string;
  const customOutputPath = metadata['meta-output-path'] as string;

  // The directory the caller asked for, if any - of a file path, its directory
  const requestedDir = requestedFile ? path.dirname(requestedFile) : outputPath;

  // Where the document's own names are resolved from
  const documentDir = path.resolve(
    customOutputPath ? scope.dir : requestedDir || scope.dir,
    customOutputPath || '.'
  );
  const confine = (name: string, key: string): string => {
    const target = path.resolve(documentDir, name);
    const allowed = resolveWithinRoots(target, [
      scope.dir,
      ...(scope.roots ?? []),
      ...(requestedDir ? [requestedDir] : []),
    ]);
    if (allowed === null) {
      const needle = customOutputPath ? 'meta-output-path' : key;
      throw new MetadataExportError(
        `Cannot write metadata export "${target}": ` +
          outsideRootsMessage(locateInSource(scope.source, needle), needle, canonicalPath(target)),
        target
      );
    }
    if (scope.source?.path) assertOutputsAreNotInput(scope.source.path, [allowed]);
    return target;
  };
  const defaultPath = (name: string): string =>
    customOutputPath
      ? confine(name, 'meta-output-path')
      : path.resolve(requestedDir || process.cwd(), name);

  // The document gives a name to what the caller asks for: it does not ask for more.
  // With no format asked for, the names say what there is to write
  const pathOf = (name: ExportFormat, documentName: string): string | undefined => {
    const named = documentName && (formats.length === 0 || formats.includes(name));
    if (requestedFile && formats.includes(name)) return requestedFile;
    if (named) return confine(documentName, `meta-${name}-output`);
    return formats.includes(name) ? defaultPath(`metadata.${name}`) : undefined;
  };

  // Every path is checked before any file is written
  const yamlPath = pathOf('yaml', yamlOutput);
  const jsonPath = pathOf('json', jsonOutput);
  if (yamlPath && jsonPath && canonicalPath(yamlPath) === canonicalPath(jsonPath)) {
    throw new MetadataExportError(
      `Cannot write metadata export "${jsonPath}": it is the file of both the YAML and the JSON`,
      jsonPath
    );
  }

  // Process metadata for export (remove internal keys)
  const exportedMetadata = filterMetadataForExport(metadata);

  if (yamlPath) {
    writeExport(yamlPath, yaml.dump(exportedMetadata));
    exportedFiles.push(yamlPath);
    logger.debug(`Exported YAML metadata to: ${yamlPath}`);
  }

  if (jsonPath) {
    writeExport(jsonPath, JSON.stringify(exportedMetadata, null, 2));
    exportedFiles.push(jsonPath);
    logger.debug(`Exported JSON metadata to: ${jsonPath}`);
  }

  return { exportedFiles };
}

/**
 * Writes one export file, creating its directory.
 *
 * @throws {MetadataExportError} naming the path when it cannot be written
 */
function writeExport(filePath: string, content: string): void {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, 'utf8');
  } catch (error) {
    throw new MetadataExportError(
      `Cannot write metadata export "${filePath}": ${error instanceof Error ? error.message : String(error)}`,
      filePath,
      undefined,
      { cause: error }
    );
  }
}

/** Drops, at any depth, the keys that start with `_`: they are internal to the processor. */
function withoutInternalKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutInternalKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !key.startsWith('_'))
      .map(([key, child]) => [key, withoutInternalKeys(child)])
  );
}

/**
 * Filters metadata based on export configuration
 *
 * Processes metadata to remove internal configuration keys and applies filtering
 * rules based on export settings. This ensures that only relevant metadata is
 * included in the exported files.
 *
 * @function filterMetadataForExport
 * @param {Record<string, any>} metadata - Complete metadata object to filter
 * @returns {Record<string, any>} Filtered metadata object suitable for export
 * @example
 * ```typescript
 * import { filterMetadataForExport } from './metadata-exporter.js';
 *
 * const metadata = {
 *   title: 'Legal Agreement',
 *   author: 'Legal Team',
 *   'meta-yaml-output': 'output.yaml',
 *   'meta-json-output': 'output.json',
 *   'meta-output-path': './exports',
 *   'meta-include-original': false
 * };
 *
 * const filtered = filterMetadataForExport(metadata);
 * // Result: { title: 'Legal Agreement', author: 'Legal Team' }
 * // Internal meta-* keys are removed
 * ```
 */
export function filterMetadataForExport(
  metadata: Record<string, YamlValue>
): Record<string, YamlValue> {
  // Deep clone the metadata to avoid modifying original
  const result = withoutInternalKeys(JSON.parse(JSON.stringify(metadata))) as Record<
    string,
    YamlValue
  >;

  // Remove internal export configuration keys
  delete result['meta-yaml-output'];
  delete result['meta-json-output'];
  delete result['meta-output-path'];
  delete result['meta-include-original'];

  // Check if we should include only keys under 'meta'
  if (metadata['meta-include-original'] === false && metadata['meta']) {
    return { meta: result.meta };
  }

  return result;
}
