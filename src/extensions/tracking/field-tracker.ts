/**
 * The fields that one document uses, for its field report.
 *
 * There is one tracker per call of `processLegalMarkdown`, so documents processed
 * at once never see each other's fields.
 */

import { logger } from '../../utils/logger.js';
import { FieldStatus } from '../../core/tracking/field-state.js';
import type { TrackedField } from '../../core/tracking/field-state.js';
import type { YamlValue } from '../../types.js';

// Re-export for compatibility
export { FieldStatus };
export type { TrackedField };

/**
 * Records the fields of a document.
 *
 * @example
 * ```typescript
 * const tracker = new FieldTracker();
 * tracker.trackField('client.name', { value: 'Acme Corp' });
 * const report = tracker.generateReport();
 * ```
 */
export class FieldTracker {
  private fields: Map<string, TrackedField> = new Map();
  private totalOccurrences: number = 0;

  /**
   * Track a field that has been processed
   *
   * Registers a field with the tracking system, determining its status based on
   * the provided options and storing relevant metadata for later use.
   *
   * @param {string} fieldName - The name/identifier of the field to track
   * @param {Object} options - Options for field tracking
   * @param {any} [options.value] - The processed value of the field
   * @param {any} [options.originalValue] - The original unprocessed value
   * @param {boolean} [options.hasLogic=false] - Whether the field contains logical operations
   * @param {string} [options.mixinUsed] - Name of mixin used for processing
   * @returns {void}
   * @example
   * ```typescript
   * // Track a filled field
   * tracker.trackField('client.name', {
   *   value: 'Acme Corporation',
   *   originalValue: '{{client.name}}'
   * });
   *
   * // Track an empty field
   * tracker.trackField('client.address', {
   *   value: '',
   *   originalValue: '{{client.address}}'
   * });
   *
   * // Track a field with logic
   * tracker.trackField('warranty.clause', {
   *   value: 'Standard warranty applies',
   *   originalValue: '{{#if warranty.enabled}}{{warranty.text}}{{/if}}',
   *   hasLogic: true,
   *   mixinUsed: 'warranty-mixin'
   * });
   * ```
   */
  trackField(
    fieldName: string,
    options: {
      value?: YamlValue;
      originalValue?: YamlValue;
      hasLogic?: boolean;
      mixinUsed?: string;
    }
  ): void {
    const { value, originalValue, hasLogic = false, mixinUsed } = options;

    let status: FieldStatus;
    if (hasLogic || (mixinUsed && ['conditional', 'helper', 'loop'].includes(mixinUsed))) {
      status = FieldStatus.LOGIC;
    } else if (value === undefined || value === null || value === '') {
      status = FieldStatus.EMPTY;
    } else {
      status = FieldStatus.FILLED;
    }

    const field: TrackedField = {
      name: fieldName,
      status,
      value,
      originalValue,
      hasLogic,
      mixinUsed,
    };

    this.fields.set(fieldName, field);
    this.totalOccurrences++;
    logger.debug('Field tracked', { fieldName, status, hasLogic });
  }

  /**
   * Get all tracked fields
   */
  getFields(): Map<string, TrackedField> {
    return new Map(this.fields);
  }

  /**
   * Get total number of field occurrences tracked
   */
  getTotalOccurrences(): number {
    return this.totalOccurrences;
  }

  /**
   * Get fields by status
   */
  getFieldsByStatus(status: FieldStatus): TrackedField[] {
    return Array.from(this.fields.values()).filter(field => field.status === status);
  }

  /**
   * Generate a summary report of tracked fields
   */
  generateReport(): {
    total: number;
    filled: number;
    empty: number;
    logic: number;
    fields: TrackedField[];
  } {
    const fields = Array.from(this.fields.values());

    return {
      total: fields.length,
      filled: fields.filter(f => f.status === FieldStatus.FILLED).length,
      empty: fields.filter(f => f.status === FieldStatus.EMPTY).length,
      logic: fields.filter(f => f.status === FieldStatus.LOGIC).length,
      fields,
    };
  }

  /**
   * Clear all tracked fields
   */
  clear(): void {
    this.fields.clear();
    this.totalOccurrences = 0;
  }
}
