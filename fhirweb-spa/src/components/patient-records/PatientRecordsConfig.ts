import { AgentEndpointConfig } from '../../types/agent';

export interface PatientRecordsConfig {
  agent: Pick<
    AgentEndpointConfig,
    'personaId' | 'audience' | 'missionTimeoutMs'
  >;
  canConsult: boolean;
  canUploadReview: boolean;
  returnTo: '/queue' | '/patient-portal';
}
