import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useAgentResponseResourceLink } from './useAgentResponseResourceLink';

afterEach(() => {
  cleanup();
});

describe('useAgentResponseResourceLink', () => {
  it('opens and closes the selected linked resource', () => {
    const { result } = renderHook(() => useAgentResponseResourceLink());

    expect(result.current.linkedResource).toBeNull();

    act(() => result.current.openLinkedResource('Patient', 'patient-1'));
    expect(result.current.linkedResource).toEqual({
      resourceType: 'Patient',
      resourceId: 'patient-1',
    });

    act(() => result.current.closeLinkedResource());
    expect(result.current.linkedResource).toBeNull();
  });
});
