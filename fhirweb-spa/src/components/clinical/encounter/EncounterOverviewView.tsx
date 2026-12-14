import type { Props } from './EncounterViewSection';

export function EncounterOverviewView({ formData, getEncounterTypeText, getClassDisplay, formatDate }: Pick<Props, 'formData' | 'getEncounterTypeText' | 'getClassDisplay' | 'formatDate'>) {
  return (
    <>
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">
          Encounter Type
        </p>
        <p className="text-gray-900">{getEncounterTypeText() || '-'}</p>
      </div>
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">Status</p>
        <p className="text-gray-900 capitalize">
          {formData.status || '-'}
        </p>
      </div>
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">Class</p>
        <p className="text-gray-900">{getClassDisplay() || '-'}</p>
      </div>
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">
          Patient
        </p>
        <p className="text-gray-900">
          {formData.subject?.display || '-'}
        </p>
      </div>
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">
          Start Date/Time
        </p>
        <p className="text-gray-900">
          {formatDate(formData.actualPeriod?.start) || '-'}
        </p>
      </div>
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">
          End Date/Time
        </p>
        <p className="text-gray-900">
          {formatDate(formData.actualPeriod?.end) || '-'}
        </p>
      </div>
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">
          Service Provider
        </p>
        <p className="text-gray-900">
          {formData.serviceProvider?.display || '-'}
        </p>
      </div>
    </>
  );
}
