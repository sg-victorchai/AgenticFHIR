import { describe, expect, it, vi } from 'vitest';
import { getRecordQuery, locateRecordPage } from './RecordsSearchNavigation';
import type { MedSubTab, TabId } from './RecordsQuery';

describe('record search navigation', () => {
  it.each<[TabId, MedSubTab | undefined, object]>([
    ['encounter', undefined, { resourceType: 'Encounter' }],
    ['condition', undefined, { resourceType: 'Condition' }],
    [
      'observation',
      undefined,
      {
        resourceType: 'Observation',
        customHeaders: { 'x-api-repository': 'ALL' },
      },
    ],
    ['orders', undefined, { resourceType: 'ServiceRequest' }],
    [
      'lab-results',
      undefined,
      {
        resourceType: 'DiagnosticReport',
        extra: { category: 'LAB,PAT' },
        customHeaders: { 'x-api-repository': 'ALL' },
      },
    ],
    [
      'rad-report',
      undefined,
      { resourceType: 'DiagnosticReport', extra: { category: 'RAD' } },
    ],
    ['medication', 'request', { resourceType: 'MedicationRequest' }],
    ['medication', 'dispense', { resourceType: 'MedicationDispense' }],
    ['medication', 'statement', { resourceType: 'MedicationStatement' }],
    ['procedure', undefined, { resourceType: 'Procedure' }],
    ['careplan', undefined, { resourceType: 'CarePlan' }],
  ])('mirrors the %s %s tab query', (tab, subTab, expected) => {
    expect(getRecordQuery(tab, subTab)).toEqual(expected);
  });

  it('searches the next batch and converts the absolute index to a record page', async () => {
    const search = vi
      .fn()
      .mockReturnValueOnce({
        unwrap: async () => ({
          entry: Array.from({ length: 100 }, () => ({
            resource: { id: 'other' },
          })),
        }),
      })
      .mockReturnValueOnce({
        unwrap: async () => ({ entry: [{ resource: { id: 'target' } }] }),
      });
    expect(
      await locateRecordPage({
        patientId: 'patient-1',
        tab: 'lab-results',
        resourceId: 'target',
        search: search as any,
      }),
    ).toBe(21);
    expect(search).toHaveBeenLastCalledWith({
      resourceType: 'DiagnosticReport',
      patientId: 'patient-1',
      customHeaders: { 'x-api-repository': 'ALL' },
      extraParams: {
        _sort: '-_lastUpdated',
        _count: '100',
        _offset: '100',
        category: 'LAB,PAT',
      },
    });
  });

  it('falls back to page one for absent context, absent records, or failed lookup', async () => {
    const search = vi
      .fn()
      .mockReturnValue({ unwrap: async () => ({ entry: [] }) });
    const args = {
      tab: 'encounter' as const,
      resourceId: 'missing',
      search: search as any,
    };
    expect(await locateRecordPage(args)).toBe(1);
    expect(search).not.toHaveBeenCalled();
    expect(await locateRecordPage({ ...args, patientId: 'patient-1' })).toBe(1);
    search.mockReturnValue({
      unwrap: async () => {
        throw new Error('Offline');
      },
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await locateRecordPage({ ...args, patientId: 'patient-1' })).toBe(1);
    log.mockRestore();
  });
});
