import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatFieldLabel,
  formatHumanValue,
} from './agentResponseFormatterModel';

describe('agent response formatter model', () => {
  it('formats labels and preserves missing or invalid dates', () => {
    expect(formatFieldLabel('effectiveDateTime')).toBe('Effective Date Time');
    expect(formatDate()).toBe('—');
    expect(formatDate('not-a-date')).toBe('not-a-date');
  });

  it('formats primitive, quantity, reference, and coded values', () => {
    expect(formatHumanValue(12)).toBe('12');
    expect(formatHumanValue(false)).toBe('No');
    expect(formatHumanValue({ value: 7.5, unit: 'mmol/L' })).toBe('7.5 mmol/L');
    expect(formatHumanValue({ reference: 'Patient/p-1' })).toBe('Patient/p-1');
    expect(
      formatHumanValue({ coding: [{ code: 'active', display: 'Active' }] }),
    ).toBe('Active');
    expect(formatHumanValue({ coding: [{ code: 'active' }] })).toBe('active');
  });

  it('formats nested values while omitting internal fields and empty values', () => {
    expect(
      formatHumanValue({
        id: 'resource-1',
        valueCodeableConcept: { text: 'Mild' },
      }),
    ).toBe('Value Codeable Concept: Mild');
    expect(formatHumanValue(['first', null, 'second'])).toBe('first; second');
    expect(formatHumanValue({ id: 'resource-1', extension: [] })).toBe('');
  });
});
