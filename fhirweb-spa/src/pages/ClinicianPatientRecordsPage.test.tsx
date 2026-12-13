import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ClinicianPatientRecordsPage from './ClinicianPatientRecordsPage';
import { PatientRecordsConfig } from '../components/patient-records/PatientRecordsConfig';

vi.mock('./PatientRecordsPage', () => ({
  default: ({ config }: { config: PatientRecordsConfig }) => (
    <p>
      {config.agent.personaId} {config.agent.audience} consult:
      {String(config.canConsult)} review:{String(config.canUploadReview)}{' '}
      timeout:{config.agent.missionTimeoutMs} return:{config.returnTo}
    </p>
  ),
}));

describe('ClinicianPatientRecordsPage', () => {
  it('owns clinician persona, consultation and review configuration', () => {
    render(<ClinicianPatientRecordsPage />);
    expect(screen.getByText(/clinician-digital-twin/)).toHaveTextContent(
      'clinician-digital-twin clinician consult:true review:true timeout:300000 return:/queue',
    );
  });
});
