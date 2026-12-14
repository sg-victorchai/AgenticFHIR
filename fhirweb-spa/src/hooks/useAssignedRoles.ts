import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { getServiceCapabilities } from '../services/configuredAssetsService';

type AssignedRoleState = {
  requestKey: string;
  roles: string[];
  loading: boolean;
};

export function useAssignedRoles() {
  const userId = useSelector((state: RootState) => state.auth.user?.id || '');
  const selectedRole = useSelector((state: RootState) => state.ui.role || '');
  const requestKey = userId || `session:${selectedRole}`;
  const [result, setResult] = useState<AssignedRoleState>({
    requestKey: '',
    roles: [],
    loading: true,
  });

  useEffect(() => {
    let active = true;
    setResult({ requestKey, roles: [], loading: true });
    void getServiceCapabilities()
      .then(({ roles }) => {
        if (active)
          setResult({
            requestKey,
            roles: (roles || []).map((role) => role.toLowerCase()),
            loading: false,
          });
      })
      .catch(() => {
        if (active) setResult({ requestKey, roles: [], loading: false });
      });
    return () => {
      active = false;
    };
  }, [requestKey]);

  if (result.requestKey !== requestKey) return { roles: [], loading: true };
  return { roles: result.roles, loading: result.loading };
}
