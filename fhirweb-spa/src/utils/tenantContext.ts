export const resolveTenantId = (): string | null => {
  try {
    const direct =
      sessionStorage.getItem('tenantId') ||
      sessionStorage.getItem('tenant_id') ||
      localStorage.getItem('tenantId') ||
      localStorage.getItem('tenant_id');

    if (direct) return direct;

    for (const key of Object.keys(sessionStorage)) {
      const raw = sessionStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as {
          tenantId?: string;
          tenant_id?: string;
          tenant?: string;
          tokenResponse?: {
            tenantId?: string;
            tenant_id?: string;
            tenant?: string;
          };
        };
        const tenant =
          parsed.tenantId ||
          parsed.tenant_id ||
          parsed.tenant ||
          parsed.tokenResponse?.tenantId ||
          parsed.tokenResponse?.tenant_id ||
          parsed.tokenResponse?.tenant;
        if (tenant) return tenant;
      } catch {
        // Ignore non-JSON values in session storage.
      }
    }
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }

  return null;
};
