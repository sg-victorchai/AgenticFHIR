import PatientRecordsWorkspace from './PatientRecordsPage';
import { PatientRecordsConfig } from '../components/patient-records/PatientRecordsConfig';

const config: PatientRecordsConfig = {
  agent: {
    personaId: 'clinician-digital-twin',
    audience: 'clinician',
    missionTimeoutMs: 300000,
  },
  canConsult: true,
  canUploadReview: true,
  returnTo: '/queue',
};

export default function ClinicianPatientRecordsPage() {
  return <PatientRecordsWorkspace config={config} />;
}
