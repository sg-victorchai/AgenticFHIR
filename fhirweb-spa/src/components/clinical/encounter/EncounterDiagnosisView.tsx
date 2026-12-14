import type { Props } from './EncounterViewSection';

export function EncounterDiagnosisView({ formData }: Pick<Props, 'formData'>) {
  return (
    <div className="sm:col-span-2">
      <p className="text-sm font-medium text-gray-700 mb-2">
        Diagnoses
      </p>
      {formData.diagnosis && formData.diagnosis.length > 0 ? (
        <div className="space-y-3">
          {formData.diagnosis.map((diagnosis, index) => (
            <div
              key={index}
              className="pl-3 border-l-2 border-gray-200"
            >
              <p className="text-gray-900">
                <span className="font-medium">Condition:</span>{' '}
                {diagnosis.condition?.display || '-'}
              </p>
              <p className="text-gray-900">
                <span className="font-medium">Use:</span>{' '}
                {diagnosis.use?.coding?.[0]?.code
                  ? (() => {
                    const code = diagnosis.use.coding[0].code;
                    const useMap: Record<string, string> = {
                      AD: 'Admission Diagnosis',
                      DD: 'Discharge Diagnosis',
                      CC: 'Chief Complaint',
                      CM: 'Comorbidity',
                      'pre-op': 'Pre-operative Diagnosis',
                      'post-op': 'Post-operative Diagnosis',
                      billing: 'Billing Diagnosis',
                    };
                    return useMap[code] || code;
                  })()
                  : '-'}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-500 italic">
          No diagnoses recorded.
        </p>
      )}
    </div>
  );
}
