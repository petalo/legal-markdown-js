/**
 * @fileoverview Merge of the frontmatter of imported files.
 *
 * What is already there wins: the main document over its imports, and an import
 * over the ones that appear after it. The merge is by leaf: two mappings are
 * merged key by key, anything else (scalars, lists, dates, null) is kept whole.
 *
 * @example
 * ```typescript
 * import { mergeByLeaf } from './frontmatter-merger.js';
 *
 * const current = { title: 'Main Document', config: { server: 'prod', port: 8080 } };
 * const imported = { config: { level: 'high', server: 'dev' }, client: 'Acme Corp' };
 *
 * mergeByLeaf(current, imported);
 * // {
 * //   title: 'Main Document',
 * //   config: { server: 'prod', port: 8080, level: 'high' },
 * //   client: 'Acme Corp'
 * // }
 * ```
 */

import { isAtomicValue, UNSAFE_KEY_SEGMENTS } from './object-flattener.js';
import { logger } from '../../utils/logger.js';
import { filterReservedFields } from './reserved-fields-filter.js';
import type { YamlValue } from '../../types.js';

/**
 * Options for frontmatter merging
 */
export interface MergeOptions {
  /** Drop the fields that only the main document may set. Default: true */
  filterReserved?: boolean;
  /** Log the merge: what is dropped as warnings, the rest as debug messages */
  logOperations?: boolean;
}

/**
 * Result of a merge operation
 */
export interface MergeResult {
  /** Merged metadata object */
  metadata: Record<string, YamlValue>;
  /** Statistics about the merge operation */
  stats: MergeStats;
}

/**
 * Statistics about a merge operation. Fields are dotted paths; a mapping that is
 * added whole counts as one field.
 */
export interface MergeStats {
  /** Number of fields added from imported metadata */
  propertiesAdded: number;
  /** Number of fields that had conflicts (current wins) */
  conflictsResolved: number;
  /** Number of reserved fields filtered out */
  reservedFieldsFiltered: number;
  /** Fields that were added */
  addedFields: string[];
  /** Fields that had conflicts */
  conflictedFields: string[];
  /** Reserved fields that were filtered */
  filteredFields: string[];
}

type Mapping = Record<string, unknown>;

function emptyStats(): MergeStats {
  return {
    propertiesAdded: 0,
    conflictsResolved: 0,
    reservedFieldsFiltered: 0,
    addedFields: [],
    conflictedFields: [],
    filteredFields: [],
  };
}

function isMapping(value: unknown): value is Mapping {
  return !isAtomicValue(value);
}

function kindOf(value: unknown): string {
  if (isMapping(value)) return 'mapping';
  return Array.isArray(value) ? 'list' : 'value';
}

/** A key named like `__proto__` must become a property, not reach the prototype. */
function setOwn(target: Mapping, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    configurable: true,
    enumerable: true,
    writable: true,
  });
}

/**
 * Merges imported metadata into the current one; what is already there wins.
 *
 * The inputs are not modified.
 *
 * @param current - Current metadata (takes precedence)
 * @param imported - Imported metadata to merge
 * @param options - Merge configuration options
 * @returns The merged metadata
 */
export function mergeByLeaf(
  current: Record<string, YamlValue>,
  imported: Record<string, YamlValue>,
  options: MergeOptions = {}
): Record<string, YamlValue> {
  return mergeWithStats(current, imported, options).metadata;
}

function mergeWithStats(
  current: Record<string, YamlValue>,
  imported: Record<string, YamlValue>,
  { filterReserved = true, logOperations = false }: MergeOptions
): MergeResult {
  const stats = emptyStats();
  let incoming: Mapping = imported ?? {};
  if (filterReserved) {
    const allowed = filterReservedFields(incoming, { logFiltered: logOperations });
    stats.filteredFields = Object.keys(incoming).filter(key => !Object.hasOwn(allowed, key));
    stats.reservedFieldsFiltered = stats.filteredFields.length;
    incoming = allowed;
  }

  // YAML aliases make both sides graphs: each pair of mappings is merged once
  const merged = new WeakMap<Mapping, WeakMap<Mapping, Mapping>>();

  const merge = (ours: Mapping, theirs: Mapping, prefix: string): Mapping => {
    const known = merged.get(ours)?.get(theirs);
    if (known) return known;

    const result: Mapping = {};
    for (const key of Object.keys(ours)) setOwn(result, key, ours[key]);
    const pairs = merged.get(ours) ?? new WeakMap<Mapping, Mapping>();
    merged.set(ours, pairs.set(theirs, result));

    for (const key of Object.keys(theirs)) {
      const field = prefix + key;
      if (UNSAFE_KEY_SEGMENTS.has(key)) {
        logger.warn(`Ignoring imported frontmatter key with a reserved name: ${field}`);
        continue;
      }
      if (!Object.hasOwn(ours, key)) {
        setOwn(result, key, theirs[key]);
        stats.addedFields.push(field);
        if (logOperations) logger.debug(`Added '${field}' from import`);
        continue;
      }

      const own = ours[key];
      const other = theirs[key];
      if (isMapping(own) && isMapping(other)) {
        setOwn(result, key, merge(own, other, `${field}.`));
        continue;
      }
      stats.conflictedFields.push(field);
      if (!logOperations) continue;
      if (own !== null && other !== null && kindOf(own) !== kindOf(other)) {
        logger.warn(
          `Type conflict for '${field}': current=${kindOf(own)}, imported=${kindOf(other)}; current value kept`
        );
      } else {
        logger.debug(`Conflict for '${field}': current value kept`);
      }
    }
    return result;
  };

  const metadata = merge(current ?? {}, incoming, '') as Record<string, YamlValue>;
  stats.propertiesAdded = stats.addedFields.length;
  stats.conflictsResolved = stats.conflictedFields.length;
  return { metadata, stats };
}

/**
 * Merges several imported metadata objects, in order of precedence.
 *
 * @param initial - Initial metadata (from the main document)
 * @param imports - Imported metadata, in order of appearance
 * @param options - Merge options applied to all operations
 * @returns Final merged metadata with cumulative statistics
 *
 * @example
 * ```typescript
 * const result = mergeSequentially({ title: 'Main Doc' }, [
 *   { config: { level: 'high' } },
 *   { config: { level: 'low', debug: true }, client: 'Acme' },
 * ]);
 * // result.metadata: { title, config: { level: 'high', debug: true }, client: 'Acme' }
 * ```
 */
export function mergeSequentially(
  initial: Record<string, YamlValue>,
  imports: Record<string, YamlValue>[],
  options: MergeOptions = {}
): MergeResult {
  const total = emptyStats();
  let metadata = initial;

  imports.forEach((imported, index) => {
    const result = mergeWithStats(metadata, imported, options);
    metadata = result.metadata;
    total.addedFields.push(...result.stats.addedFields);
    total.conflictedFields.push(...result.stats.conflictedFields);
    total.filteredFields.push(...result.stats.filteredFields);
    if (options.logOperations) {
      logger.debug(
        `Merged import ${index + 1}/${imports.length}: +${result.stats.propertiesAdded} properties`
      );
    }
  });

  total.propertiesAdded = total.addedFields.length;
  total.conflictsResolved = total.conflictedFields.length;
  total.reservedFieldsFiltered = total.filteredFields.length;
  return { metadata, stats: total };
}
