import { Client } from 'fhir-kit-client';
import { createAuthenticatedFHIRClient, isSMARTContext } from './smartClient';
import { getAuthenticatedHeaders } from '../auth/oidc';
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import {
  Patient,
  Bundle,
  CarePlan,
  Resource,
  Observation,
  MedicationRequest,
  Encounter,
} from 'fhir/r5';

// FHIR server configuration from environment variables
let FHIR_BASE_URL =
  import.meta.env.VITE_FHIR_BASE_URL || 'http://localhost:8080/fhir';
const API_KEY = import.meta.env.VITE_API_KEY;

// Helper function - CORS now enabled on Azure server, so no proxy needed
const getProxyUrl = (url: string): string => {
  // Return URL as-is since CORS is now enabled on the Azure server
  return url;
};

// Use proxy URL in development mode
FHIR_BASE_URL = getProxyUrl(FHIR_BASE_URL);
console.log(
  'FHIR Base URL:',
  import.meta.env.VITE_FHIR_BASE_URL,
  '→',
  FHIR_BASE_URL,
);

// Create FHIR client
export const createFHIRClient = async (): Promise<any> => {
  // Check if running in SMART context
  if (isSMARTContext()) {
    // Use SMART authenticated client
    console.log('SmartOnFHIR: Creating SMART authenticated FHIR client');
    return await createAuthenticatedFHIRClient();
  }

  console.log('Creating non-SMART FHIR client');
  const headers: Record<string, string> = {};
  if (API_KEY) {
    headers['x-api-key'] = API_KEY;
  }
  const authenticatedHeaders = await getAuthenticatedHeaders(headers);
  return new Client({
    baseUrl: FHIR_BASE_URL,
    customHeaders: authenticatedHeaders as any,
  });
};

// Get SMART auth metadata
export const getSMARTAuthMetadata = async () => {
  try {
    const client = await createFHIRClient();
    const metadata = await client.smartAuthMetadata();
    return metadata;
  } catch (error) {
    console.error('Error getting SMART auth metadata:', error);
    throw error;
  }
};

