import { describe, expect, it } from 'vitest';
import { mapPatientBundleToResults } from './patientSearchModel';

describe('patient search model', () => {
  it('maps patient demographics and ignores non-patient entries', () => {
    const results = mapPatientBundleToResults({
      resourceType: 'Bundle',
      entry: [
        { resource: { resourceType: 'Encounter', id: 'encounter-1' } },
        {
          resource: {
            resourceType: 'Patient',
            id: 'patient-1',
            name: [{ prefix: ['Dr'], given: ['Ada'], family: 'Lovelace' }],
            identifier: [{ value: 'MRN-1' }],
            gender: 'female',
            birthDate: '1815-12-10',
            address: [
              {
                line: ['12 St James Square'],
                city: 'London',
                country: 'UK',
              },
            ],
            telecom: [
              { system: 'email', value: 'ada@example.test' },
              { system: 'phone', value: '+44-100' },
            ],
          },
        },
      ],
    } as any);

    expect(results).toEqual([
      {
        id: 'patient-1',
        name: 'Dr Ada Lovelace',
        gender: 'female',
        birthDate: '1815-12-10',
        identifier: 'MRN-1',
        address: '12 St James Square, London, UK',
        contactNumber: '+44-100',
        nextOfKin: undefined,
      },
    ]);
  });

  it('uses display names, defaults, and next-of-kin contact fallbacks', () => {
    expect(
      mapPatientBundleToResults({
        resourceType: 'Bundle',
        entry: [
          {
            resource: {
              resourceType: 'Patient',
              name: [{ text: 'Display Name', family: 'Ignored' }],
              contact: [
                {
                  relationship: [{ text: 'Sibling' }],
                  telecom: [{ system: 'phone', value: '555-0100' }],
                },
              ],
            },
          },
          { resource: { resourceType: 'Patient' } },
        ],
      } as any),
    ).toEqual([
      {
        id: '',
        name: 'Display Name',
        gender: 'unknown',
        birthDate: 'unknown',
        identifier: 'Unknown',
        address: undefined,
        contactNumber: undefined,
        nextOfKin: {
          name: 'Unknown',
          relationship: 'Sibling',
          phone: '555-0100',
        },
      },
      {
        id: '',
        name: 'Unknown Name',
        gender: 'unknown',
        birthDate: 'unknown',
        identifier: 'Unknown',
        address: undefined,
        contactNumber: undefined,
        nextOfKin: undefined,
      },
    ]);
  });

  it('returns an empty result for a missing or empty bundle', () => {
    expect(mapPatientBundleToResults()).toEqual([]);
    expect(
      mapPatientBundleToResults({ resourceType: 'Bundle' } as any),
    ).toEqual([]);
  });
});
