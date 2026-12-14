import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import PatientRecordsWorkspace from './PatientRecordsPage';
import { getOidcUser, getOwnPatientFhirId } from '../services/auth/oidc';
import { PatientRecordsConfig } from '../components/patient-records/PatientRecordsConfig';

const config: PatientRecordsConfig = {
  agent: { personaId: 'digital-twin', audience: 'patient' },
  canConsult: false,
  canUploadReview: true,
  returnTo: '/patient-portal',
};

export default function PatientSelfRecordsPage() {
  const { id: routePatientId } = useParams<{ id: string }>();
  const [identity, setIdentity] = useState<'loading' | 'allowed' | 'denied'>(
    'loading',
  );

  useEffect(() => {
    let active = true;
    void getOidcUser()
      .then((user) => {
        const ownPatientId =
          getOwnPatientFhirId(user) || sessionStorage.getItem('smartPatientId');
        if (!active) return;
        setIdentity(
          ownPatientId && routePatientId === ownPatientId
            ? 'allowed'
            : 'denied',
        );
      })
      .catch(() => {
        if (active) setIdentity('denied');
      });
    return () => {
      active = false;
    };
  }, [routePatientId]);

  if (identity === 'loading')
    return <p role="status">Verifying patient identity…</p>;
  if (identity === 'denied')
    return <p role="alert">You can only view your own patient record.</p>;
  return <PatientRecordsWorkspace config={config} />;
}
