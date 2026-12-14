import { Patient } from 'fhir/r5';

export interface PatientOutletContext {
  patient: Patient | null;
  patientId: string;
}
