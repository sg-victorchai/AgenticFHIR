import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAssignedRoles } from './useAssignedRoles';
import { getServiceCapabilities } from '../services/configuredAssetsService';

const identity = vi.hoisted(() => ({
  id: 'user-1',
  selectedRole: 'clinician',
}));
vi.mock('react-redux', () => ({
  useSelector: (selector: (state: unknown) => unknown) =>
    selector({
      auth: { user: { id: identity.id } },
      ui: { role: identity.selectedRole },
    }),
}));
vi.mock('../services/configuredAssetsService', () => ({
  getServiceCapabilities: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());

describe('useAssignedRoles', () => {
  it('uses backend-assigned clinician roles, not the selected UI role', async () => {
    vi.mocked(getServiceCapabilities).mockResolvedValue({
      roles: ['clinician'],
      canWriteAllTenants: false,
    });
    identity.selectedRole = 'patient';
    const { result } = renderHook(() => useAssignedRoles());
    await waitFor(() =>
      expect(result.current).toEqual({ roles: ['clinician'], loading: false }),
    );
  });

  it('returns the patient-only assignment', async () => {
    vi.mocked(getServiceCapabilities).mockResolvedValue({
      roles: ['patient'],
      canWriteAllTenants: false,
    });
    const { result } = renderHook(() => useAssignedRoles());
    await waitFor(() => expect(result.current.roles).toEqual(['patient']));
  });

  it('fails closed if assignments cannot be loaded', async () => {
    vi.mocked(getServiceCapabilities).mockRejectedValue(new Error('Forbidden'));
    const { result } = renderHook(() => useAssignedRoles());
    await waitFor(() =>
      expect(result.current).toEqual({ roles: [], loading: false }),
    );
  });
});
