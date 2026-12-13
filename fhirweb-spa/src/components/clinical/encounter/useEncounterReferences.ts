import type { Practitioner } from 'fhir/r5';
import { useEffect, useState } from 'react';
import { useGetConditionsQuery, useGetLocationsQuery, useGetOrganizationsQuery, useGetPractitionerByIdQuery, useGetPractitionersQuery } from '../../../services/fhir/client';
import type { CustomEncounter, ReferenceOption } from './model';

export function useEncounterReferences(patientId: string | undefined, participant: CustomEncounter['participant']) {
  const formData = { participant };
  // State for reference options
  const [organizationOptions, setOrganizationOptions] = useState<
    ReferenceOption[]
  >([]);
  const [conditionOptions, setConditionOptions] = useState<ReferenceOption[]>(
    [],
  );
  const [practitionerOptions, setPractitionerOptions] = useState<
    ReferenceOption[]
  >([]);
  const [, setLocationOptions] = useState<ReferenceOption[]>([]);

  // Fetch reference data using RTK Query
  const { data: practitionersData } = useGetPractitionersQuery(
    { searchParams: { _count: '100', _sort: 'family' } },
    { skip: !patientId },
  );

  const { data: organizationsData } = useGetOrganizationsQuery(
    { searchParams: { _count: '100', _sort: 'name' } },
    { skip: !patientId },
  );

  const { data: conditionsData } = useGetConditionsQuery(
    { patientId: patientId || '' },
    { skip: !patientId },
  );

  const { data: locationsData } = useGetLocationsQuery(
    { searchParams: { _count: '100', _sort: 'name' } },
    { skip: !patientId },
  );

  // Fetch reference data from RTK Query hooks
  useEffect(() => {
    // Process organization data
    if (organizationsData?.entry) {
      setOrganizationOptions(
        organizationsData.entry.map((entry: any) => ({
          reference: `Organization/${entry.resource.id}`,
          display: entry.resource.name || 'Unknown Organization',
        })),
      );
    }

    // Process condition data
    if (conditionsData?.entry) {
      setConditionOptions(
        conditionsData.entry.map((entry: any) => ({
          reference: `Condition/${entry.resource.id}`,
          display:
            entry.resource.code?.coding?.[0]?.display ||
            entry.resource.code?.text ||
            'Unnamed Condition',
        })),
      );
    }

    // Process practitioner data
    if (practitionersData?.entry) {
      setPractitionerOptions(
        practitionersData.entry.map((entry: any) => ({
          reference: `Practitioner/${entry.resource.id}`,
          display: entry.resource.name?.[0]?.family
            ? `${entry.resource.name[0].given?.[0] || ''} ${entry.resource.name[0].family
            }`
            : 'Unknown Practitioner',
        })),
      );
    }

    // Process location data
    if (locationsData?.entry) {
      setLocationOptions(
        locationsData.entry.map((entry: any) => ({
          reference: `Location/${entry.resource.id}`,
          display:
            entry.resource.name ||
            entry.resource.description ||
            'Unnamed Location',
        })),
      );
    }
  }, [organizationsData, conditionsData, practitionersData, locationsData]);

  // State to track missing practitioner IDs
  const [missingPractitionerIds, setMissingPractitionerIds] = useState<
    string[]
  >([]);

  // Fetch individual practitioners by ID
  const { data: practitionerData } = useGetPractitionerByIdQuery(
    missingPractitionerIds[0] || '',
    { skip: !missingPractitionerIds.length },
  );

  // Process individual practitioner data when it's available
  useEffect(() => {
    if (practitionerData && missingPractitionerIds.length > 0) {
      const id = missingPractitionerIds[0];
      const practitioner = practitionerData as Practitioner;
      const display = practitioner.name?.[0]?.family
        ? `${practitioner.name[0].given?.[0] || ''} ${practitioner.name[0].family
        }`
        : 'Unknown Practitioner';

      // Add to practitioner options
      setPractitionerOptions((prev) => {
        if (!prev.some((p) => p.reference === `Practitioner/${id}`)) {
          return [
            ...prev,
            {
              reference: `Practitioner/${id}`,
              display: display,
            },
          ];
        }
        return prev;
      });

      // Remove the ID we just processed
      setMissingPractitionerIds((prev) => prev.slice(1));

      console.log(`Added missing practitioner: ${display}`);
    }
  }, [practitionerData, missingPractitionerIds]);

  // Identify missing practitioners that need to be fetched
  useEffect(() => {
    if (formData.participant && formData.participant.length > 0) {
      // Check if we need to update actors that don't match any options
      const needsUpdate = formData.participant.some(
        (p) =>
          p.actor?.reference &&
          !practitionerOptions.some((o) => o.reference === p.actor?.reference),
      );

      if (needsUpdate) {
        // Extract practitioner IDs from references
        const missingRefs =
          formData.participant
            ?.filter(
              (p) =>
                p.actor?.reference &&
                !practitionerOptions.some(
                  (o) => o.reference === p.actor?.reference,
                ),
            )
            ?.map((p) => p.actor?.reference || '')
            .filter((ref) => ref.startsWith('Practitioner/'))
            .map((ref) => ref.replace('Practitioner/', '')) || [];

        if (missingRefs.length === 0) return;

        console.log('Missing practitioners found:', missingRefs);

        // Set the IDs to be fetched one by one
        setMissingPractitionerIds((prev) => {
          // Only add IDs that aren't already in the queue
          const newIds = missingRefs.filter((id) => !prev.includes(id));
          return [...prev, ...newIds];
        });
      }
    }
  }, [formData.participant, practitionerOptions]);

  // Add debug logging to track actor references
  useEffect(() => {
    if (formData.participant && formData.participant.length > 0) {
      console.log(
        'Current participant actors:',
        formData.participant.map((p) => p.actor?.reference),
      );
      console.log(
        'Available practitioner options:',
        practitionerOptions.map((p) => p.reference),
      );

      // Check if all options are loaded
      const allReferencesFound = formData.participant.every(
        (p) =>
          !p.actor?.reference ||
          practitionerOptions.some(
            (option) => option.reference === p.actor?.reference,
          ),
      );

      console.log('All references found:', allReferencesFound);
    }
  }, [formData.participant, practitionerOptions]);

  return { organizationOptions, conditionOptions, practitionerOptions };
}
