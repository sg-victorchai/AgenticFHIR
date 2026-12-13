import type { ConfiguredAsset } from '../../services/configuredAssetsService';

export const sourceLabel = (source: string) =>
  source === 'platform' ? 'Platform' : source === 'portal' ? 'Portal' : source;

export default function ConfiguredAssetsList({
  assets,
  total,
  draftResourcesOnly,
  canDeleteAssets,
  changeSetId,
  onSelect,
  onDisable,
}: {
  assets: ConfiguredAsset[];
  total: number;
  draftResourcesOnly: boolean;
  canDeleteAssets: boolean;
  changeSetId?: string;
  onSelect: (asset: ConfiguredAsset) => void;
  onDisable: (asset: ConfiguredAsset) => void;
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {assets.map((asset) => (
        <article
          key={asset.resourceType}
          className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
        >
          <button
            type="button"
            aria-label={`View ${asset.resourceType} configuration`}
            onClick={() => onSelect(asset)}
            className="w-full text-left focus:outline-none focus:ring-2 focus:ring-cyan-300"
          >
            <h2 className="break-words text-base font-semibold text-slate-900">
              {asset.resourceType}
            </h2>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <span
                className={`rounded px-2 py-1 ${asset.authoringSource === 'portal' ? 'bg-cyan-50 text-cyan-800' : 'bg-slate-100 text-slate-700'}`}
              >
                {sourceLabel(asset.authoringSource)}
              </span>
              <span
                className={
                  asset.enabled ? 'text-emerald-700' : 'text-slate-500'
                }
              >
                {asset.enabled ? 'Active' : 'Disabled'}
              </span>
              <span>{asset.fhirVersions.join(', ')}</span>
              {asset.status === 'DRAFT' && (
                <span className="font-semibold text-amber-800">
                  Draft · open onboarding set
                </span>
              )}
            </div>
            <p className="mt-3 text-sm text-slate-600">
              {asset.businessRuleCount} business rules
            </p>
            <p className="mt-1 break-words text-xs text-slate-500">
              {asset.workflowName || 'No workflow configured'}
            </p>
          </button>
          {canDeleteAssets &&
            !changeSetId &&
            asset.status !== 'DRAFT' &&
            asset.authoringSource === 'portal' &&
            asset.enabled && (
              <button
                type="button"
                onClick={() => onDisable(asset)}
                className="mt-3 text-xs font-medium text-rose-700 underline"
              >
                Disable asset
              </button>
            )}
        </article>
      ))}
      {!assets.length && (
        <p className="col-span-full py-8 text-center text-sm text-slate-500">
          {draftResourcesOnly
            ? 'No draft resources were returned for this onboarding set.'
            : total
              ? 'No service assets match this filter.'
              : 'No service assets are configured.'}
        </p>
      )}
    </div>
  );
}
