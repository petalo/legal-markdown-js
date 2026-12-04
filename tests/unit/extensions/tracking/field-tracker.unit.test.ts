/** Tests of the field tracker: status of the fields and report. */

import { FieldTracker, FieldStatus } from '../../../../src/extensions/tracking/field-tracker';

vi.mock('../../../../src/utils/logger', () => ({
  logger: { debug: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

describe('FieldTracker', () => {
  let tracker: FieldTracker;

  beforeEach(() => {
    tracker = new FieldTracker();
  });

  // ---------------------------------------------------------------
  // trackField - status detection
  // ---------------------------------------------------------------
  describe('trackField', () => {
    it('should set status FILLED for a string value', () => {
      tracker.trackField('name', { value: 'John Doe' });

      const field = tracker.getFields().get('name');
      expect(field).toBeDefined();
      expect(field!.status).toBe(FieldStatus.FILLED);
      expect(field!.value).toBe('John Doe');
      expect(field!.hasLogic).toBe(false);
    });

    it('should set status FILLED for a numeric value', () => {
      tracker.trackField('amount', { value: 42 });

      const field = tracker.getFields().get('amount');
      expect(field!.status).toBe(FieldStatus.FILLED);
      expect(field!.value).toBe(42);
    });

    it('should set status EMPTY when value is undefined', () => {
      tracker.trackField('missing', { value: undefined });
      expect(tracker.getFields().get('missing')!.status).toBe(FieldStatus.EMPTY);
    });

    it('should set status EMPTY when value is null', () => {
      tracker.trackField('missing', { value: null });
      expect(tracker.getFields().get('missing')!.status).toBe(FieldStatus.EMPTY);
    });

    it('should set status FILLED when value is empty string', () => {
      tracker.trackField('missing', { value: '' });
      expect(tracker.getFields().get('missing')!.status).toBe(FieldStatus.FILLED);
    });

    it('should set status LOGIC when hasLogic is true', () => {
      tracker.trackField('clause', { value: 'resolved text', hasLogic: true });
      expect(tracker.getFields().get('clause')!.status).toBe(FieldStatus.LOGIC);
    });

    it('should set status LOGIC when mixinUsed is conditional', () => {
      tracker.trackField('clause', { value: 'resolved text', mixinUsed: 'conditional' });
      expect(tracker.getFields().get('clause')!.status).toBe(FieldStatus.LOGIC);
    });

    it('should set status LOGIC when mixinUsed is helper', () => {
      tracker.trackField('clause', { value: 'text', mixinUsed: 'helper' });
      expect(tracker.getFields().get('clause')!.status).toBe(FieldStatus.LOGIC);
    });

    it('should set status LOGIC when mixinUsed is loop', () => {
      tracker.trackField('clause', { value: 'text', mixinUsed: 'loop' });
      expect(tracker.getFields().get('clause')!.status).toBe(FieldStatus.LOGIC);
    });

    it('should NOT set status LOGIC for an unknown mixinUsed value', () => {
      tracker.trackField('clause', { value: 'text', mixinUsed: 'simple-substitution' });
      expect(tracker.getFields().get('clause')!.status).toBe(FieldStatus.FILLED);
    });

    it('should increment totalOccurrences for each tracked field', () => {
      tracker.trackField('a', { value: '1' });
      tracker.trackField('b', { value: '2' });
      tracker.trackField('c', { value: '3' });
      expect(tracker.getTotalOccurrences()).toBe(3);
    });
  });

  // ---------------------------------------------------------------
  // applyFieldTracking
  // ---------------------------------------------------------------
  

  // ---------------------------------------------------------------
  // generateReport
  // ---------------------------------------------------------------
  describe('generateReport', () => {
    it('should return correct counts for filled/empty/logic', () => {
      tracker.trackField('a', { value: 'filled' });
      tracker.trackField('b', { value: 'also filled' });
      tracker.trackField('c', { value: null });
      tracker.trackField('d', { value: 'logic result', hasLogic: true });

      const report = tracker.generateReport();

      expect(report.total).toBe(4);
      expect(report.filled).toBe(2);
      expect(report.empty).toBe(1);
      expect(report.logic).toBe(1);
      expect(report.fields).toHaveLength(4);
    });

    it('should return zeros when no fields are tracked', () => {
      const report = tracker.generateReport();

      expect(report.total).toBe(0);
      expect(report.filled).toBe(0);
      expect(report.empty).toBe(0);
      expect(report.logic).toBe(0);
      expect(report.fields).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------
  // getFieldsByStatus
  // ---------------------------------------------------------------
  describe('getFieldsByStatus', () => {
    it('should filter fields by status correctly', () => {
      tracker.trackField('f1', { value: 'v1' });
      tracker.trackField('f2', { value: null });
      tracker.trackField('f3', { value: 'v3', hasLogic: true });
      tracker.trackField('f4', { value: 'v4' });

      expect(tracker.getFieldsByStatus(FieldStatus.FILLED)).toHaveLength(2);
      expect(tracker.getFieldsByStatus(FieldStatus.EMPTY)).toHaveLength(1);
      expect(tracker.getFieldsByStatus(FieldStatus.LOGIC)).toHaveLength(1);
    });
  });

  // ---------------------------------------------------------------
  // clear
  // ---------------------------------------------------------------
  describe('clear', () => {
    it('should clear all tracked fields and reset occurrences', () => {
      tracker.trackField('f1', { value: 'v1' });
      tracker.trackField('f2', { value: 'v2' });

      expect(tracker.getFields().size).toBe(2);
      expect(tracker.getTotalOccurrences()).toBe(2);

      tracker.clear();

      expect(tracker.getFields().size).toBe(0);
      expect(tracker.getTotalOccurrences()).toBe(0);
    });
  });
});
