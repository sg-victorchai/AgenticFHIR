import type { Props } from './EncounterEditSection';

export function EncounterDiagnosisEdit({ formData, setFormData, conditionOptions }: Pick<Props, 'formData' | 'setFormData' | 'conditionOptions'>) {
  return (
    <div className="sm:col-span-2">
      <div className="flex justify-between items-center mb-3">
        <h4 className="text-sm font-medium text-gray-700">
          Diagnosis Information
        </h4>
        <button
          type="button"
          onClick={() => {
            setFormData((prev) => ({
              ...prev,
              diagnosis: [
                ...(prev.diagnosis || []),
                {
                  condition: {
                    reference: '',
                    display: '',
                  },
                  use: {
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
          }}
          className="px-2 py-1 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
        >
          Add Diagnosis
        </button>
      </div>

      {formData.diagnosis && formData.diagnosis.length > 0 ? (
        <div className="space-y-4">
          {formData.diagnosis.map((diagnosis, index) => (
            <div
              key={index}
              className="border border-gray-200 p-3 rounded-md"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={`diagnosis.${index}.condition.reference`}
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Condition
                  </label>
                  <select
                    name={`diagnosis.${index}.condition.reference`}
                    id={`diagnosis.${index}.condition.reference`}
                    value={diagnosis.condition?.reference || ''}
                    onChange={(e) => {
                      // Find the selected option to get both reference and display
                      const selectedOption = conditionOptions.find(
                        (option) => option.reference === e.target.value,
                      );

                      setFormData((prev) => {
                        const updatedDiagnoses = [
                          ...(prev.diagnosis || []),
                        ];
                        updatedDiagnoses[index] = {
                          ...updatedDiagnoses[index],
                          condition: {
                            reference: e.target.value,
                            display: selectedOption?.display || '',
                          },
                        };
                        return {
                          ...prev,
                          diagnosis: updatedDiagnoses,
                        };
                      });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">Select a condition</option>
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
                <div>
                  <label
                    htmlFor={`diagnosis.${index}.use.coding.0.code`}
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Use
                  </label>
                  <select
                    name={`diagnosis.${index}.use.coding.0.code`}
                    id={`diagnosis.${index}.use.coding.0.code`}
                    value={diagnosis.use?.coding?.[0]?.code || ''}
                    onChange={(e) => {
                      setFormData((prev) => {
                        const updatedDiagnoses = [
                          ...(prev.diagnosis || []),
                        ];
                        updatedDiagnoses[index] = {
                          ...updatedDiagnoses[index],
                          use: {
                            coding: [
                              {
                                system:
                                  'http://terminology.hl7.org/CodeSystem/diagnosis-role',
                                code: e.target.value,
                                display: (() => {
                                  const useMap: Record<string, string> =
                                  {
                                    AD: 'Admission Diagnosis',
                                    DD: 'Discharge Diagnosis',
                                    CC: 'Chief Complaint',
                                    CM: 'Comorbidity',
                                    'pre-op':
                                      'Pre-operative Diagnosis',
                                    'post-op':
                                      'Post-operative Diagnosis',
                                    billing: 'Billing Diagnosis',
                                  };
                                  return (
                                    useMap[e.target.value] ||
                                    e.target.value
                                  );
                                })(),
                              },
                            ],
                          },
                        };
                        return {
                          ...prev,
                          diagnosis: updatedDiagnoses,
                        };
                      });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">Select diagnosis use</option>
                    <option value="AD">Admission Diagnosis</option>
                    <option value="DD">Discharge Diagnosis</option>
                    <option value="CC">Chief Complaint</option>
                    <option value="CM">Comorbidity</option>
                    <option value="pre-op">
                      Pre-operative Diagnosis
                    </option>
                    <option value="post-op">
                      Post-operative Diagnosis
                    </option>
                    <option value="billing">Billing Diagnosis</option>
                  </select>
                </div>
              </div>
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setFormData((prev) => {
                      const updatedDiagnoses = [
                        ...(prev.diagnosis || []),
                      ];
                      updatedDiagnoses.splice(index, 1);
                      return {
                        ...prev,
                        diagnosis:
                          updatedDiagnoses.length > 0
                            ? updatedDiagnoses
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
          No diagnosis added yet. Click the "Add Diagnosis" button to
          add one.
        </p>
      )}
    </div>
  );
}
