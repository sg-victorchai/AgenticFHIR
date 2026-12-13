import { describe, expect, it } from 'vitest';
import {
  buildExtraParams,
  getResourceTypesFromQuery,
  DEFAULT_RESOURCE_TYPES,
  TABS,
  ENC_FILTERS,
  COND_FILTERS,
  OBS_FILTERS,
  SR_FILTERS,
  DR_FILTERS,
  MED_REQ_FILTERS,
  MED_DISP_FILTERS,
  MED_STMT_FILTERS,
  PROC_FILTERS,
  CP_FILTERS,
  PAGE_SIZE,
} from './RecordsQuery';
import { getPaginationPages } from './RecordsControls';

describe('Patient Records neutral query primitives', () => {
  it('keeps tab order and the default page size', () => {
    expect(TABS.map((tab) => tab.id)).toEqual([
      'encounter',
      'condition',
      'observation',
      'orders',
      'lab-results',
      'rad-report',
      'medication',
      'procedure',
      'careplan',
    ]);
    expect(PAGE_SIZE).toBe(5);
  });

  it('trims text/status filters, requires both date fields, and ignores unknown keys', () => {
    expect(
      buildExtraParams(
        OBS_FILTERS,
        {
          date_op: 'ge',
          date_val: '2026-12-12',
          code: '  glucose  ',
          status: ' final ',
          category: '   ',
          unrelated: 'ignored',
        },
        'date',
        'desc',
      ),
    ).toEqual({
      _sort: '-date',
      date: 'ge2026-12-12',
      'code:text': 'glucose',
      status: 'final',
    });
    expect(
      buildExtraParams(OBS_FILTERS, { date_op: 'le' }, 'date', 'asc'),
    ).toEqual({ _sort: 'date' });
    expect(
      buildExtraParams(OBS_FILTERS, { date_val: '2026-12-12' }, 'date', 'asc'),
    ).toEqual({ _sort: 'date' });
  });

  it.each([
    [ENC_FILTERS, 'date'],
    [COND_FILTERS, 'onset-date'],
    [OBS_FILTERS, 'date'],
    [SR_FILTERS, 'authored'],
    [DR_FILTERS, 'date'],
    [MED_REQ_FILTERS, 'authoredon'],
    [MED_DISP_FILTERS, 'whenhandedover'],
    [MED_STMT_FILTERS, 'date'],
    [PROC_FILTERS, 'date'],
    [CP_FILTERS, 'date'],
  ] as const)(
    'preserves the resource date search parameter %#',
    (filters, parameter) => {
      expect(
        buildExtraParams(
          filters,
          { date_op: 'eq', date_val: '2026-12-12' },
          'date',
          'asc',
        ),
      ).toEqual({ _sort: 'date', [parameter]: 'eq2026-12-12' });
    },
  );

  it('retains resource-specific text and status parameters', () => {
    expect(
      buildExtraParams(
        COND_FILTERS,
        { clinicalStatus: 'active', code: 'asthma' },
        'onset-date',
        'desc',
      ),
    ).toEqual({
      _sort: '-onset-date',
      'clinical-status': 'active',
      'code:text': 'asthma',
    });
    expect(
      buildExtraParams(
        CP_FILTERS,
        { title: 'follow up', category: 'care' },
        'date',
        'asc',
      ),
    ).toEqual({
      _sort: 'date',
      'title:contains': 'follow up',
      'category:text': 'care',
    });
  });

  it.each([
    [' Visit yesterday ', ['Encounter']],
    ['encounters', ['Encounter']],
    ['problem list', ['Condition']],
    ['condition asthma', ['Condition']],
    ['LAB glucose', ['Observation', 'DiagnosticReport', 'ServiceRequest']],
    ['test results', ['Observation', 'DiagnosticReport', 'ServiceRequest']],
    ['procedure history', ['Procedure']],
    ['med', ['MedicationRequest', 'MedicationDispense', 'MedicationStatement']],
    [
      'meds today',
      ['MedicationRequest', 'MedicationDispense', 'MedicationStatement'],
    ],
    [
      'medication list',
      ['MedicationRequest', 'MedicationDispense', 'MedicationStatement'],
    ],
    ['care plan', ['CarePlan']],
    ['careplan', ['CarePlan']],
    ['plan review', ['CarePlan']],
  ])('selects resource types for %s', (query, expected) => {
    expect(getResourceTypesFromQuery(query)).toEqual(expected);
  });

  it.each(['', 'glucose lab', 'medical history', 'medsupply'])(
    'retains default types for %s',
    (query) => {
      expect(getResourceTypesFromQuery(query)).toBe(DEFAULT_RESOURCE_TYPES);
      expect(getResourceTypesFromQuery(query)).not.toContain('ServiceRequest');
    },
  );
});

describe('Patient Records pagination window', () => {
  it('shows all pages up to seven', () => {
    expect(getPaginationPages(0, 1)).toEqual([]);
    expect(getPaginationPages(1, 1)).toEqual([1]);
    expect(getPaginationPages(7, 4)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it.each([
    [1, [1, 2, '...', 10]],
    [2, [1, 2, 3, '...', 10]],
    [4, [1, '...', 3, 4, 5, '...', 10]],
    [8, [1, '...', 7, 8, 9, 10]],
    [10, [1, '...', 9, 10]],
  ])('preserves edge pages and ellipses at page %s', (page, expected) => {
    expect(getPaginationPages(10, page)).toEqual(expected);
  });
});
