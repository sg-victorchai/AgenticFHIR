import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { useAssignedRoles } from '../hooks/useAssignedRoles';
import ClinicianPatientRecordsPage from './ClinicianPatientRecordsPage';
import PatientSelfRecordsPage from './PatientSelfRecordsPage';

export default function PatientRecordsRoleRoute() {
  const selectedRole = useSelector((state: RootState) => state.ui.role);
  const { roles, loading } = useAssignedRoles();
  if (loading) return <p role="status">Checking patient-record access…</p>;

  const isClinician = roles.includes('clinician');
  const isPatient = roles.includes('patient');
  if (isClinician && isPatient)
    return selectedRole === 'patient' ? (
      <PatientSelfRecordsPage />
    ) : selectedRole === 'clinician' ? (
      <ClinicianPatientRecordsPage />
    ) : (
      <Navigate to="/" replace />
    );
  if (isClinician) return <ClinicianPatientRecordsPage />;
  if (isPatient) return <PatientSelfRecordsPage />;
  return <Navigate to="/" replace />;
}
