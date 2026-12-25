import { ready } from 'fhirclient/browser';
import { Client } from 'fhir-kit-client';

const readStored = (key: string): any => {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

// Check if we're in a SMART context. This only decides which client and screens
// to use; the FHIR server is what authorizes requests.
export const isSMARTContext = (): boolean => {
  // The first-party OIDC callback also contains `state`; it is not a SMART
  // launch and must be handled by AuthCallbackPage instead.
  if (window.location.pathname.endsWith('/callback')) {
    return false;
  }
  // fhirclient stores each launch under its `state` value, and records the
  // active one in SMART_KEY. A `state` parameter alone proves nothing.
  const urlState = new URLSearchParams(window.location.search).get('state');
  const key = urlState ?? readStored('SMART_KEY');
  const launch = typeof key === 'string' ? readStored(key) : null;
  if (!launch?.serverUrl) return false;
  // On the way back from the EHR there is no token yet.
  return Boolean(urlState || launch.tokenResponse?.access_token);
};

// Get the SMART client instance
export const getSMARTClient = async () => {
  try {
    const client = await ready();
    return client;
  } catch (error) {
    console.error('Error initializing SMART client:', error);
    throw error;
  }
};

// Create a fhir-kit-client instance using SMART credentials
export const createAuthenticatedFHIRClient = async (): Promise<Client> => {
  const smartClient = await getSMARTClient();
  const accessToken = smartClient.state.tokenResponse?.access_token;
  return new Client({
    baseUrl: smartClient.state.serverUrl,
    customHeaders: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
};

// Get patient context from SMART launch
export const getPatientContext = async () => {
  const client = await getSMARTClient();
  const patientId = client.patient.id;
  const patient = await client.patient.read();
  return { patientId, patient };
};
