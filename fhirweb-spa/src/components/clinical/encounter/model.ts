import type { Encounter } from 'fhir/r5';

// Interface for form group structure
export interface FormGroup {
  id: string;
  title: string;
  elements: string[];
  description?: string;
}

// Interface for reference options
export interface ReferenceOption {
  reference: string;
  display: string;
}

// Interface for coding options
export interface CodingOption {
  system: string;
  code: string;
  display: string;
}

// Common participant type coding options
export const PARTICIPANT_TYPE_OPTIONS: CodingOption[] = [
  {
    system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
    code: 'PPRF',
    display: 'Primary Performer',
  },
  {
    system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
    code: 'SPRF',
    display: 'Secondary Performer',
  },
  {
    system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
    code: 'ATND',
    display: 'Attender',
  },
  {
    system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
    code: 'CON',
    display: 'Consultant',
  },
  {
    system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
    code: 'REF',
    display: 'Referrer',
  },
  {
    system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
    code: 'ADM',
    display: 'Admitter',
  },
  {
    system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
    code: 'DIS',
    display: 'Discharger',
  },
  {
    system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
    code: 'CALLBCK',
    display: 'Callback Contact',
  },
];

// Common reason code options for CodeableConcept
export const REASON_CODE_OPTIONS: CodingOption[] = [
  {
    system: 'http://terminology.hl7.org/CodeSystem/reason-medication-given',
    code: 'a',
    display: 'For procedure',
  },
  {
    system: 'http://terminology.hl7.org/CodeSystem/reason-medication-given',
    code: 'b',
    display: 'For clinical assessment',
  },
  {
    system: 'http://snomed.info/sct',
    code: '410429000',
    display: 'Cardiac Arrest',
  },
  {
    system: 'http://snomed.info/sct',
    code: '418138009',
    display: 'Annual check-up',
  },
  {
    system: 'http://snomed.info/sct',
    code: '185345009',
    display: 'Follow-up encounter',
  },
  {
    system: 'http://snomed.info/sct',
    code: '270427003',
    display: 'Patient-initiated encounter',
  },
  {
    system: 'http://snomed.info/sct',
    code: '11429006',
    display: 'Consultation',
  },
  {
    system: 'http://snomed.info/sct',
    code: '183460006',
    display: 'Telephone encounter',
  },
];

// Location form options

// Identifier system options

// Re-admission options

// Discharge disposition options

// Interface for encounter location to enforce required 'location' property
export interface EncounterLocation {
  status?: 'planned' | 'active' | 'reserved' | 'completed';
  location: {
    reference?: string;
    display: string;
  };
  form?: {
    coding?: Array<{
      system?: string;
      code?: string;
      display?: string;
    }>;
    text?: string;
  };
  period?: {
    start?: string;
    end?: string;
  };
}

export interface CustomEncounter extends Omit<Encounter, 'diagnosis' | 'reason'> {
  participant?: Array<{
    type?: Array<{
      coding?: Array<{
        system?: string;
        code?: string;
        display?: string;
      }>;
      text?: string;
    }>;
    period?: {
      start?: string;
      end?: string;
    };
    actor?: {
      reference?: string;
      display?: string;
    };
  }>;
  diagnosis?: Array<{
    condition: {
      reference: string;
      display: string;
    };
    use: {
      coding: Array<{
        system?: string;
        code: string;
        display?: string;
      }>;
    };
  }>;
  reason?: Array<{
    use?: {
      coding?: Array<{
        system?: string;
        code?: string;
        display?: string;
      }>;
    };
    value?: {
      concept?: {
        text?: string;
        coding?: Array<{
          system?: string;
          code?: string;
          display?: string;
        }>;
      };
      reference?: {
        reference?: string;
        display?: string;
      };
    };
  }>;
  admission?: {
    preAdmissionIdentifier?: {
      value?: string;
      system?: string;
    };
    origin?: {
      reference?: string;
      display?: string;
    };
    admitSource?: {
      coding: Array<{
        system?: string;
        code?: string;
        display?: string;
      }>;
    };
    reAdmission?: {
      coding: Array<{
        system?: string;
        code?: string;
        display?: string;
      }>;
    };
    destination?: {
      reference?: string;
      display?: string;
    };
    dischargeDisposition?: {
      coding: Array<{
        system?: string;
        code?: string;
        display?: string;
      }>;
    };
  };
  location?: EncounterLocation[];
  actualPeriod?: {
    start?: string;
    end?: string;
  };
}

