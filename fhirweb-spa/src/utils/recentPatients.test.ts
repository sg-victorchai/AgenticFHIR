import { afterEach, describe, expect, it } from 'vitest';
import {
  clearRecentPatientCache,
  createRecentPatientScope,
  getRecentPatientIds,
  rememberRecentPatient,
} from './recentPatients';

afterEach(() => {
  clearRecentPatientCache();
});

describe('recent patient IDs', () => {
  it('stores only IDs in session storage scoped by user and tenant', () => {
    localStorage.setItem(
      'ai-consult-recent-patients',
      JSON.stringify([
        { id: 'legacy-id', name: 'Legacy Name', mrn: 'legacy-mrn' },
      ]),
    );
    const scope = createRecentPatientScope('clinician-1', 'tenant-1');

    rememberRecentPatient('patient-1', scope);

    expect(getRecentPatientIds(scope)).toEqual(['patient-1']);
    expect(
      sessionStorage.getItem(
        'ai-consult-recent-patient-ids:clinician-1:tenant-1',
      ),
    ).toBe('["patient-1"]');
    expect(localStorage.getItem('ai-consult-recent-patients')).toBeNull();
  });

  it('does not expose one user or tenant recent IDs in another scope', () => {
    const clinicianScope = createRecentPatientScope('clinician-1', 'tenant-1');
    const otherScope = createRecentPatientScope('clinician-2', 'tenant-1');

    rememberRecentPatient('patient-1', clinicianScope);

    expect(getRecentPatientIds(otherScope)).toEqual([]);
    expect(getRecentPatientIds(clinicianScope)).toEqual([]);
  });

  it('clears recent IDs on logout', () => {
    const scope = createRecentPatientScope('clinician-1', 'tenant-1');
    rememberRecentPatient('patient-1', scope);

    clearRecentPatientCache();

    expect(getRecentPatientIds(scope)).toEqual([]);
    expect(sessionStorage.length).toBe(0);
  });
});
