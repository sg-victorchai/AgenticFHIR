import type { Observation, Resource } from 'fhir/r5';

export interface AddFormProps {
  patientId: string;
  patientName: string;
  encounterId: string;
  createResource: (arg: {
    resourceType: string;
    resource: Resource;
  }) => Promise<any>;
  isSaving: boolean;
  onDone?: () => void;
}

// ─── UpdateVitalsForm ─────────────────────────────────────────────────────────

export interface UpdateVitalsFormProps {
  existingVitals: Observation[];
  patientId: string;
  patientName: string;
  encounterId: string;
  createResource: (arg: {
    resourceType: string;
    resource: Resource;
  }) => Promise<any>;
  updateResource: (arg: {
    resourceType: string;
    id: string;
    resource: Resource;
  }) => Promise<any>;
  isSaving: boolean;
  onDone?: () => void;
}

