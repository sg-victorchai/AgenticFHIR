import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  Empty,
  ErrorState,
  StatusBadge,
  TD,
  fmt,
  getInterpretationBadge,
  getObservationSummaryValue,
  parseReference,
} from './ResourceDisplay';

describe('Patient Records resource display primitives', () => {
  it('keeps date formatting and missing-value behavior', () => {
    expect(fmt()).toBe('—');
    const date = '2026-12-12T08:30:00Z';
    expect(fmt(date)).toBe(
      new Date(date).toLocaleString('en-SG', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    );
    render(
      <table>
        <tbody>
          <tr>
            <TD>{0}</TD>
            <TD />
          </tr>
        </tbody>
      </table>,
    );
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it.each([
    ['active', 'bg-green-100'],
    ['final', 'bg-green-100'],
    ['in-progress', 'bg-blue-100'],
    ['entered-in-error', 'bg-red-100'],
    ['draft', 'bg-yellow-100'],
    ['unknown', 'bg-gray-100'],
  ])('preserves badge styling for %s', (status, className) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(status)).toHaveClass(className);
  });

  it('renders empty and OperationOutcome error states separately', () => {
    const { rerender } = render(<Empty />);
    expect(screen.getByText('No records found.')).toBeInTheDocument();
    rerender(
      <ErrorState
        error={{
          data: {
            resourceType: 'OperationOutcome',
            issue: [{ diagnostics: 'Access denied' }],
          },
        }}
      />,
    );
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    rerender(<ErrorState error={{}} />);
    expect(
      screen.getByText('Failed to load records. Please try again.'),
    ).toBeInTheDocument();
  });

  it('retains reference parsing without adding new normalization', () => {
    expect(parseReference()).toBeNull();
    expect(parseReference('#contained')).toBeNull();
    expect(parseReference('Observation/')).toBeNull();
    expect(
      parseReference('https://example.test/fhir/Observation/123/?x=1'),
    ).toEqual({ type: 'Observation', id: '123' });
  });

  it('preserves observation summary precedence and zero quantities', () => {
    expect(
      getObservationSummaryValue({
        valueQuantity: { value: 0, unit: 'mg' },
        valueString: 'other',
      }),
    ).toBe('0 mg');
    expect(getObservationSummaryValue({ valueQuantity: { value: 4 } })).toBe(
      '4',
    );
    expect(
      getObservationSummaryValue({
        valueString: 'text',
        valueCodeableConcept: { text: 'concept' },
      }),
    ).toBe('text');
    expect(
      getObservationSummaryValue({ valueCodeableConcept: { text: 'concept' } }),
    ).toBe('concept');
    expect(getObservationSummaryValue({ component: [{}, {}] })).toBe(
      '2 components',
    );
    expect(getObservationSummaryValue({})).toBe('—');
  });

  it.each([
    ['Critical high', 'bg-red-100 text-red-800'],
    ['Abnormal low', 'bg-red-100 text-red-800'],
    ['High', 'bg-yellow-100 text-yellow-800'],
    ['Low', 'bg-yellow-100 text-yellow-800'],
    ['Normal', 'bg-green-100 text-green-800'],
    ['Unknown', 'bg-gray-100 text-gray-800'],
  ])('preserves interpretation styling for %s', (text, bgColor) => {
    expect(
      getInterpretationBadge({
        interpretation: [
          { coding: [{ display: text, code: 'N' }], text: 'fallback' },
        ],
      }),
    ).toEqual({ text, bgColor });
    expect(getInterpretationBadge({})).toBeNull();
  });
});
