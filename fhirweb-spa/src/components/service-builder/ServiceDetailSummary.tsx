import type { ConfiguredAssetDetail } from '../../services/configuredAssetsService';
import { sourceLabel } from './ConfiguredAssetsList';

export default function ServiceDetailSummary({
  detail,
  onSection,
}: {
  detail: ConfiguredAssetDetail;
  onSection: (id: string) => void;
}) {
  return (
    <>
      <div className="flex flex-wrap gap-3 text-sm text-slate-600">
        <span>{sourceLabel(detail.authoringSource)}</span>
        <span>{detail.fhirVersions.join(', ')}</span>
        <span>{detail.enabled ? 'Active' : 'Disabled'}</span>
      </div>
      {detail.authoringSource === 'platform' && (
        <p className="mt-3 border-l-4 border-slate-300 bg-slate-100 p-3 text-sm text-slate-600">
          Platform configuration is read-only. Changes to base rules and
          workflows must be made in the codebase.
        </p>
      )}
      <nav
        aria-label="Asset sections"
        className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-cyan-700"
      >
        {[
          [
            'Interactions',
            Object.values(detail.interactions).filter(Boolean).length,
          ],
          ['Search Parameters', ''],
          ['Business Rules', detail.businessRuleCount],
          ['Event Triggers', detail.eventTriggerCount],
          ['AI Search', ''],
        ].map(([title, count]) => (
          <button
            key={title}
            type="button"
            className="underline"
            onClick={() =>
              onSection(`configured-${String(title).replace(/ /g, '-')}`)
            }
          >
            {count} {title}
          </button>
        ))}
      </nav>
    </>
  );
}
