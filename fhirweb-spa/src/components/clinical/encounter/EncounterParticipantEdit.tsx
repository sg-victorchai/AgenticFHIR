import type { Props } from './EncounterEditSection';
import { PARTICIPANT_TYPE_OPTIONS } from './model';

export function EncounterParticipantEdit({ formData, handleChange, formatDateForInput, handleReferenceChange, setFormData, addParticipant, practitionerOptions, removeParticipant }: Pick<Props, 'formData' | 'handleChange' | 'formatDateForInput' | 'handleReferenceChange' | 'setFormData' | 'addParticipant' | 'practitionerOptions' | 'removeParticipant'>) {
  return (
    <div className="sm:col-span-2">
      <div className="flex justify-between items-center mb-2">
        <label className="block text-sm font-medium text-gray-700">
          Participants
        </label>
        <button
          type="button"
          onClick={addParticipant}
          className="px-2 py-1 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
        >
          Add Participant
        </button>
      </div>

      {(formData.participant || []).map((participant, index) => (
        <div
          key={index}
          className="border border-gray-200 p-3 rounded-md mb-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Type field */}
            <div>
              <label
                htmlFor={`participant.${index}.type.0.text`}
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Type Text
              </label>
              <input
                type="text"
                name={`participant.${index}.type.0.text`}
                id={`participant.${index}.type.0.text`}
                value={participant.type?.[0]?.text || ''}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 mb-2"
                placeholder="Custom type description"
              />
              <label
                htmlFor={`participant.${index}.type.0.coding.0.code`}
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Type Coding
              </label>
              <select
                name={`participant.${index}.type.0.coding.0.code`}
                id={`participant.${index}.type.0.coding.0.code`}
                value={participant.type?.[0]?.coding?.[0]?.code || ''}
                onChange={(e) => {
                  const selectedCode = e.target.value;
                  const selectedOption = PARTICIPANT_TYPE_OPTIONS.find(
                    (option) => option.code === selectedCode,
                  );

                  // Update both the code and display values for the selected coding
                  setFormData((prev) => {
                    const updatedParticipants = [
                      ...(prev.participant || []),
                    ];

                    // Create a fresh new object for this participant
                    updatedParticipants[index] = {
                      ...(updatedParticipants[index] || {}),
                    };

                    // Create a fresh type array
                    if (!updatedParticipants[index].type) {
                      updatedParticipants[index].type = [{}];
                    } else {
                      // Clone the type array to ensure it's extensible
                      updatedParticipants[index].type = [
                        ...updatedParticipants[index].type,
                      ];
                      // Ensure the first element exists and is extensible
                      updatedParticipants[index].type[0] = {
                        ...(updatedParticipants[index].type[0] || {}),
                      };
                    }

                    // Create a fresh coding array
                    if (!updatedParticipants[index].type[0].coding) {
                      updatedParticipants[index].type[0].coding = [{}];
                    } else {
                      // Clone the coding array to ensure it's extensible
                      updatedParticipants[index].type[0].coding = [
                        ...updatedParticipants[index].type[0].coding,
                      ];
                      // Ensure the first element exists and is extensible
                      updatedParticipants[index].type[0].coding[0] = {
                        ...(updatedParticipants[index].type[0]
                          .coding[0] || {}),
                      };
                    }

                    // Now assign the new values to the freshly created extensible object
                    updatedParticipants[index].type[0].coding[0] = {
                      system:
                        selectedOption?.system ||
                        'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
                      code: selectedCode,
                      display: selectedOption?.display || '',
                    };

                    return {
                      ...prev,
                      participant: updatedParticipants,
                    };
                  });
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select participant type coding</option>
                {PARTICIPANT_TYPE_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.display}
                  </option>
                ))}
              </select>
            </div>

            {/* Actor field (reference) */}
            <div>
              <label
                htmlFor={`participant.${index}.actor.reference`}
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Actor
              </label>
              <select
                name={`participant.${index}.actor.reference`}
                id={`participant.${index}.actor.reference`}
                value={participant.actor?.reference || ''}
                onChange={handleReferenceChange}
                className={`w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 ${participant.actor?.reference &&
                  !practitionerOptions.some(
                    (opt) =>
                      opt.reference === participant.actor?.reference,
                  )
                  ? 'bg-yellow-50'
                  : ''
                  }`}
              >
                <option value="">Select actor</option>
                {/* Add an option for the current participant if it exists but isn't in practitionerOptions */}
                {participant.actor?.reference &&
                  !practitionerOptions.some(
                    (opt) =>
                      opt.reference === participant.actor?.reference,
                  ) && (
                    <option
                      value={participant.actor.reference}
                      key={participant.actor.reference}
                    >
                      {participant.actor.display ||
                        participant.actor.reference}
                    </option>
                  )}
                {practitionerOptions.map((option) => (
                  <option
                    key={option.reference}
                    value={option.reference}
                  >
                    {option.display}
                  </option>
                ))}
              </select>
              {participant.actor?.reference &&
                !practitionerOptions.some(
                  (opt) =>
                    opt.reference === participant.actor?.reference,
                ) && (
                  <p className="text-xs text-yellow-600 mt-1">
                    Loading practitioner data...
                  </p>
                )}
            </div>

            {/* Period start field */}
            <div>
              <label
                htmlFor={`participant.${index}.period.start`}
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Period Start
              </label>
              <input
                type="datetime-local"
                name={`participant.${index}.period.start`}
                id={`participant.${index}.period.start`}
                value={formatDateForInput(participant.period?.start)}
                onChange={handleChange}
                className="shadow-sm focus:ring-blue-500 focus:border-blue-500 block w-full sm:text-sm border-gray-300 rounded-md"
              />
            </div>

            {/* Period end field */}
            <div>
              <label
                htmlFor={`participant.${index}.period.end`}
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Period End
              </label>
              <input
                type="datetime-local"
                name={`participant.${index}.period.end`}
                id={`participant.${index}.period.end`}
                value={formatDateForInput(participant.period?.end)}
                onChange={handleChange}
                className="shadow-sm focus:ring-blue-500 focus:border-blue-500 block w-full sm:text-sm border-gray-300 rounded-md"
              />
            </div>
          </div>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => removeParticipant(index)}
              className="px-2 py-1 text-xs font-medium text-red-600 border border-red-600 rounded-md hover:bg-red-50 focus:outline-none"
            >
              Remove
            </button>
          </div>
        </div>
      ))}

      {!formData.participant?.length && (
        <p className="text-sm text-gray-500 italic">
          No participants added yet.
        </p>
      )}
    </div>
  );
}
