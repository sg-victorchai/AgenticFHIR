import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEncounterReferences } from './useEncounterReferences';

const api = vi.hoisted(() => ({
  practitioners: { entry: [] } as any,
  organizations: { entry: [] } as any,
  conditions: { entry: [] } as any,
  locations: { entry: [] } as any,
  practitioner: undefined as any,
  query: vi.fn(),
  individual: vi.fn(),
}));

vi.mock('../../../services/fhir/client', () => ({
  useGetPractitionersQuery: (args: any, options: any) => {
    api.query('Practitioner', args, options);
    return { data: api.practitioners };
  },
  useGetOrganizationsQuery: (args: any, options: any) => {
    api.query('Organization', args, options);
    return { data: api.organizations };
  },
  useGetConditionsQuery: (args: any, options: any) => {
    api.query('Condition', args, options);
    return { data: api.conditions };
  },
  useGetLocationsQuery: (args: any, options: any) => {
    api.query('Location', args, options);
    return { data: api.locations };
  },
  useGetPractitionerByIdQuery: (id: string, options: any) => {
    api.individual(id, options);
    return { data: options.skip ? undefined : api.practitioner };
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  api.practitioners = { entry: [] };
  api.organizations = { entry: [] };
  api.conditions = { entry: [] };
  api.locations = { entry: [] };
  api.practitioner = undefined;
});

describe('encounter reference ownership', () => {
  it('preserves query parameters, patient scoping, and display fallbacks', () => {
    api.practitioners = {
      entry: [
        { resource: { id: 'p', name: [{ given: ['Ada'], family: 'Doctor' }] } },
      ],
    };
    api.organizations = { entry: [{ resource: { id: 'o' } }] };
    api.conditions = {
      entry: [{ resource: { id: 'c', code: { text: 'Asthma' } } }],
    };
    const { result } = renderHook(() =>
      useEncounterReferences('patient-1', undefined),
    );
    expect(result.current.practitionerOptions).toEqual([
      { reference: 'Practitioner/p', display: 'Ada Doctor' },
    ]);
    expect(result.current.organizationOptions).toEqual([
      { reference: 'Organization/o', display: 'Unknown Organization' },
    ]);
    expect(result.current.conditionOptions).toEqual([
      { reference: 'Condition/c', display: 'Asthma' },
    ]);
    expect(api.query).toHaveBeenCalledWith(
      'Practitioner',
      { searchParams: { _count: '100', _sort: 'family' } },
      { skip: false },
    );
    expect(api.query).toHaveBeenCalledWith(
      'Condition',
      { patientId: 'patient-1' },
      { skip: false },
    );
    expect(api.query).toHaveBeenCalledWith(
      'Organization',
      { searchParams: { _count: '100', _sort: 'name' } },
      { skip: false },
    );
    expect(api.query).toHaveBeenCalledWith(
      'Location',
      { searchParams: { _count: '100', _sort: 'name' } },
      { skip: false },
    );
  });

  it('hydrates a missing participant practitioner without duplicating options or changing participants', async () => {
    api.practitioner = {
      resourceType: 'Practitioner',
      id: 'missing',
      name: [{ given: ['Grace'], family: 'Doctor' }],
    };
    const participants = [
      {
        actor: { reference: 'Practitioner/missing', display: 'Stored display' },
      },
    ];
    const before = JSON.stringify(participants);
    const { result } = renderHook(() =>
      useEncounterReferences('patient-1', participants),
    );
    await waitFor(() =>
      expect(result.current.practitionerOptions).toEqual([
        { reference: 'Practitioner/missing', display: 'Grace Doctor' },
      ]),
    );
    expect(api.individual).toHaveBeenCalledWith('missing', { skip: false });
    expect(JSON.stringify(participants)).toBe(before);
  });

  it('skips reference queries without a route patient', () => {
    renderHook(() => useEncounterReferences(undefined, undefined));
    expect(api.query).toHaveBeenCalledWith(
      'Condition',
      { patientId: '' },
      { skip: true },
    );
    expect(api.query.mock.calls.every((call) => call[2].skip)).toBe(true);
    expect(api.individual).toHaveBeenCalledWith('', { skip: true });
  });
});
