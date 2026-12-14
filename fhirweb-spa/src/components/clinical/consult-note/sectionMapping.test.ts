import type { Observation, ServiceRequest } from 'fhir/r5';
import { describe, expect, it } from 'vitest';
import { extractResources, toFHIRDateTime } from './metadata';
import { mapConsultNoteSections } from './sectionMapping';

describe('consult note section mapping', () => {
  it('keeps category and legacy radiology orders separate from laboratory orders', () => {
    const orders = [
      {
        id: 'category',
        category: [
          { coding: [{ system: 'http://snomed.info/sct', code: '394914008' }] },
        ],
      },
      { id: 'legacy', code: { concept: { coding: [{ code: '310061009' }] } } },
      { id: 'lab' },
    ] as ServiceRequest[];
    const result = mapConsultNoteSections([], orders, []);
    expect(result.radOrders.map((order) => order.id)).toEqual([
      'category',
      'legacy',
    ]);
    expect(result.labOrders.map((order) => order.id)).toEqual(['lab']);
  });

  it('selects latest panel and individual vital quantities without mutating input', () => {
    const observations = [
      {
        id: 'old',
        category: [{ coding: [{ code: 'vital-signs' }] }],
        code: { coding: [{ code: '8867-4' }] },
        effectiveDateTime: '2026-12-11T10:00:00Z',
        valueQuantity: { value: 60, unit: 'bpm' },
      },
      {
        id: 'new',
        category: [{ coding: [{ code: 'vital-signs' }] }],
        effectiveDateTime: '2026-12-12T10:00:00Z',
        component: [
          {
            code: { coding: [{ code: '8867-4' }] },
            valueQuantity: { value: 72, unit: 'bpm' },
          },
        ],
      },
      { id: 'exam', category: [{ coding: [{ code: 'exam' }] }] },
      { id: 'lab', category: [{ coding: [{ code: 'laboratory' }] }] },
      { id: 'other' },
    ] as Observation[];
    const before = JSON.stringify(observations);
    const result = mapConsultNoteSections(observations, [], []);
    expect(result.latestVitals['8867-4']).toEqual({
      value: 72,
      unit: 'bpm',
      effectiveDateTime: '2026-12-12T10:00:00Z',
    });
    expect(result.examFindings.map((observation) => observation.id)).toEqual([
      'exam',
    ]);
    expect(result.labObservations.map((observation) => observation.id)).toEqual(
      ['lab'],
    );
    expect(result.otherObs.map((observation) => observation.id)).toEqual([
      'other',
    ]);
    expect(JSON.stringify(observations)).toBe(before);
  });

  it('preserves local datetime offset serialization and empty bundle normalization', () => {
    const local = '2026-12-12T09:15';
    expect(new Date(toFHIRDateTime(local)).getTime()).toBe(
      new Date(local).getTime(),
    );
    expect(extractResources()).toEqual([]);
    expect(
      extractResources({
        resourceType: 'Bundle',
        type: 'searchset',
        entry: [{}, { resource: { resourceType: 'Patient', id: 'p' } }],
      }),
    ).toEqual([{ resourceType: 'Patient', id: 'p' }]);
  });
});