// RTK Query API for FHIR resources
export const fhirApi = createApi({
  reducerPath: 'fhirApi',
  baseQuery: fetchBaseQuery({
    baseUrl: '/', // Will be overridden in queryFn
  }),
  tagTypes: [
    'Patient',
    'CarePlan',
    'Observation',
    'MedicationRequest',
    'Encounter',
    'Practitioner',
    'Organization',
    'Condition',
    'Location',
    'MedicationDispense',
    'MedicationStatement',
    'Procedure',
    'ServiceRequest',
    'DiagnosticReport',
  ],
  endpoints: (builder) => ({
    getPatient: builder.query<Patient, string>({
      queryFn: async (patientId, _apiState) => {
        try {
          const client = await createFHIRClient();
          const patient = await client.read({
            resourceType: 'Patient',
            id: patientId,
          });
          return { data: patient as Patient };
        } catch (error: any) {
          console.error('Error fetching patient:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, id) => [{ type: 'Patient', id }],
    }),

    searchPatients: builder.query<Bundle<Patient>, Record<string, string>>({
      queryFn: async (searchParams, _apiState) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType: 'Patient',
            searchParams: {
              ...searchParams,
              _offset: searchParams._offset || '0',
              _count: searchParams._count || '20',
            },
          });
          return { data: results as Bundle<Patient> };
        } catch (error: any) {
          console.error('Error searching patients:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: ['Patient'],
    }),

    getCarePlans: builder.query<Bundle<CarePlan>, string>({
      queryFn: async (patientId, _apiState) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType: 'CarePlan',
            searchParams: {
              patient: patientId,
              _count: '20',
              _offset: '0',
            },
          });
          return { data: results as Bundle<CarePlan> };
        } catch (error: any) {
          console.error('Error fetching care plans:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, patientId) => [
        { type: 'CarePlan', id: patientId },
      ],
    }),

    getObservations: builder.query<
      Bundle<Observation>,
      { patientId: string; code?: string; date?: string }
    >({
      queryFn: async ({ patientId, code, date }, _api) => {
        try {
          const client = await createFHIRClient();
          const searchParams: Record<string, string> = {
            patient: patientId,
          };

          if (code) {
            searchParams.code = code;
          }

          if (date) {
            searchParams.date = date;
          }

          searchParams['_count'] = '20';
          searchParams['_offset'] = '0';
          searchParams._offset = '0';

          const results = await client.search({
            resourceType: 'Observation',
            searchParams,
          });
          return { data: results as Bundle<Observation> };
        } catch (error: any) {
          console.error('Error fetching observations:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, arg) => [
        { type: 'Observation', id: arg.patientId },
      ],
    }),

    getEncounters: builder.query<Bundle<Encounter>, string>({
      queryFn: async (patientId) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType: 'Encounter',
            searchParams: {
              patient: patientId,
              _count: '20',
              _offset: '0',
            },
          });
          return { data: results as Bundle<Encounter> };
        } catch (error: any) {
          console.error('Error fetching encounters:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, patientId) => [
        { type: 'Encounter', id: patientId },
      ],
    }),

    getMedications: builder.query<Bundle<MedicationRequest>, string>({
      queryFn: async (patientId) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType: 'MedicationRequest',
            searchParams: {
              patient: patientId,
              _count: '20',
              _offset: '0',
            },
          });
          return { data: results as Bundle<MedicationRequest> };
        } catch (error: any) {
          console.error('Error fetching medications:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, patientId) => [
        { type: 'MedicationRequest', id: patientId },
      ],
    }),

    getNextPage: builder.mutation<Bundle<Resource>, Bundle<Resource>>({
      queryFn: async (bundle) => {
        try {
          const client = await createFHIRClient();

          // Check if bundle has next link
          const nextLink = bundle.link?.find(
            (link) => link.relation === 'next',
          );

          if (nextLink) {
            // Keep the configured FHIR base URL instead of following the
            // server-generated absolute link, which may contain an invalid
            // host or port in deployed environments.
            const nextUrl = new URL(nextLink.url, 'http://dummy.com');
            const pathParts = nextUrl.pathname.split('/').filter(Boolean);
            const resourceType = pathParts[pathParts.length - 1];
            if (!resourceType) {
              throw new Error('Cannot determine resource type from next link');
            }

            const searchParams: Record<string, string> = {};
            nextUrl.searchParams.forEach((value, key) => {
              searchParams[key] = value;
            });

            const results = await client.search({
              resourceType,
              searchParams,
            });
            return { data: results as Bundle<Resource> };
          } else {
            // Fallback: manually construct next page query using offset
            const selfLink = bundle.link?.find(
              (link) => link.relation === 'self',
            );
            if (!selfLink?.url) {
              throw new Error('Cannot paginate: no self link in bundle');
            }

            const url = new URL(selfLink.url, 'http://dummy.com');
            const params = new URLSearchParams(url.search);

            const currentOffset = parseInt(params.get('_offset') || '0', 10);
            const pageSize = parseInt(params.get('_count') || '20', 10);
            const total = bundle.total || 0;

            const nextOffset = currentOffset + pageSize;

            if (nextOffset >= total) {
              throw new Error('No more pages available');
            }

            params.set('_offset', nextOffset.toString());

            // Extract resource type from URL
            const pathMatch = url.pathname.match(/\/([^/]+)$/);
            const resourceType = pathMatch?.[1];

            if (!resourceType) {
              throw new Error('Cannot determine resource type from URL');
            }

            // Convert params back to object
            const searchParams: Record<string, string> = {};
            params.forEach((value, key) => {
              searchParams[key] = value;
            });

            const results = await client.search({
              resourceType,
              searchParams,
            });

            return { data: results as Bundle<Resource> };
          }
        } catch (error: any) {
          console.error('Error fetching next page:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
    }),

    getPreviousPage: builder.mutation<Bundle<Resource>, Bundle<Resource>>({
      queryFn: async (bundle) => {
        try {
          const client = await createFHIRClient();

          // Check if bundle has previous link
          const prevLink = bundle.link?.find(
            (link) => link.relation === 'previous',
          );

          if (prevLink) {
            // Use standard prevPage if link exists
            const results = await client.prevPage({ bundle });
            return { data: results as Bundle<Resource> };
          } else {
            // Fallback: manually construct previous page query using offset
            const selfLink = bundle.link?.find(
              (link) => link.relation === 'self',
            );
            if (!selfLink?.url) {
              throw new Error('Cannot paginate: no self link in bundle');
            }

            const url = new URL(selfLink.url, 'http://dummy.com');
            const params = new URLSearchParams(url.search);

            const currentOffset = parseInt(params.get('_offset') || '0', 10);
            const pageSize = parseInt(params.get('_count') || '20', 10);

            const prevOffset = Math.max(0, currentOffset - pageSize);

            if (currentOffset === 0) {
              throw new Error('Already on first page');
            }

            params.set('_offset', prevOffset.toString());

            // Extract resource type from URL
            const pathMatch = url.pathname.match(/\/([^/]+)$/);
            const resourceType = pathMatch?.[1];

            if (!resourceType) {
              throw new Error('Cannot determine resource type from URL');
            }

            // Convert params back to object
            const searchParams: Record<string, string> = {};
            params.forEach((value, key) => {
              searchParams[key] = value;
            });

            const results = await client.search({
              resourceType,
              searchParams,
            });

            return { data: results as Bundle<Resource> };
          }
        } catch (error: any) {
          console.error('Error fetching previous page:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
    }),

    getFirstPage: builder.mutation<Bundle<Resource>, Bundle<Resource>>({
      queryFn: async (bundle) => {
        try {
          const client = await createFHIRClient();

          // Check if bundle has first link
          const firstLink = bundle.link?.find(
            (link) => link.relation === 'first',
          );

          if (firstLink && firstLink.url) {
            // Parse the first link URL to extract parameters
            const url = new URL(firstLink.url, 'http://dummy.com');
            const pathMatch = url.pathname.match(/\/([^/]+)$/);
            const resourceType = pathMatch?.[1];

            if (!resourceType) {
              throw new Error('Cannot determine resource type from URL');
            }

            const searchParams: Record<string, string> = {};
            const params = new URLSearchParams(url.search);
            params.forEach((value, key) => {
              searchParams[key] = value;
            });

            const results = await client.search({
              resourceType,
              searchParams,
            });

            return { data: results as Bundle<Resource> };
          } else {
            // Fallback: manually construct first page query (offset=0)
            const selfLink = bundle.link?.find(
              (link) => link.relation === 'self',
            );
            if (!selfLink?.url) {
              throw new Error('Cannot paginate: no self link in bundle');
            }

            const url = new URL(selfLink.url, 'http://dummy.com');
            const params = new URLSearchParams(url.search);

            // Set offset to 0 for first page
            params.set('_offset', '0');

            // Extract resource type from URL
            const pathMatch = url.pathname.match(/\/([^/]+)$/);
            const resourceType = pathMatch?.[1];

            if (!resourceType) {
              throw new Error('Cannot determine resource type from URL');
            }

            // Convert params back to object
            const searchParams: Record<string, string> = {};
            params.forEach((value, key) => {
              searchParams[key] = value;
            });

            const results = await client.search({
              resourceType,
              searchParams,
            });

            return { data: results as Bundle<Resource> };
          }
        } catch (error: any) {
          console.error('Error fetching first page:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
    }),

    getLastPage: builder.mutation<Bundle<Resource>, Bundle<Resource>>({
      queryFn: async (bundle) => {
        try {
          const client = await createFHIRClient();

          // Check if bundle has last link
          const lastLink = bundle.link?.find(
            (link) => link.relation === 'last',
          );

          if (lastLink && lastLink.url) {
            // Parse the last link URL to extract parameters
            const url = new URL(lastLink.url, 'http://dummy.com');
            const pathMatch = url.pathname.match(/\/([^/]+)$/);
            const resourceType = pathMatch?.[1];

            if (!resourceType) {
              throw new Error('Cannot determine resource type from URL');
            }

            const searchParams: Record<string, string> = {};
            const params = new URLSearchParams(url.search);
            params.forEach((value, key) => {
              searchParams[key] = value;
            });

            const results = await client.search({
              resourceType,
              searchParams,
            });

            return { data: results as Bundle<Resource> };
          } else {
            // Fallback: manually calculate last page using total
            const selfLink = bundle.link?.find(
              (link) => link.relation === 'self',
            );
            if (!selfLink?.url) {
              throw new Error('Cannot paginate: no self link in bundle');
            }

            const url = new URL(selfLink.url, 'http://dummy.com');
            const params = new URLSearchParams(url.search);

            const pageSize = parseInt(params.get('_count') || '20', 10);
            const total = bundle.total || 0;

            if (total === 0) {
              throw new Error('No results to paginate');
            }

            // Calculate offset for last page
            const lastOffset = Math.max(
              0,
              Math.floor((total - 1) / pageSize) * pageSize,
            );

            params.set('_offset', lastOffset.toString());

            // Extract resource type from URL
            const pathMatch = url.pathname.match(/\/([^/]+)$/);
            const resourceType = pathMatch?.[1];

            if (!resourceType) {
              throw new Error('Cannot determine resource type from URL');
            }

            // Convert params back to object
            const searchParams: Record<string, string> = {};
            params.forEach((value, key) => {
              searchParams[key] = value;
            });

            const results = await client.search({
              resourceType,
              searchParams,
            });

            return { data: results as Bundle<Resource> };
          }
        } catch (error: any) {
          console.error('Error fetching last page:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
    }),

    goToPage: builder.mutation<
      Bundle<Resource>,
      { bundle: Bundle<Resource>; pageNumber: number }
    >({
      queryFn: async ({ bundle, pageNumber }) => {
        try {
          const client = await createFHIRClient();

          // Validate page number
          if (pageNumber < 1) {
            throw new Error('Page number must be at least 1');
          }

          const selfLink = bundle.link?.find(
            (link) => link.relation === 'self',
          );
          if (!selfLink?.url) {
            throw new Error('Cannot paginate: no self link in bundle');
          }

          const url = new URL(selfLink.url, 'http://dummy.com');
          const params = new URLSearchParams(url.search);

          const pageSize = parseInt(params.get('_count') || '20', 10);
          const total = bundle.total || 0;

          // Calculate offset for requested page (pageNumber is 1-indexed)
          const targetOffset = (pageNumber - 1) * pageSize;

          // Validate that the page exists
          if (targetOffset >= total) {
            throw new Error(`Page ${pageNumber} does not exist`);
          }

          params.set('_offset', targetOffset.toString());

          // Extract resource type from URL
          const pathMatch = url.pathname.match(/\/([^/]+)$/);
          const resourceType = pathMatch?.[1];

          if (!resourceType) {
            throw new Error('Cannot determine resource type from URL');
          }

          // Convert params back to object
          const searchParams: Record<string, string> = {};
          params.forEach((value, key) => {
            searchParams[key] = value;
          });

          const results = await client.search({
            resourceType,
            searchParams,
          });

          return { data: results as Bundle<Resource> };
        } catch (error: any) {
          console.error('Error going to page:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
    }),

    createResource: builder.mutation<
      Resource,
      { resourceType: string; resource: Resource }
    >({
      queryFn: async ({ resourceType, resource }) => {
        try {
          const client = await createFHIRClient();
          const result = await client.create({
            resourceType,
            body: resource,
          });
          return { data: result as Resource };
        } catch (error: any) {
          console.error('Error creating resource:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      invalidatesTags: (_result, _error, { resourceType }) => {
        const tagType = resourceType as
          | 'Patient'
          | 'Encounter'
          | 'CarePlan'
          | 'Observation'
          | 'MedicationRequest';
        return [tagType];
      },
    }),

    updateResource: builder.mutation<
      Resource,
      { resourceType: string; id: string; resource: Resource }
    >({
      queryFn: async ({ resourceType, id, resource }) => {
        try {
          const client = await createFHIRClient();
          const result = await client.update({
            resourceType,
            id,
            body: resource,
          });
          return { data: result as Resource };
        } catch (error: any) {
          console.error('Error updating resource:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      invalidatesTags: (_result, _error, { resourceType, id }) => {
        const tagType = resourceType as
          | 'Patient'
          | 'Encounter'
          | 'CarePlan'
          | 'Observation'
          | 'MedicationRequest';
        return [{ type: tagType, id }, tagType];
      },
    }),

    transitionEncounter: builder.mutation<
      Resource,
      { id: string; actionId: string; actorRole: string }
    >({
      queryFn: async ({ id, actionId, actorRole }) => {
        try {
          const client = await createFHIRClient();
          const workflowBundle = (await client.search({
            resourceType: 'WorkflowInstance',
            searchParams: {
              status: 'active',
              'subject-reference': `Encounter/${id}`,
            },
          })) as Bundle<Resource>;
          const workflowInstance = workflowBundle.entry
            ?.map((entry) => entry.resource)
            .find(
              (resource) =>
                resource?.resourceType === 'WorkflowInstance' && resource.id,
            );
          if (!workflowInstance?.id) {
            throw new Error(
              `No active workflow instance found for Encounter/${id}`,
            );
          }
          const result = await client.operation({
            resourceType: 'WorkflowInstance',
            id: workflowInstance.id,
            name: '$transition',
            input: {
              resourceType: 'Parameters',
              parameter: [
                { name: 'actionId', valueString: actionId },
                { name: 'actorRole', valueString: actorRole },
              ],
            },
          });
          return { data: result as Resource };
        } catch (error: any) {
          console.error('Error transitioning encounter:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Encounter', id },
        'Encounter',
      ],
    }),

    deleteResource: builder.mutation<
      void,
      { resourceType: string; id: string }
    >({
      queryFn: async ({ resourceType, id }) => {
        try {
          const client = await createFHIRClient();
          await client.delete({
            resourceType,
            id,
          });
          return { data: undefined };
        } catch (error: any) {
          console.error('Error deleting resource:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      invalidatesTags: (_result, _error, { resourceType, id }) => {
        const tagType = resourceType as
          | 'Patient'
          | 'CarePlan'
          | 'Observation'
          | 'MedicationRequest';
        return [{ type: tagType, id }, tagType];
      },
    }),

    getResourceById: builder.query<
      Resource,
      { resourceType: string; id: string; summary?: boolean }
    >({
      queryFn: async ({ resourceType, id, summary }) => {
        try {
          const client = await createFHIRClient();
          const resource = summary
            ? await client.request(
                `${encodeURIComponent(resourceType)}/${encodeURIComponent(id)}?_summary=true`,
              )
            : await client.read({
                resourceType,
                id,
              });
          return { data: resource as Resource };
        } catch (error: any) {
          console.error('Error fetching resource by ID:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, { resourceType, id }) => [
        { type: resourceType as any, id },
      ],
    }),

    getPractitioners: builder.query<
      Bundle<Resource>,
      { searchParams?: Record<string, string> }
    >({
      queryFn: async ({
        searchParams = { _count: '100', _sort: 'family' },
      }) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType: 'Practitioner',
            searchParams,
          });
          return { data: results as Bundle<Resource> };
        } catch (error: any) {
          console.error('Error fetching practitioners:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: ['Practitioner'],
    }),

    getOrganizations: builder.query<
      Bundle<Resource>,
      { searchParams?: Record<string, string> }
    >({
      queryFn: async ({ searchParams = { _count: '100', _sort: 'name' } }) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType: 'Organization',
            searchParams,
          });
          return { data: results as Bundle<Resource> };
        } catch (error: any) {
          console.error('Error fetching organizations:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: ['Organization'],
    }),

    getConditions: builder.query<
      Bundle<Resource>,
      { patientId: string; searchParams?: Record<string, string> }
    >({
      queryFn: async ({ patientId, searchParams = { _count: '100' } }) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType: 'Condition',
            searchParams: {
              patient: patientId,
              ...searchParams,
            },
          });
          return { data: results as Bundle<Resource> };
        } catch (error: any) {
          console.error('Error fetching conditions:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, { patientId }) => [
        { type: 'Condition', id: patientId },
      ],
    }),

    getPractitionerById: builder.query<Resource, string>({
      queryFn: async (id) => {
        try {
          const client = await createFHIRClient();
          const resource = await client.read({
            resourceType: 'Practitioner',
            id,
          });
          return { data: resource as Resource };
        } catch (error: any) {
          console.error('Error fetching practitioner by ID:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, id) => [{ type: 'Practitioner', id }],
    }),

    getLocations: builder.query<
      Bundle<Resource>,
      { searchParams?: Record<string, string> }
    >({
      queryFn: async ({ searchParams = { _count: '100', _sort: 'name' } }) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType: 'Location',
            searchParams,
          });
          return { data: results as Bundle<Resource> };
        } catch (error: any) {
          console.error('Error fetching locations:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: ['Location'],
    }),

    createPatient: builder.mutation<Patient, Patient>({
      queryFn: async (patient) => {
        try {
          const client = await createFHIRClient();
          const result = await client.create({
            resourceType: 'Patient',
            body: patient,
          });
          return { data: result as Patient };
        } catch (error: any) {
          console.error('Error creating patient:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      invalidatesTags: ['Patient'],
    }),

    searchByEncounter: builder.query<
      Bundle<Resource>,
      { resourceType: string; encounterId: string }
    >({
      queryFn: async ({ resourceType, encounterId }) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType,
            searchParams: { encounter: encounterId, _count: '100' },
          });
          return { data: results as Bundle<Resource> };
        } catch (error: any) {
          console.error(`Error searching ${resourceType} by encounter:`, error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, { resourceType, encounterId }) => [
        { type: resourceType as any, id: encounterId },
      ],
    }),

    searchByPatient: builder.query<
      Bundle<Resource>,
      {
        resourceType: string;
        patientId: string;
        extraParams?: Record<string, string>;
        customHeaders?: Record<string, string>;
      }
    >({
      queryFn: async ({
        resourceType,
        patientId,
        extraParams,
        customHeaders,
      }) => {
        try {
          const client = await createFHIRClient();
          // Merge custom headers with default client headers
          if (customHeaders) {
            Object.assign(client.customHeaders || {}, customHeaders);
          }
          const results = await client.search({
            resourceType,
            searchParams: {
              _count: '100',
              ...extraParams,
              subject: `Patient/${patientId}`,
            },
          });
          return { data: results as Bundle<Resource> };
        } catch (error: any) {
          console.error(`Error searching ${resourceType} by patient:`, error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (
        _result,
        _error,
        { resourceType, patientId, extraParams, customHeaders },
      ) => [
        {
          type: resourceType as any,
          id: `${patientId}:${JSON.stringify(extraParams ?? {})}:${JSON.stringify(customHeaders ?? {})}`,
        },
      ],
    }),

    getObservationsByIds: builder.query<Bundle<Resource>, string[]>({
      queryFn: async (ids) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType: 'Observation',
            searchParams: {
              _id: ids.join(','),
              _count: String(ids.length + 10),
            },
          });
          return { data: results as Bundle<Resource> };
        } catch (error: any) {
          console.error('Error fetching observations by IDs:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, ids) =>
        ids.map((id) => ({ type: 'Observation' as const, id })),
    }),

    getTodayEncounters: builder.query<
      Bundle<Resource>,
      { from: string; to: string } | void
    >({
      queryFn: async (range) => {
        try {
          const client = await createFHIRClient();
          const today = new Date().toISOString().split('T')[0];
          const from = (range as { from: string; to: string })?.from ?? today;
          const to = (range as { from: string; to: string })?.to ?? today;
          const dateParam = [`ge${from}`, `le${to}T23:59:59`];
          const results = await client.search({
            resourceType: 'Encounter',
            searchParams: {
              date: dateParam,
              _count: '200',
              _sort: '-date',
              _include: 'Encounter:subject',
            },
          });
          return { data: results as Bundle<Resource> };
        } catch (error: any) {
          console.error('Error fetching today encounters:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: ['Encounter'],
    }),

    searchChildEncounters: builder.query<Bundle<Resource>, string>({
      queryFn: async (encounterId) => {
        try {
          const client = await createFHIRClient();
          const results = await client.search({
            resourceType: 'Encounter',
            searchParams: { 'part-of': encounterId, _count: '20' },
          });
          return { data: results as Bundle<Resource> };
        } catch (error: any) {
          console.error('Error searching child encounters:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      providesTags: (_result, _error, encounterId) => [
        { type: 'Encounter', id: `partof-${encounterId}` },
      ],
    }),

    updatePatient: builder.mutation<Patient, Patient>({
      queryFn: async (patient) => {
        try {
          if (!patient.id) {
            throw new Error('Patient ID is required for updates');
          }

          const client = await createFHIRClient();
          const result = await client.update({
            resourceType: 'Patient',
            id: patient.id,
            body: patient,
          });
          return { data: result as Patient };
        } catch (error: any) {
          console.error('Error updating patient:', error);
          return {
            error: {
              status: error.response?.status || 'FETCH_ERROR',
              data: error.response?.data || null,
              error: `HTTP ${error.response?.status || 'ERROR'}: ${
                error.message || 'Unknown error'
              }`,
            },
          };
        }
      },
      invalidatesTags: (_result, _error, patient) => [
        { type: 'Patient', id: patient.id },
      ],
    }),
  }),
});

export const {
  useGetPatientQuery,
  useSearchPatientsQuery,
  useGetCarePlansQuery,
  useGetObservationsQuery,
  useGetEncountersQuery,
  useGetMedicationsQuery,
  useGetNextPageMutation,
  useGetPreviousPageMutation,
  useGetFirstPageMutation,
  useGetLastPageMutation,
  useGoToPageMutation,
  useCreateResourceMutation,
  useUpdateResourceMutation,
  useTransitionEncounterMutation,
  useDeleteResourceMutation,
  useGetResourceByIdQuery,
  useLazyGetResourceByIdQuery,
  useCreatePatientMutation,
  useUpdatePatientMutation,
  useGetPractitionersQuery,
  useGetOrganizationsQuery,
  useGetConditionsQuery,
  useGetPractitionerByIdQuery,
  useGetLocationsQuery,
  useSearchByEncounterQuery,
  useSearchByPatientQuery,
  useLazySearchByPatientQuery,
  useSearchChildEncountersQuery,
  useGetTodayEncountersQuery,
  useGetObservationsByIdsQuery,
} = fhirApi;
