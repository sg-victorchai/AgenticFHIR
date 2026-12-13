import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ search: vi.fn(), operation: vi.fn() }));

vi.mock('fhir-kit-client', () => ({
  default: class {
    search = mocks.search;
    operation = mocks.operation;
  },
}));

vi.mock('./smartClient', () => ({
  createAuthenticatedFHIRClient: vi.fn(),
  isSMARTContext: () => false,
}));

vi.mock('../auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn().mockResolvedValue({}),
}));

import { fhirApi } from './client';

describe('transitionEncounter mutation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.search.mockResolvedValue({
      resourceType: 'Bundle',
      entry: [
        { resource: { resourceType: 'WorkflowInstance', id: 'workflow-1' } },
      ],
    });
    mocks.operation.mockResolvedValue({ resourceType: 'Parameters' });
  });

  it('runs the instance transition operation with the workflow action ID', async () => {
    const store = configureStore({
      reducer: { [fhirApi.reducerPath]: fhirApi.reducer },
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware().concat(fhirApi.middleware),
    });

    await store
      .dispatch(
        fhirApi.endpoints.transitionEncounter.initiate({
          id: 'encounter-1',
          actionId: 'apply-complete-consult',
          actorRole: 'Clinician',
        }),
      )
      .unwrap();

    expect(mocks.search).toHaveBeenCalledWith({
      resourceType: 'WorkflowInstance',
      searchParams: {
        status: 'active',
        'subject-reference': 'Encounter/encounter-1',
      },
    });
    expect(mocks.operation).toHaveBeenCalledWith({
      resourceType: 'WorkflowInstance',
      id: 'workflow-1',
      name: '$transition',
      input: {
        resourceType: 'Parameters',
        parameter: [
          { name: 'actionId', valueString: 'apply-complete-consult' },
          { name: 'actorRole', valueString: 'Clinician' },
        ],
      },
    });
  });
});
