import { resolveTenantId } from './tenantContext';

const LEGACY_STORAGE_KEY = 'ai-consult-recent-patients';
const STORAGE_KEY_PREFIX = 'ai-consult-recent-patient-ids:';
const MAX_RECENT = 6;

export const createRecentPatientScope = (
  userId?: string | null,
  tenantId?: string | null,
): string | null => {
  if (!userId) return null;
  const tenant =
    tenantId ||
    resolveTenantId() ||
    import.meta.env.VITE_TENANT_ID ||
    'default';
  return `${encodeURIComponent(userId)}:${encodeURIComponent(tenant)}`;
};

const storageKey = (scope: string) => `${STORAGE_KEY_PREFIX}${scope}`;

export const removeLegacyRecentPatients = () => {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
};

export const clearRecentPatientCache = () => {
  removeLegacyRecentPatients();
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(STORAGE_KEY_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
};

const removeOtherScopes = (currentKey: string) => {
  for (let index = sessionStorage.length - 1; index >= 0; index--) {
    const key = sessionStorage.key(index);
    if (key?.startsWith(STORAGE_KEY_PREFIX) && key !== currentKey) {
      sessionStorage.removeItem(key);
    }
  }
};

export const getRecentPatientIds = (scope: string | null): string[] => {
  removeLegacyRecentPatients();
  if (!scope) return [];

  try {
    const key = storageKey(scope);
    removeOtherScopes(key);
    const value = JSON.parse(sessionStorage.getItem(key) || '[]');
    if (!Array.isArray(value)) return [];
    return [
      ...new Set(
        value.filter(
          (id): id is string => typeof id === 'string' && id.length > 0,
        ),
      ),
    ].slice(0, MAX_RECENT);
  } catch {
    return [];
  }
};

export const rememberRecentPatient = (
  patientId: string,
  scope: string | null,
) => {
  removeLegacyRecentPatients();
  if (!scope) return;

  try {
    const ids = [
      patientId,
      ...getRecentPatientIds(scope).filter((id) => id !== patientId),
    ].slice(0, MAX_RECENT);
    sessionStorage.setItem(storageKey(scope), JSON.stringify(ids));
  } catch {
    // Keep patient navigation working if browser storage is unavailable.
  }
};
