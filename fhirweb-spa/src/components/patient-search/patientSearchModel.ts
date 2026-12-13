import { Bundle, Patient as FHIRPatient } from 'fhir/r5';

export interface PatientResult {
  id: string;
  name: string;
  gender: string;
  birthDate: string;
  identifier: string;
  address?: string;
  contactNumber?: string;
  nextOfKin?: {
    name: string;
    relationship: string;
    phone?: string;
  };
}

export const mapPatientBundleToResults = (
  currentBundle?: Bundle<FHIRPatient>,
): PatientResult[] => {
  if (!currentBundle?.entry) return [];

  return currentBundle.entry
    .filter(
      (entry) => entry.resource && entry.resource.resourceType === 'Patient',
    )
    .map((entry) => {
      const patient = entry.resource as FHIRPatient;
      const nameObj = patient.name?.[0];
      const fullName =
        nameObj?.text ||
        (nameObj
          ? [
              nameObj.prefix?.join(' '),
              nameObj.given?.join(' '),
              nameObj.family,
            ]
              .filter(Boolean)
              .join(' ')
          : 'Unknown Name');

      const primaryIdentifier = patient.identifier?.[0]?.value || 'Unknown';
      const addressObj = patient.address?.[0];
      const address = addressObj
        ? [
            addressObj.line?.join(', '),
            addressObj.city,
            addressObj.state,
            addressObj.postalCode,
            addressObj.country,
          ]
            .filter(Boolean)
            .join(', ')
        : undefined;
      const contactNumber = patient.telecom?.find(
        (telecom) => telecom.system === 'phone',
      )?.value;
      const nokEntry = patient.contact?.[0];
      const nextOfKin = nokEntry
        ? {
            name: nokEntry.name?.text || 'Unknown',
            relationship:
              nokEntry.relationship?.[0]?.coding?.[0]?.display ||
              nokEntry.relationship?.[0]?.text ||
              'Relative',
            phone: nokEntry.telecom?.find(
              (telecom) => telecom.system === 'phone',
            )?.value,
          }
        : undefined;

      return {
        id: patient.id || '',
        name: fullName,
        gender: patient.gender || 'unknown',
        birthDate: patient.birthDate || 'unknown',
        identifier: primaryIdentifier,
        address,
        contactNumber,
        nextOfKin,
      };
    });
};
