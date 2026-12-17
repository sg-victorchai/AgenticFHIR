import { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Patient } from 'fhir/r5';
import { RootState } from '../../store';
import {
  createRecentPatientScope,
  rememberRecentPatient,
} from '../../utils/recentPatients';

export function useClinicianRecordsNavigation({
  enabled,
  patientId,
  patient,
  openConversation,
}: {
  enabled: boolean;
  patientId?: string;
  patient?: Patient;
  openConversation: () => Promise<void>;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const recentPatientScope = createRecentPatientScope(userId);
  const requested = useRef(
    new URLSearchParams(location.search).get('consult') === '1',
  );

  useEffect(() => {
    if (!enabled || !patient?.id) return;
    rememberRecentPatient(patient.id, recentPatientScope);
  }, [enabled, patient?.id, recentPatientScope]);

  useEffect(() => {
    if (!requested.current || !enabled || !patientId) return;
    requested.current = false;
    void openConversation();
    navigate(
      { pathname: location.pathname, search: '' },
      { replace: true, state: location.state },
    );
  }, [enabled, patientId]);
}
