import { useCallback, useState } from 'react';

export interface AgentResponseResourceLink {
  resourceType: string;
  resourceId: string;
}

export const useAgentResponseResourceLink = () => {
  const [linkedResource, setLinkedResource] =
    useState<AgentResponseResourceLink | null>(null);

  const openLinkedResource = useCallback(
    (resourceType: string, resourceId: string) =>
      setLinkedResource({ resourceType, resourceId }),
    [],
  );
  const closeLinkedResource = useCallback(() => setLinkedResource(null), []);

  return { linkedResource, openLinkedResource, closeLinkedResource };
};
