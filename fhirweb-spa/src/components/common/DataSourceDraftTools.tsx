import { useState } from 'react';
import {
  DataSourceDraftError,
  removeSourceMapping,
  removeTenantDataSource,
  saveDataSourceDdl,
  saveSourceMapping,
} from '../../services/dataSourceDraftService';

export interface DataSourceDraftToolsProps {
  resourceType: string;
  changeSetId: string;
  providerId?: string;
  canWriteAllTenants: boolean;
  onChanged?: () => void;
}

export default function DataSourceDraftTools({
  resourceType,
  changeSetId,
  providerId,
  canWriteAllTenants,
  onChanged,
}: DataSourceDraftToolsProps) {
  const [spec, setSpec] = useState('');
  const [ddl, setDdl] = useState('');
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const hasSandbox = Boolean(changeSetId?.trim());
  const canWriteMapping =
    hasSandbox && canWriteAllTenants && Boolean(providerId?.trim());
  const canWriteDdl = hasSandbox && canWriteAllTenants;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged?.();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure
          : new Error('Unable to save the draft.'),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 text-sm" aria-label="Data source draft tools">
      <div>
        <h3 className="font-semibold">Sandbox-only data source drafts</h3>
        <p>
          Changes are drafted in the service change set and become live on
          promotion.
        </p>
        <p className="text-amber-800">
          Staging writes are real and a sandbox reset does not undo them.
          Changing a data source does not migrate existing data.
        </p>
        {!hasSandbox && (
          <p>A service change set is required to draft changes.</p>
        )}
      </div>
      {error && (
        <div
          role="alert"
          className="border-l-4 border-rose-500 bg-rose-50 p-3 text-rose-800"
        >
          <p>{error.message}</p>
          {error instanceof DataSourceDraftError &&
            error.problems.length > 0 && (
              <ul className="list-disc pl-5">
                {error.problems.map((problem, index) => (
                  <li key={`${problem.path || ''}-${index}`}>
                    {problem.path ? `${problem.path}: ` : ''}
                    {problem.message}
                  </li>
                ))}
              </ul>
            )}
        </div>
      )}
      <div className="space-y-2 border-t border-slate-200 pt-3">
        <h4 className="font-semibold">Tenant override</h4>
        <button
          type="button"
          className="rounded border border-slate-300 px-3 py-2 disabled:opacity-50"
          disabled={!hasSandbox || busy}
          onClick={() => {
            if (
              hasSandbox &&
              window.confirm(
                'Draft removal of this tenant override? The platform setting or internal store will apply.',
              )
            ) {
              void run(() => removeTenantDataSource(resourceType, changeSetId));
            }
          }}
        >
          Remove tenant override
        </button>
      </div>
      <div className="space-y-2 border-t border-slate-200 pt-3">
        <h4 className="font-semibold">Source mapping</h4>
        <p>
          Mappings apply to all tenants. Enter the complete mapping YAML;
          existing mappings are not loaded here.
        </p>
        {!providerId?.trim() && <p>Select a provider to draft a mapping.</p>}
        {!canWriteAllTenants && (
          <p>Platform administrator permission is required.</p>
        )}
        <label className="grid gap-1">
          Mapping YAML
          <textarea
            value={spec}
            onChange={(event) => setSpec(event.target.value)}
            disabled={!canWriteMapping || busy}
            rows={6}
            className="w-full rounded border border-slate-300 p-2 font-mono"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded bg-cyan-800 px-3 py-2 text-white disabled:opacity-50"
            disabled={!canWriteMapping || !spec.trim() || busy}
            onClick={() => {
              if (canWriteMapping && providerId)
                void run(() =>
                  saveSourceMapping(
                    resourceType,
                    changeSetId,
                    providerId,
                    spec,
                  ),
                );
            }}
          >
            Save mapping draft
          </button>
          <button
            type="button"
            className="rounded border border-slate-300 px-3 py-2 disabled:opacity-50"
            disabled={!canWriteMapping || busy}
            onClick={() => {
              if (
                canWriteMapping &&
                providerId &&
                window.confirm(
                  'Draft removal of the stored mapping? The classpath mapping will apply again.',
                )
              ) {
                void run(() =>
                  removeSourceMapping(resourceType, changeSetId, providerId),
                );
              }
            }}
          >
            Remove stored mapping
          </button>
        </div>
      </div>
      <div className="space-y-2 border-t border-slate-200 pt-3">
        <h4 className="font-semibold">Platform database tables</h4>
        <p>DDL is reviewed with the change set and runs on promotion.</p>
        <label className="grid gap-1">
          Draft DDL
          <textarea
            value={ddl}
            onChange={(event) => setDdl(event.target.value)}
            disabled={!canWriteDdl || busy}
            rows={6}
            className="w-full rounded border border-slate-300 p-2 font-mono"
          />
        </label>
        <button
          type="button"
          className="rounded bg-cyan-800 px-3 py-2 text-white disabled:opacity-50"
          disabled={!canWriteDdl || !ddl.trim() || busy}
          onClick={() => {
            if (canWriteDdl)
              void run(() => saveDataSourceDdl(resourceType, changeSetId, ddl));
          }}
        >
          Save DDL draft
        </button>
      </div>
    </section>
  );
}
