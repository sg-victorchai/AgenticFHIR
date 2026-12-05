import { useEffect, useState } from 'react';
import DataSourceDraftTools from './DataSourceDraftTools';
import {
  DataSource,
  DataSourceSetting,
  DataSourceTestResult,
  getDataSource,
  getServiceCapabilities,
  listDataSources,
  saveDataSource,
  testDataSource,
} from '../../services/configuredAssetsService';

export default function DataSourcePanel({
  resourceType,
  changeSetId,
  canWriteAllTenants = false,
  readOnly = false,
}: {
  resourceType: string;
  changeSetId?: string;
  canWriteAllTenants?: boolean;
  readOnly?: boolean;
}) {
  const [setting, setSetting] = useState<DataSourceSetting | null>(null);
  const [liveSchema, setLiveSchema] = useState<string | null>(null);
  const [sources, setSources] = useState<DataSource[]>([]);
  const [provider, setProvider] = useState('');
  const [schema, setSchema] = useState('');
  const [schemaChanged, setSchemaChanged] = useState(false);
  const [scope, setScope] = useState<'TENANT' | 'ALL_TENANTS'>('TENANT');
  const [result, setResult] = useState<DataSourceTestResult | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [platformAccess, setPlatformAccess] = useState(canWriteAllTenants);

  useEffect(() => {
    let active = true;
    if (changeSetId)
      void getServiceCapabilities()
        .then((capabilities) => {
          if (active)
            setPlatformAccess(capabilities.canWriteAllTenants === true);
        })
        .catch(() => {
          if (active) setPlatformAccess(false);
        });
    return () => {
      active = false;
    };
  }, [changeSetId]);

  useEffect(() => {
    let active = true;
    setSetting(null);
    setLiveSchema(null);
    setError('');
    void Promise.all([
      getDataSource(resourceType, changeSetId),
      listDataSources(),
    ])
      .then(([value, available]) => {
        if (!active) return;
        setSetting(value);
        if (changeSetId && value.status === 'DRAFT') {
          void getDataSource(resourceType)
            .then((live) => {
              if (active) setLiveSchema(live.schema?.name || null);
            })
            .catch(() => undefined);
        }
        setSources(available);
        setProvider(value.kind === 'REGISTERED' ? value.providerId || '' : '');
        setSchema(
          value.schema?.name ||
            value.availableSchemas?.find(
              (option) => option.name === 'operationdata',
            )?.name ||
            '',
        );
        setSchemaChanged(false);
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : 'Unable to load data source.',
          );
      });
    return () => {
      active = false;
    };
  }, [resourceType, changeSetId, reload]);

  const runTest = async () => {
    setBusy(true);
    setError('');
    try {
      setResult(await testDataSource(resourceType, changeSetId));
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to test the data source.',
      );
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!changeSetId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await saveDataSource(resourceType, changeSetId, {
        appliesTo: scope,
        kind: provider ? 'REGISTERED' : 'INTERNAL',
        ...(provider ? { providerId: provider } : {}),
        ...(schema &&
        (schemaChanged || setting?.status === 'DRAFT' || !setting?.schema?.name)
          ? {
              schema: {
                name: schema,
                type: !schemaChanged
                  ? setting?.schema?.type || 'shared'
                  : 'shared',
              },
            }
          : {}),
      });
      setNotice(
        'Data source saved to the onboarding set. It is not live until promotion.',
      );
      setReload((value) => value + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? /409\s+CONFLICT/i.test(failure.message)
            ? `${failure.message} Open the existing onboarding set to continue this change.`
            : failure.message
          : 'Unable to save the data source.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 text-sm">
      {error && (
        <p
          role="alert"
          className="border-l-4 border-rose-500 bg-rose-50 p-3 text-rose-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="border-l-4 border-cyan-600 bg-cyan-50 p-3 text-cyan-900"
        >
          {notice}
        </p>
      )}
      {!setting && !error && <p role="status">Loading data source...</p>}
      {setting && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <strong>
              {setting.kind === 'INTERNAL'
                ? 'Internal PostgreSQL'
                : setting.providerId}
            </strong>
            <span className="text-xs text-slate-500">
              {setting.status} · {setting.scope.replace(/_/g, ' ')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {setting.schema?.name && <p>Schema: {setting.schema.name}</p>}
            <button
              type="button"
              disabled={busy}
              onClick={() => void runTest()}
              className="rounded border border-slate-300 px-3 py-2 disabled:opacity-50"
            >
              Test connection
            </button>
          </div>
          {liveSchema &&
            setting.schema?.name &&
            liveSchema !== setting.schema.name && (
              <p>
                Live schema: {liveSchema} · Proposed schema:{' '}
                {setting.schema.name}
              </p>
            )}
          {setting.mapping && (
            <p>
              Mapping: {setting.mapping.status || 'Unknown'} ·{' '}
              {setting.mapping.origin || 'none'}
              {setting.mapping.totalFields != null
                ? ` · ${setting.mapping.mappedFields ?? 0}/${setting.mapping.totalFields} fields`
                : ''}
            </p>
          )}
          {setting.mapping?.problems?.map((problem) => (
            <p key={problem} className="text-amber-800">
              {problem}
            </p>
          ))}
          {changeSetId && !readOnly && (
            <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-3">
              <label className="grid gap-1">
                Data source
                <select
                  value={provider}
                  onChange={(event) => setProvider(event.target.value)}
                  className="rounded border border-slate-300 p-2"
                >
                  <option value="">Internal PostgreSQL</option>
                  {sources
                    .filter(
                      (source) =>
                        source.type === 'relational-jdbc' ||
                        source.type === 'external-api',
                    )
                    .map((source) => (
                      <option key={source.identifier} value={source.identifier}>
                        {source.identifier}
                        {source.description ? ` · ${source.description}` : ''}
                      </option>
                    ))}
                </select>
              </label>
              {!!setting.availableSchemas?.length && (
                <label className="grid gap-1">
                  Schema
                  <select
                    value={schema}
                    disabled={busy}
                    onChange={(event) => {
                      setSchema(event.target.value);
                      setSchemaChanged(true);
                    }}
                    className="rounded border border-slate-300 p-2"
                  >
                    <option value="" disabled>
                      Select schema
                    </option>
                    {setting.schema?.name &&
                      !setting.availableSchemas.some(
                        (option) => option.name === setting.schema?.name,
                      ) && (
                        <option value={setting.schema.name}>
                          {setting.schema.name} (current)
                        </option>
                      )}
                    {setting.availableSchemas.map((option) => (
                      <option key={option.name} value={option.name}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="grid gap-1">
                Applies to
                <select
                  value={scope}
                  onChange={(event) =>
                    setScope(event.target.value as 'TENANT' | 'ALL_TENANTS')
                  }
                  className="rounded border border-slate-300 p-2"
                >
                  <option value="TENANT">This tenant</option>
                  {platformAccess && (
                    <option value="ALL_TENANTS">All tenants</option>
                  )}
                </select>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void save()}
                className="rounded bg-cyan-800 px-3 py-2 text-white disabled:opacity-50"
              >
                Save to change set
              </button>
            </div>
          )}
          {changeSetId && provider && (
            <p className="text-amber-800">
              A source with staging may receive real writes; resetting the
              sandbox does not undo them.
            </p>
          )}
          {changeSetId && !readOnly && (
            <p className="text-xs text-slate-600">
              Changing the schema does not confirm that existing production
              records have been migrated. Review storage impact and migration
              requirements before promotion.
            </p>
          )}
          {setting.providerId && (
            <p>
              Requests: <code>x-api-repository: {setting.providerId}</code>
            </p>
          )}
          {result && (
            <div role="status">
              <p>
                {result.reachable ? 'Reachable' : 'Not reachable'} ·{' '}
                {result.environment}
                {result.latencyMs != null ? ` · ${result.latencyMs} ms` : ''}
              </p>
              {result.problems?.map((problem) => (
                <p key={problem} className="text-rose-700">
                  {problem}
                </p>
              ))}
              {result.sample?.length ? (
                <details>
                  <summary>Sample records</summary>
                  <pre className="overflow-auto">
                    {JSON.stringify(result.sample, null, 2)}
                  </pre>
                </details>
              ) : null}
            </div>
          )}
          {changeSetId && !readOnly && (
            <details className="border-t border-slate-200 pt-3">
              <summary className="cursor-pointer font-medium">
                Mapping and storage draft tools
              </summary>
              <div className="mt-3">
                <DataSourceDraftTools
                  resourceType={resourceType}
                  changeSetId={changeSetId}
                  providerId={provider || undefined}
                  canWriteAllTenants={platformAccess}
                  onChanged={() => setReload((value) => value + 1)}
                />
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}
