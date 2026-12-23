import React, { useEffect, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { EncounterEditSection } from '../../components/clinical/encounter/EncounterEditSection';
import { EncounterViewSection } from '../../components/clinical/encounter/EncounterViewSection';
import type {
  CustomEncounter,
  FormGroup,
  ReferenceOption,
} from '../../components/clinical/encounter/model';
import { useEncounterReferences } from '../../components/clinical/encounter/useEncounterReferences';
import ConfirmationDialog from '../../components/common/ConfirmationDialog';
import {
  useCreateResourceMutation,
  useDeleteResourceMutation,
  useGetResourceByIdQuery,
  useUpdateResourceMutation,
} from '../../services/fhir/client';
import { getOperationOutcomeMessage } from '../../utils/fhirError';
import { getPatientDisplayName } from '../../utils/patientDisplayName';
import { PatientOutletContext } from '../../types/patientOutletContext';

const EncounterCrudPage: React.FC = () => {
  const { id: patientId, resourceId } = useParams<{
    id: string;
    resourceId?: string;
  }>();
  const { patient } = useOutletContext<PatientOutletContext>();
  const navigate = useNavigate();

  // State to control view/edit mode - new records start in edit mode, existing in view mode
  const [isEditMode, setIsEditMode] = useState<boolean>(!resourceId);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [isDeletePending, setIsDeletePending] = useState(false);

  // State for form groups - using the required 6 groups for Encounter
  const [formGroups] = useState<FormGroup[]>([
    {
      id: 'overview',
      title: 'Overview',
      elements: [
        'status',
        'class',
        'type',
        'subject',
        'actualPeriod',
        'serviceProvider',
      ],
      description: 'Basic information about the encounter',
    },
    {
      id: 'diagnosis',
      title: 'Diagnosis',
      elements: ['diagnosis'],
      description: 'Diagnoses relevant to this encounter',
    },
    {
      id: 'participant',
      title: 'Participant',
      elements: ['participant'],
      description: 'Healthcare providers involved in the encounter',
    },
    {
      id: 'reason',
      title: 'Reason',
      elements: ['reason'],
      description: 'Reason for the encounter',
    },
    {
      id: 'location',
      title: 'Location',
      elements: ['location'],
      description: 'Where the encounter took place',
    },
    {
      id: 'admission',
      title: 'Admission',
      elements: ['admission'],
      description: 'Details about the admission to a healthcare service',
    },
  ]);

  // State for form
  const [formData, setFormData] = useState<CustomEncounter>({
    resourceType: 'Encounter',
    status: 'planned',
    class: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
            code: 'AMB',
            display: 'Ambulatory',
          },
        ],
      },
    ],
    subject: {
      reference: `Patient/${patientId}`,
      display: getPatientDisplayName(patient),
    },
    actualPeriod: {
      start: new Date().toISOString(),
      end: undefined,
    },
    type: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/encounter-type',
            code: '',
            display: '',
          },
        ],
        text: '',
      },
    ],
  });

  const { organizationOptions, conditionOptions, practitionerOptions } =
    useEncounterReferences(patientId, formData.participant);

  // State for showing error message
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Fetch existing resource if editing
  const { data: existingResource, isLoading: isLoadingResource } =
    useGetResourceByIdQuery(
      { resourceType: 'Encounter', id: resourceId || '' },
      { skip: !resourceId || isDeletePending },
    );

  // Mutations
  const [createResource, { isLoading: isCreating }] =
    useCreateResourceMutation();
  const [updateResource, { isLoading: isUpdating }] =
    useUpdateResourceMutation();
  const [deleteResource, { isLoading: isDeleting }] =
    useDeleteResourceMutation();

  // Load existing data if editing
  useEffect(() => {
    if (existingResource) {
      const encounter = existingResource as unknown as CustomEncounter;
      setFormData(encounter);
    }
  }, [existingResource]);

  // Form change handler
  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >,
  ) => {
    const { name, value } = e.target;

    if (name === 'type.text') {
      setFormData((prev) => ({
        ...prev,
        type: [
          {
            ...prev.type?.[0],
            text: value,
            coding: [
              {
                ...prev.type?.[0]?.coding?.[0],
                display: value,
              },
            ],
          },
        ],
      }));
    } else if (name === 'type.coding.0.code') {
      setFormData((prev) => ({
        ...prev,
        type: [
          {
            ...prev.type?.[0],
            coding: [
              {
                ...prev.type?.[0]?.coding?.[0],
                code: value,
              },
            ],
          },
        ],
      }));
    } else if (name === 'class.coding.0.code') {
      setFormData((prev) => ({
        ...prev,
        class: [
          {
            ...prev.class?.[0],
            coding: [
              {
                ...prev.class?.[0]?.coding?.[0],
                code: value,
              },
            ],
          },
        ],
      }));
    } else if (name === 'class.coding.0.display') {
      setFormData((prev) => ({
        ...prev,
        class: [
          {
            ...prev.class?.[0],
            coding: [
              {
                ...prev.class?.[0]?.coding?.[0],
                display: value,
              },
            ],
          },
        ],
      }));
    } else if (name === 'actualPeriod.start') {
      setFormData((prev) => ({
        ...prev,
        actualPeriod: {
          ...prev.actualPeriod,
          start: new Date(value).toISOString(),
        },
      }));
    } else if (name === 'actualPeriod.end') {
      const endDate = value ? new Date(value).toISOString() : undefined;
      setFormData((prev) => ({
        ...prev,
        actualPeriod: {
          ...prev.actualPeriod,
          end: endDate,
        },
      }));
    } else if (name === 'serviceProvider.display') {
      setFormData((prev) => ({
        ...prev,
        serviceProvider: {
          display: value,
        },
      }));
    } else if (name.startsWith('participant')) {
      // Handle participant array changes
      const participantIndex = parseInt(name.split('.')[1]);
      const fieldName = name.split('.').slice(2).join('.');

      setFormData((prev) => {
        const updatedParticipants = [...(prev.participant || [])];

        // Ensure participant at this index exists
        if (!updatedParticipants[participantIndex]) {
          updatedParticipants[participantIndex] = {};
        }

        // Update the specific field using a helper function
        const updatedParticipant = updateNestedField(
          updatedParticipants[participantIndex],
          fieldName,
          value,
        );

        updatedParticipants[participantIndex] = updatedParticipant;

        return {
          ...prev,
          participant: updatedParticipants,
        };
      });
    } else if (name.startsWith('location')) {
      // Handle location array changes
      const locationIndex = parseInt(name.split('.')[1]);
      const fieldName = name.split('.').slice(2).join('.');

      setFormData((prev) => {
        const updatedLocations = [...(prev.location || [])];

        // Ensure location at this index exists
        if (!updatedLocations[locationIndex]) {
          updatedLocations[locationIndex] = {
            location: {
              display: '',
            },
          };
        }

        // Update the specific field using a helper function
        const updatedLocation = updateNestedField(
          updatedLocations[locationIndex],
          fieldName,
          value,
        );

        updatedLocations[locationIndex] = updatedLocation;

        return {
          ...prev,
          location: updatedLocations,
        };
      });
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  // Add a handler for reference select changes
  const handleReferenceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const { name, value } = e.target;

    // Find the selected option to get both reference and display
    let selectedOption: ReferenceOption | undefined;
    let referenceType = name.split('.')[0];

    if (referenceType === 'serviceProvider') {
      selectedOption = organizationOptions.find(
        (option) => option.reference === value,
      );
    } else if (referenceType === 'diagnosis') {
      selectedOption = conditionOptions.find(
        (option) => option.reference === value,
      );
    } else if (referenceType.includes('reasonReference')) {
      selectedOption = conditionOptions.find(
        (option) => option.reference === value,
      );
    } else if (referenceType.includes('participant')) {
      selectedOption = practitionerOptions.find(
        (option) => option.reference === value,
      );
    }

    if (name === 'serviceProvider.reference') {
      setFormData((prev) => ({
        ...prev,
        serviceProvider: {
          reference: value,
          display: selectedOption?.display || '',
        },
      }));
    } else if (name === 'diagnosis.0.condition.reference') {
      setFormData((prev) => ({
        ...prev,
        diagnosis: [
          {
            ...prev.diagnosis?.[0],
            condition: {
              reference: value,
              display: selectedOption?.display || '',
            },
            // Make sure use is always defined with required coding array
            use: prev.diagnosis?.[0]?.use || {
              coding: [
                {
                  system:
                    'http://terminology.hl7.org/CodeSystem/diagnosis-role',
                  code: 'AD',
                  display: 'Admission Diagnosis',
                },
              ],
            },
          },
        ],
      }));
    } else if (name === 'reasonReference.0.reference') {
      setFormData((prev) => ({
        ...prev,
        reasonReference: [
          {
            reference: value,
            display: selectedOption?.display || '',
          },
        ],
      }));
    } else if (
      name.includes('participant') &&
      name.includes('actor.reference')
    ) {
      const participantIndex = parseInt(name.split('.')[1]);

      setFormData((prev) => {
        const updatedParticipants = [...(prev.participant || [])];

        if (!updatedParticipants[participantIndex]) {
          updatedParticipants[participantIndex] = {};
        }

        updatedParticipants[participantIndex] = {
          ...updatedParticipants[participantIndex],
          actor: {
            reference: value,
            display: selectedOption?.display || '',
          },
        };

        return {
          ...prev,
          participant: updatedParticipants,
        };
      });
    }
  };

  // Add a handler for location reference select changes

  // Function to handle origin selection in admission

  // Function to handle destination selection in admission

  // Function to handle pre-admission identifier system selection

  // Helper function to update nested fields
  const updateNestedField = (obj: any, path: string, value: any): any => {
    const parts = path.split('.');
    const newObj = { ...obj };

    if (parts.length === 1) {
      newObj[parts[0]] = value;
      return newObj;
    }

    const key = parts[0];
    const remainingPath = parts.slice(1).join('.');

    if (key.includes('[') && key.includes(']')) {
      // Handle array access
      const arrayName = key.split('[')[0];
      const index = parseInt(key.split('[')[1].split(']')[0]);

      if (!newObj[arrayName]) {
        newObj[arrayName] = [];
      }

      if (!newObj[arrayName][index]) {
        newObj[arrayName][index] = {};
      }

      newObj[arrayName][index] = updateNestedField(
        newObj[arrayName][index],
        remainingPath,
        value,
      );
    } else {
      // Handle object access
      if (!newObj[key]) {
        newObj[key] = {};
      }

      newObj[key] = updateNestedField(newObj[key], remainingPath, value);
    }

    return newObj;
  };

  // Helper function to get encounter type text
  const getEncounterTypeText = () => {
    if (formData.type && formData.type.length > 0) {
      if (formData.type[0].text && formData.type[0].text.trim() !== '') {
        return formData.type[0].text;
      } else if (
        formData.type[0].coding &&
        formData.type[0].coding.length > 0 &&
        formData.type[0].coding[0].display
      ) {
        return formData.type[0].coding[0].display;
      }
    }
    return '';
  };

  // Function to handle reason code selection

  // Function to add a reasonCode with empty defaults

  // Function to handle location form type selection

  // Admission source options

  // Function to handle type coding selection change

  // Function to handle location status selection

  // Function to handle admission source selection

  // Function to handle discharge disposition selection

  // Function to handle readmission selection

  // Form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      // Create a deep clone of form data
      const rawData = JSON.parse(JSON.stringify(formData));

      // Create a clean data structure with proper arrays (not objects with numeric keys)
      const cleanedFormData: CustomEncounter = {
        ...rawData,
        resourceType: 'Encounter',
      };

      // Fix periods with proper date formatting
      if (cleanedFormData.actualPeriod) {
        if (cleanedFormData.actualPeriod.start) {
          cleanedFormData.actualPeriod.start = new Date(
            cleanedFormData.actualPeriod.start,
          ).toISOString();
        }
        if (cleanedFormData.actualPeriod.end) {
          cleanedFormData.actualPeriod.end = new Date(
            cleanedFormData.actualPeriod.end,
          ).toISOString();
        }
      }

      // Ensure participant structure is correct
      if (
        cleanedFormData.participant &&
        Array.isArray(cleanedFormData.participant)
      ) {
        cleanedFormData.participant = cleanedFormData.participant.map(
          (participant) => {
            // Create a new participant object with the correct structure
            const cleanParticipant: any = { ...participant };

            // Handle type field - ensure it's a proper array, not an object with numeric keys
            if (participant.type) {
              // Create a proper array of type objects
              cleanParticipant.type = Array.isArray(participant.type)
                ? participant.type.map((typeItem) => {
                    if (typeof typeItem === 'object' && typeItem !== null) {
                      const newTypeItem: any = {};

                      // Copy text property
                      if (typeItem && 'text' in typeItem) {
                        newTypeItem.text = typeItem.text;
                      }

                      // Ensure coding is a proper array
                      if (typeItem && 'coding' in typeItem) {
                        const coding = typeItem.coding;
                        if (coding) {
                          newTypeItem.coding = Array.isArray(coding)
                            ? coding.map((code) =>
                                typeof code === 'object' && code !== null
                                  ? { ...code }
                                  : { code },
                              )
                            : Object.values(coding).map((code) =>
                                typeof code === 'object' && code !== null
                                  ? { ...code }
                                  : { code },
                              );
                        }
                      }

                      return newTypeItem;
                    }
                    return typeItem;
                  })
                : Object.values(participant.type).map((typeItem) => {
                    if (typeof typeItem === 'object') {
                      const newTypeItem: any = {};

                      // Copy text property
                      if (
                        typeItem !== null &&
                        typeItem !== undefined &&
                        'text' in typeItem
                      ) {
                        newTypeItem.text = typeItem.text;
                      }

                      // Ensure coding is a proper array
                      if (
                        typeItem !== null &&
                        typeItem !== undefined &&
                        'coding' in typeItem
                      ) {
                        const coding = typeItem.coding;
                        if (coding) {
                          newTypeItem.coding = Array.isArray(coding)
                            ? coding.map((code) => ({ ...code }))
                            : Object.values(coding).map((code) => ({
                                ...code,
                              }));
                        }
                      }

                      return newTypeItem;
                    }
                    return typeItem;
                  });
            }

            // Handle period field - ensure dates are properly formatted
            if (participant.period) {
              cleanParticipant.period = { ...participant.period };
              if (cleanParticipant.period.start) {
                cleanParticipant.period.start = new Date(
                  cleanParticipant.period.start,
                ).toISOString();
              }
              if (cleanParticipant.period.end) {
                cleanParticipant.period.end = new Date(
                  cleanParticipant.period.end,
                ).toISOString();
              }
            }

            return cleanParticipant;
          },
        );
      }

      // Log the structure for debugging
      console.log(
        'Cleaned form data participant structure:',
        cleanedFormData.participant?.[0]?.type
          ? JSON.stringify(cleanedFormData.participant[0].type, null, 2)
          : 'No participants',
      );

      // Remove empty arrays and objects
      Object.keys(cleanedFormData).forEach((key) => {
        if (
          Array.isArray(cleanedFormData[key as keyof typeof cleanedFormData]) &&
          (cleanedFormData[key as keyof typeof cleanedFormData] as any[])
            .length === 0
        ) {
          delete cleanedFormData[key as keyof typeof cleanedFormData];
        } else if (
          typeof cleanedFormData[key as keyof typeof cleanedFormData] ===
            'object' &&
          cleanedFormData[key as keyof typeof cleanedFormData] !== null &&
          Object.keys(
            cleanedFormData[key as keyof typeof cleanedFormData] || {},
          ).length === 0
        ) {
          delete cleanedFormData[key as keyof typeof cleanedFormData];
        }
      });

      if (resourceId) {
        await updateResource({
          resourceType: 'Encounter',
          id: resourceId,
          resource: cleanedFormData,
        }).unwrap();
      } else {
        await createResource({
          resourceType: 'Encounter',
          resource: cleanedFormData,
        }).unwrap();
      }

      // Only navigate back if operation was successful
      navigate(`/patient/${patientId}/encounter`);
    } catch (error: any) {
      console.error('Error saving encounter:', error);

      // Initialize error information
      let errorMsg =
        getOperationOutcomeMessage(error) ||
        'Failed to save encounter. Please try again.';
      let statusCode = '';
      let operationOutcome = null;

      // Extract HTTP status code if available
      if (error.status) {
        statusCode = `HTTP ${error.status}`;
      }

      // Check for OperationOutcome resource in the error response
      if (
        error.data?.resourceType === 'OperationOutcome' &&
        error.data?.issue
      ) {
        operationOutcome = error.data;
      } else if (error.data?.message) {
        errorMsg = error.data.message;
      } else if (error.message) {
        errorMsg = error.message;
      }

      // Construct detailed error message
      const detailedError = `${statusCode ? `${statusCode}: ` : ''}${errorMsg}`;

      // Update state with error details
      setErrorMessage(detailedError);

      // Store the OperationOutcome object for display
      if (operationOutcome) {
        console.log('Operation Outcome:', operationOutcome);
      }

      // Show alert for backward compatibility
      alert(detailedError);
    }
  };

  // Delete handler
  const handleDelete = async () => {
    if (!resourceId) return;

    setIsDeletePending(true);
    try {
      await deleteResource({
        resourceType: 'Encounter',
        id: resourceId,
      }).unwrap();
      navigate(`/patient/${patientId}/encounter`);
    } catch (error) {
      setIsDeletePending(false);
      console.error('Error deleting encounter:', error);
      alert(
        getOperationOutcomeMessage(error) ||
          'Failed to delete encounter. Please try again.',
      );
    }
  };

  if (isLoadingResource && resourceId) {
    return (
      <div className="flex justify-center items-center h-24">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  // Helper function to format date for display
  const formatDate = (dateString?: string) => {
    if (!dateString) return '';
    try {
      return new Date(dateString).toLocaleString();
    } catch {
      return dateString;
    }
  };

  // Helper function to format date for input
  const formatDateForInput = (dateString?: string) => {
    if (!dateString) return '';
    try {
      return new Date(dateString).toISOString().substring(0, 16);
    } catch {
      return '';
    }
  };

  // Helper function to get class display text
  const getClassDisplay = () => {
    if (formData.class && formData.class.length > 0) {
      const classCoding = formData.class[0]?.coding?.[0];
      return classCoding?.display || classCoding?.code || '';
    }
    return '';
  };

  // Function to add a new participant
  const addParticipant = () => {
    setFormData((prev) => ({
      ...prev,
      participant: [
        ...(prev.participant || []),
        {
          type: [
            {
              coding: [
                {
                  system:
                    'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
                  code: '',
                  display: '',
                },
              ],
              text: '',
            },
          ],
          period: {
            start: new Date().toISOString(),
            end: undefined,
          },
          actor: {
            reference: '',
            display: '',
          },
        },
      ],
    }));
  };

  // Function to add a new location

  // Function to remove a participant
  const removeParticipant = (index: number) => {
    setFormData((prev) => {
      const updatedParticipants = [...(prev.participant || [])];
      updatedParticipants.splice(index, 1);
      return {
        ...prev,
        participant: updatedParticipants.length
          ? updatedParticipants
          : undefined,
      };
    });
  };

  // Function to remove a location

  // Render a group for view mode

  // Render a group for edit mode

  return (
    <div className="max-w-4xl mx-auto p-4">
      <div className="mb-6 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold">
            {!resourceId
              ? 'Create New Encounter'
              : isEditMode
                ? 'Edit Encounter'
                : 'Encounter Details'}
          </h2>
          <p className="text-gray-600">
            {!resourceId
              ? getPatientDisplayName(patient)
                ? `Creating new encounter for ${getPatientDisplayName(patient)}`
                : 'Creating new encounter'
              : formData?.subject?.display
                ? `Encounter for ${formData.subject.display}`
                : getPatientDisplayName(patient)
                  ? `Encounter for ${getPatientDisplayName(patient)}`
                  : 'Encounter details'}
          </p>
        </div>

        {resourceId && !isEditMode && (
          <button
            type="button"
            onClick={() => setIsEditMode(true)}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            Edit
          </button>
        )}
      </div>

      {/* View mode for existing records */}
      {resourceId && !isEditMode ? (
        <div className="space-y-6 bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          {formGroups.map((group) => (
            <EncounterViewSection
              key={group.id}
              group={group}
              formData={formData}
              getEncounterTypeText={getEncounterTypeText}
              getClassDisplay={getClassDisplay}
              formatDate={formatDate}
              setFormData={setFormData}
              conditionOptions={conditionOptions}
            />
          ))}

          {/* Action buttons */}
          <div className="flex justify-between pt-4">
            <div>
              <button
                type="button"
                onClick={() => navigate(`/patient/${patientId}/encounter`)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteConfirmation(true)}
                disabled={isDeleting}
                className="ml-3 px-4 py-2 text-sm font-medium text-white bg-red-600 border border-transparent rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsEditMode(true)}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              Edit
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 bg-white p-6 rounded-lg shadow-sm border border-gray-200"
        >
          {formGroups.map((group) => (
            <EncounterEditSection
              key={group.id}
              group={group}
              formData={formData}
              handleChange={handleChange}
              formatDateForInput={formatDateForInput}
              handleReferenceChange={handleReferenceChange}
              organizationOptions={organizationOptions}
              setFormData={setFormData}
              conditionOptions={conditionOptions}
              addParticipant={addParticipant}
              practitionerOptions={practitionerOptions}
              removeParticipant={removeParticipant}
            />
          ))}

          {/* Display error message if exists */}
          {errorMessage && (
            <div className="text-red-600 text-sm font-medium mb-4">
              {errorMessage}
            </div>
          )}

          {/* Form Actions */}
          <div className="flex justify-between pt-4">
            <div>
              <button
                type="button"
                onClick={() => navigate(`/patient/${patientId}/encounter`)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Back
              </button>
              {resourceId && (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirmation(true)}
                  disabled={isDeleting}
                  className="ml-3 px-4 py-2 text-sm font-medium text-white bg-red-600 border border-transparent rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                >
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={isCreating || isUpdating}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              {isCreating || isUpdating
                ? 'Saving...'
                : resourceId
                  ? 'Save Changes'
                  : 'Create Encounter'}
            </button>
          </div>
        </form>
      )}
      {showDeleteConfirmation && (
        <ConfirmationDialog
          title="Delete encounter?"
          message="This will permanently delete this encounter from the patient record."
          confirmLabel="Delete encounter"
          tone="danger"
          busy={isDeleting}
          onCancel={() => setShowDeleteConfirmation(false)}
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
};

export default EncounterCrudPage;
