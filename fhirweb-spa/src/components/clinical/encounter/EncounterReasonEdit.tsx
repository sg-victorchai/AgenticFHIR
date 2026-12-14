import type { Props } from './EncounterEditSection';
import { REASON_CODE_OPTIONS } from './model';

export function EncounterReasonEdit({ formData, setFormData, conditionOptions }: Pick<Props, 'formData' | 'setFormData' | 'conditionOptions'>) {
  return (
    <div className="sm:col-span-2">
      <div className="flex justify-between items-center mb-3">
        <h4 className="text-sm font-medium text-gray-700">
          Reason Information
        </h4>
        <div>
          <button
            type="button"
            onClick={() => {
              setFormData((prev) => ({
                ...prev,
                reason: [
                  ...(prev.reason || []),
                  {
                    use: {
                      coding: [
                        {
                          system:
                            'http://terminology.hl7.org/CodeSystem/v3-ActReason',
                          code: '',
                          display: '',
                        },
                      ],
                    },
                    value: {
                      concept: {
                        text: '',
                        coding: [
                          {
                            system: 'http://snomed.info/sct',
                            code: '',
                            display: '',
                          },
                        ],
                      },
                      reference: {
                        reference: '',
                        display: '',
                      },
                    },
                  },
                ],
              }));
            }}
            className="px-2 py-1 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            Add Reason
          </button>
        </div>
      </div>

      <div className="mb-4">
        <h5 className="text-sm font-medium text-gray-700 mb-2">
          Reasons
        </h5>
        {(formData.reason || []).length > 0 ? (
          <div className="space-y-4">
            {(formData.reason || []).map((reason, index) => (
              <div
                key={index}
                className="border border-gray-200 p-3 rounded-md"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                  <div>
                    <label
                      htmlFor={`reason.${index}.use.coding.0.code`}
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      Use
                    </label>
                    <select
                      name={`reason.${index}.use.coding.0.code`}
                      id={`reason.${index}.use.coding.0.code`}
                      value={reason.use?.coding?.[0]?.code || ''}
                      onChange={(e) => {
                        const selectedCode = e.target.value;
                        const useDisplay = (() => {
                          const useMap: Record<string, string> = {
                            TREAT: 'Treatment',
                            DIAG: 'Diagnosis',
                            SYMP: 'Symptom',
                            COMPLNT: 'Complaint',
                            FINDING: 'Finding',
                            MONITOR: 'Monitoring',
                          };
                          return useMap[selectedCode] || selectedCode;
                        })();

                        setFormData((prev) => {
                          const updatedReasons = [
                            ...(prev.reason || []),
                          ];
                          updatedReasons[index] = {
                            ...updatedReasons[index],
                            use: {
                              coding: [
                                {
                                  system:
                                    'http://terminology.hl7.org/CodeSystem/v3-ActReason',
                                  code: selectedCode,
                                  display: useDisplay,
                                },
                              ],
                            },
                          };
                          return {
                            ...prev,
                            reason: updatedReasons,
                          };
                        });
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">Select reason use</option>
                      <option value="TREAT">Treatment</option>
                      <option value="DIAG">Diagnosis</option>
                      <option value="SYMP">Symptom</option>
                      <option value="COMPLNT">Complaint</option>
                      <option value="FINDING">Finding</option>
                      <option value="MONITOR">Monitoring</option>
                    </select>
                  </div>
                </div>

                <div className="mb-3">
                  <h6 className="text-sm font-medium text-gray-700 mb-2">
                    Value
                  </h6>
                  <div className="border-l-2 border-gray-200 pl-3">
                    <div className="mb-3">
                      <h6 className="text-sm font-medium text-gray-700 mb-2">
                        Concept
                      </h6>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor={`reason.${index}.value.concept.text`}
                            className="block text-sm font-medium text-gray-700 mb-1"
                          >
                            Description
                          </label>
                          <input
                            type="text"
                            name={`reason.${index}.value.concept.text`}
                            id={`reason.${index}.value.concept.text`}
                            value={reason.value?.concept?.text || ''}
                            onChange={(e) => {
                              setFormData((prev) => {
                                const updatedReasons = [
                                  ...(prev.reason || []),
                                ];
                                updatedReasons[index] = {
                                  ...updatedReasons[index],
                                  value: {
                                    ...updatedReasons[index].value,
                                    concept: {
                                      ...updatedReasons[index].value
                                        ?.concept,
                                      text: e.target.value,
                                      coding: [
                                        {
                                          ...(updatedReasons[index]
                                            .value?.concept
                                            ?.coding?.[0] || {}),
                                          system:
                                            updatedReasons[index].value
                                              ?.concept?.coding?.[0]
                                              ?.system ||
                                            'http://snomed.info/sct',
                                          display: e.target.value,
                                        },
                                      ],
                                    },
                                  },
                                };
                                return {
                                  ...prev,
                                  reason: updatedReasons,
                                };
                              });
                            }}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                            placeholder="Custom reason description"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`reason.${index}.value.concept.coding.0.code`}
                            className="block text-sm font-medium text-gray-700 mb-1"
                          >
                            Code
                          </label>
                          <select
                            name={`reason.${index}.value.concept.coding.0.code`}
                            id={`reason.${index}.value.concept.coding.0.code`}
                            value={
                              reason.value?.concept?.coding?.[0]
                                ?.code || ''
                            }
                            onChange={(e) => {
                              const selectedCode = e.target.value;
                              const selectedOption =
                                REASON_CODE_OPTIONS.find(
                                  (option) =>
                                    option.code === selectedCode,
                                );

                              setFormData((prev) => {
                                const updatedReasons = [
                                  ...(prev.reason || []),
                                ];
                                updatedReasons[index] = {
                                  ...updatedReasons[index],
                                  value: {
                                    ...updatedReasons[index].value,
                                    concept: {
                                      text:
                                        selectedOption?.display || '',
                                      coding: [
                                        {
                                          system:
                                            selectedOption?.system ||
                                            'http://snomed.info/sct',
                                          code: selectedCode,
                                          display:
                                            selectedOption?.display ||
                                            '',
                                        },
                                      ],
                                    },
                                  },
                                };
                                return {
                                  ...prev,
                                  reason: updatedReasons,
                                };
                              });
                            }}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                          >
                            <option value="">Select reason code</option>
                            {REASON_CODE_OPTIONS.map((option) => (
                              <option
                                key={option.code}
                                value={option.code}
                              >
                                {option.display}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h6 className="text-sm font-medium text-gray-700 mb-2">
                        Reference
                      </h6>
                      <div>
                        <label
                          htmlFor={`reason.${index}.value.reference.reference`}
                          className="block text-sm font-medium text-gray-700 mb-1"
                        >
                          Referenced Condition
                        </label>
                        <select
                          name={`reason.${index}.value.reference.reference`}
                          id={`reason.${index}.value.reference.reference`}
                          value={
                            reason.value?.reference?.reference || ''
                          }
                          onChange={(e) => {
                            // Find the selected option to get both reference and display
                            const selectedOption =
                              conditionOptions.find(
                                (option) =>
                                  option.reference === e.target.value,
                              );

                            setFormData((prev) => {
                              const updatedReasons = [
                                ...(prev.reason || []),
                              ];
                              updatedReasons[index] = {
                                ...updatedReasons[index],
                                value: {
                                  ...updatedReasons[index].value,
                                  reference: {
                                    reference: e.target.value,
                                    display:
                                      selectedOption?.display || '',
                                  },
                                },
                              };
                              return {
                                ...prev,
                                reason: updatedReasons,
                              };
                            });
                          }}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                        >
                          <option value="">
                            Select a reason reference
                          </option>
                          {conditionOptions.map((option) => (
                            <option
                              key={option.reference}
                              value={option.reference}
                            >
                              {option.display}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setFormData((prev) => {
                        const updatedReasons = [...(prev.reason || [])];
                        updatedReasons.splice(index, 1);
                        return {
                          ...prev,
                          reason:
                            updatedReasons.length > 0
                              ? updatedReasons
                              : undefined,
                        };
                      });
                    }}
                    className="px-2 py-1 text-xs font-medium text-red-600 border border-red-600 rounded-md hover:bg-red-50 focus:outline-none"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 italic">
            No reasons added. Click "Add Reason" to add one.
          </p>
        )}
      </div>
    </div>
  );
}
