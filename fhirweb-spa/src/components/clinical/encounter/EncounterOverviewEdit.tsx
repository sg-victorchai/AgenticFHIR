import type { Props } from './EncounterEditSection';

export function EncounterOverviewEdit({ formData, handleChange, formatDateForInput, handleReferenceChange, organizationOptions }: Pick<Props, 'formData' | 'handleChange' | 'formatDateForInput' | 'handleReferenceChange' | 'organizationOptions'>) {
  return (
    <>
      <div>
        <label
          htmlFor="type.text"
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          Encounter Type
        </label>
        <input
          type="text"
          name="type.text"
          id="type.text"
          value={formData.type?.[0]?.text || ''}
          onChange={handleChange}
          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        />
      </div>
      <div>
        <label
          id="status-label"
          htmlFor="status"
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          Status
        </label>
        <select
          id="status"
          name="status"
          aria-labelledby="status-label"
          value={formData.status || ''}
          onChange={handleChange}
          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="planned">Planned</option>
          <option value="in-progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
          <option value="entered-in-error">Entered in Error</option>
          <option value="unknown">Unknown</option>
        </select>
      </div>
      <div>
        <label
          htmlFor="class.coding.0.code"
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          Class
        </label>
        <select
          id="class.coding.0.code"
          name="class.coding.0.code"
          value={formData.class?.[0]?.coding?.[0]?.code || ''}
          onChange={handleChange}
          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="">Select a class</option>
          <option value="AMB">Ambulatory</option>
          <option value="EMER">Emergency</option>
          <option value="IMP">Inpatient</option>
          <option value="ACUTE">Acute</option>
          <option value="NONAC">Non-Acute</option>
          <option value="PRENC">Pre-Admission</option>
          <option value="SS">Short Stay</option>
          <option value="VR">Virtual</option>
        </select>
      </div>
      <div>
        <label
          htmlFor="subject.display"
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          Patient
        </label>
        <input
          type="text"
          name="subject.display"
          id="subject.display"
          value={formData.subject?.display || ''}
          readOnly
          disabled
          className="bg-gray-100 shadow-sm block w-full sm:text-sm border-gray-300 rounded-md"
        />
      </div>
      <div>
        <label
          htmlFor="actualPeriod.start"
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          Start Date/Time
        </label>
        <input
          type="datetime-local"
          name="actualPeriod.start"
          id="actualPeriod.start"
          value={formatDateForInput(formData.actualPeriod?.start)}
          onChange={handleChange}
          className="shadow-sm focus:ring-blue-500 focus:border-blue-500 block w-full sm:text-sm border-gray-300 rounded-md"
        />
      </div>
      <div>
        <label
          htmlFor="actualPeriod.end"
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          End Date/Time
        </label>
        <input
          type="datetime-local"
          name="actualPeriod.end"
          id="actualPeriod.end"
          value={formatDateForInput(formData.actualPeriod?.end)}
          onChange={handleChange}
          className="shadow-sm focus:ring-blue-500 focus:border-blue-500 block w-full sm:text-sm border-gray-300 rounded-md"
        />
      </div>
      <div>
        <label
          htmlFor="serviceProvider.reference"
          className="block text-sm font-medium text-gray-700 mb-1"
        >
          Service Provider
        </label>
        <select
          name="serviceProvider.reference"
          id="serviceProvider.reference"
          value={formData.serviceProvider?.reference || ''}
          onChange={handleReferenceChange}
          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="">Select a service provider</option>
          {organizationOptions.map((option) => (
            <option key={option.reference} value={option.reference}>
              {option.display}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
