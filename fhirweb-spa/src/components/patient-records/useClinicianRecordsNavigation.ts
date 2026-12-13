import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Patient } from 'fhir/r5';
import { rememberRecentPatient } from '../../utils/recentPatients';

export function useClinicianRecordsNavigation({
  enabled,
  patientId,
  patient,
  patientName,
  openConversation,
}: {
  enabled: boolean;
  patientId?: string;
  patient?: Patient;
  patientName: string;
  openConversation: () => Promise<void>;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const requested = useRef(
    new URLSearchParams(location.search).get('consult') === '1',
  );

  useEffect(() => {
    if (!enabled || !patient?.id) return;
    rememberRecentPatient({
      id: patient.id,
      name: patientName,
      mrn: patient.identifier?.[0]?.value,
    });
  }, [enabled, patient?.id, patientName]);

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
