import type { Props } from './EncounterViewSection';

export function EncounterParticipantView({ formData, formatDate }: Pick<Props, 'formData' | 'formatDate'>) {
  return (
    <div className="sm:col-span-2">
      <p className="text-sm font-medium text-gray-700 mb-1">
        Participants
      </p>
      {formData.participant && formData.participant.length > 0 ? (
        <div className="space-y-2">
          {formData.participant.map((participant, index) => (
            <div
              key={index}
              className="pl-3 border-l-2 border-gray-200"
            >
              <p className="text-gray-900">
                <span className="font-medium">Type:</span>{' '}
                {participant.type?.[0]?.text
                  ? participant.type[0].text
                  : participant.type?.[0]?.coding?.[0]?.display ||
                  participant.type?.[0]?.coding?.[0]?.code ||
                  '-'}
                {participant.type?.[0]?.text &&
                  participant.type?.[0]?.coding?.[0]?.display &&
                  ` (${participant.type[0].coding[0].display})`}
              </p>
              <p className="text-gray-900">
                <span className="font-medium">Actor:</span>{' '}
                {participant.actor?.display || '-'}
                {participant.period?.end
                  ? ` End: ${formatDate(participant.period.end)}`
                  : ''}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-500 italic">
          No participants added.
        </p>
      )}
    </div>
  );
}
