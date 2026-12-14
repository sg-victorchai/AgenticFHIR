import { describe, expect, it } from 'vitest';
import {
  applyCallPatient,
  applyCollectPayment,
  applyMedicationDispense,
  applyStartConsult,
  classifyEncounter,
} from './queueModel';

const encounter = (overrides: Record<string, unknown> = {}) =>
  ({ resourceType: 'Encounter', status: 'in-progress', ...overrides }) as any;

const location = (value: string, status: string) => ({
  location: { identifier: { value } },
  status,
});

describe('patient queue model', () => {
  it('classifies by current location before the encounter status', () => {
    expect(
      classifyEncounter(
        encounter({
          status: 'finished',
          location: [location('medication', 'planned')],
        }),
      ),
    ).toBe('awaiting-medication');
    expect(
      classifyEncounter(
        encounter({ location: [location('triage', 'completed')] }),
      ),
    ).toBe('awaiting-clinician');
    expect(
      classifyEncounter(
        encounter({ location: [location('in-consultation', 'active')] }),
      ),
    ).toBe('in-consultation');
  });

  it('falls back to encounter status when no recognized location is present', () => {
    expect(classifyEncounter(encounter({ status: 'cancelled' }))).toBe(
      'cancelled',
    );
    expect(classifyEncounter(encounter({ status: 'completed' }))).toBe(
      'completed',
    );
    expect(classifyEncounter(encounter({ status: 'in-progress' }))).toBe(
      'awaiting-clinician',
    );
    expect(classifyEncounter(encounter({ status: 'planned' }))).toBe(
      'awaiting-triage',
    );
  });

  it('advances patient and consultation locations without mutating the source', () => {
    const original = encounter({
      location: [location('waiting-room', 'active')],
    });
    const called = applyCallPatient(original);
    const calledLocations = called.location! as any[];
    expect(original.location[0].status).toBe('active');
    expect(calledLocations[0].status).toBe('completed');
    expect(calledLocations[1]).toMatchObject({
      location: { identifier: { value: 'in-consultation' } },
      status: 'planned',
    });
    expect((applyStartConsult(called).location! as any[])[1].status).toBe(
      'active',
    );
  });

  it('advances medication to billing and marks payment complete', () => {
    const dispensed = applyMedicationDispense(
      encounter({ location: [location('medication', 'planned')] }),
    );
    const dispensedLocations = dispensed.location! as any[];
    expect(dispensed.status).toBe('in-progress');
    expect(dispensedLocations[0].status).toBe('completed');
    expect(dispensedLocations[1]).toMatchObject({
      location: { identifier: { value: 'billing' } },
      status: 'planned',
    });
    const paid = applyCollectPayment(dispensed);
    const paidLocations = paid.location! as any[];
    expect(paid.status).toBe('completed');
    expect(paidLocations[1].status).toBe('completed');
  });
});
