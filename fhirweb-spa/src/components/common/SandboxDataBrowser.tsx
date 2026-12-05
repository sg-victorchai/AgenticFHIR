import { useEffect, useState } from 'react';
import {
  getSandboxInventory,
  getSandboxResource,
  getSandboxResourceHistory,
  getSandboxResourcePage,
  SandboxBundle,
  SandboxDataError,
  SandboxInventory,
  SandboxResource,
} from '../../services/sandboxDataService';

export interface SandboxDataBrowserProps {
  changeSetId: string;
}

const errorMessage = (failure: unknown) =>
  failure instanceof SandboxDataError && failure.status === 410
    ? 'Sandbox content was removed with the sandbox and is no longer available.'
    : failure instanceof Error
      ? failure.message
      : 'Unable to load sandbox data.';

function Browser({ changeSetId }: SandboxDataBrowserProps) {
  const [inventory, setInventory] = useState<SandboxInventory | null>(null);
  const [type, setType] = useState('');
  const [page, setPage] = useState(0);
  const [bundle, setBundle] = useState<SandboxBundle | null>(null);
  const [resourceId, setResourceId] = useState('');
  const [resource, setResource] = useState<SandboxResource | null>(null);
  const [history, setHistory] = useState<SandboxBundle | null>(null);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(false);
  const [recordLoading, setRecordLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState('');
  const [pageError, setPageError] = useState('');
  const [recordError, setRecordError] = useState('');
  const [historyError, setHistoryError] = useState('');

  useEffect(() => {
    let active = true;
    void getSandboxInventory(changeSetId)
      .then((result) => {
        if (active) setInventory(result);
      })
      .catch((failure: unknown) => {
        if (active) setInventoryError(errorMessage(failure));
      })
      .finally(() => {
        if (active) setInventoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [changeSetId]);

  useEffect(() => {
    if (!type) return;
    let active = true;
    setBundle(null);
    setPageError('');
    setPageLoading(true);
    void getSandboxResourcePage(changeSetId, type, page)
      .then((result) => {
        if (active) setBundle(result);
      })
      .catch((failure: unknown) => {
        if (active) setPageError(errorMessage(failure));
      })
      .finally(() => {
        if (active) setPageLoading(false);
      });
    return () => {
      active = false;
    };
  }, [changeSetId, type, page]);

  useEffect(() => {
    if (!type || !resourceId) return;
    let active = true;
    setResource(null);
    setHistory(null);
    setRecordError('');
    setHistoryError('');
    setRecordLoading(true);
    setHistoryLoading(true);
    void getSandboxResource(changeSetId, type, resourceId)
      .then((result) => {
        if (active) setResource(result);
      })
      .catch((failure: unknown) => {
        if (active) setRecordError(errorMessage(failure));
      })
      .finally(() => {
        if (active) setRecordLoading(false);
      });
    void getSandboxResourceHistory(changeSetId, type, resourceId)
      .then((result) => {
        if (active) setHistory(result);
      })
      .catch((failure: unknown) => {
        if (active) setHistoryError(errorMessage(failure));
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [changeSetId, type, resourceId]);

  const selectType = (nextType: string) => {
    setResourceId('');
    setResource(null);
    setHistory(null);
    setRecordError('');
    setHistoryError('');
    setPage(0);
    setType(nextType);
  };

  const closeResourceDialog = () => {
    setResourceId('');
    setResource(null);
    setHistory(null);
    setRecordError('');
    setHistoryError('');
  };

  return (
    <section aria-label="Sandbox data" className="space-y-4">
      <h2 className="text-lg font-semibold">Sandbox data</h2>
      {inventoryLoading && <p role="status">Loading sandbox inventory...</p>}
      {inventoryError && (
        <p role="alert" className="text-rose-700">
          {inventoryError}
        </p>
      )}
      {inventory && (
        <>
          <p className="text-sm text-slate-600">
            {inventory.totalResources} total resources{' '}
            {inventory.live === false && '(final inventory)'}
          </p>
          {inventory.live === false && (
            <p className="text-sm text-slate-600">
              The sandbox has been closed; content may have been removed.
            </p>
          )}
          {inventory.resourceTypes.length === 0 && <p>No sandbox resources.</p>}
          <ul
            aria-label="Sandbox resource types"
            className="divide-y divide-slate-200 border-y border-slate-200"
          >
            {inventory.resourceTypes.map((group) => (
              <li key={group.resourceType}>
                <button
                  type="button"
                  aria-expanded={type === group.resourceType}
                  onClick={() =>
                    type === group.resourceType
                      ? selectType('')
                      : selectType(group.resourceType)
                  }
                  className="flex w-full flex-wrap items-center justify-between gap-2 px-2 py-3 text-left hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-900">
                    {group.resourceType}
                  </span>
                  <span className="text-sm text-slate-600">
                    {group.count} {group.count === 1 ? 'record' : 'records'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {type && (
        <section
          aria-label={`${type} resources`}
          className="space-y-2 border-t border-slate-200 pt-3"
        >
          <h3 className="font-semibold">{type} resources</h3>
          {type === 'WorkflowDefinition' &&
            (inventory?.resourceTypes
              .find((group) => group.resourceType === type)
              ?.resources.some((item) => item.origin === 'COPIED') ||
              bundle?.entry?.some(
                (entry) => entry.sandbox?.origin === 'COPIED',
              )) && (
              <p className="border-l-4 border-cyan-600 bg-cyan-50 p-3 text-sm text-slate-700">
                This workflow definition was copied into the sandbox from an
                existing definition. It is sandbox configuration, not a new
                production workflow or proof of a proposed change. The copy's
                origin does not indicate what triggered it.
              </p>
            )}
          {pageLoading && <p role="status">Loading resources...</p>}
          {pageError && (
            <p role="alert" className="text-rose-700">
              {pageError}
            </p>
          )}
          {pageError &&
          inventory?.resourceTypes.find((group) => group.resourceType === type)
            ?.resources.length ? (
            <div className="text-sm">
              <p>
                Recorded inventory IDs
                {inventory.resourceTypes.find(
                  (group) => group.resourceType === type,
                )?.truncated
                  ? ' (partial list)'
                  : ''}
                :
              </p>
              <ul>
                {inventory.resourceTypes
                  .find((group) => group.resourceType === type)
                  ?.resources.map((item) => (
                    <li key={item.id} className="break-all">
                      <button
                        type="button"
                        className="text-cyan-800 underline"
                        onClick={() => setResourceId(item.id)}
                      >
                        {item.id}
                      </button>
                      {item.origin && ` · ${item.origin}`}
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
          {bundle && (
            <>
              {(bundle.entry || []).length === 0 && (
                <p>No resources on this page.</p>
              )}
              <ul className="space-y-1">
                {(bundle.entry || []).map((entry, index) => {
                  const id =
                    typeof entry.resource?.id === 'string'
                      ? entry.resource.id
                      : '';
                  return (
                    <li
                      key={id || index}
                      className="flex flex-wrap items-center gap-x-2 break-all text-sm"
                    >
                      {id ? (
                        <button
                          type="button"
                          className="text-cyan-800 underline"
                          onClick={() => setResourceId(id)}
                        >
                          {id}
                        </button>
                      ) : (
                        'Resource without an ID'
                      )}
                      {entry.sandbox?.origin && (
                        <span className="text-slate-600">
                          {entry.sandbox.origin}
                        </span>
                      )}
                      {entry.sandbox?.lastChange && (
                        <span className="text-xs text-slate-500">
                          {[
                            entry.sandbox.lastChange.action,
                            entry.sandbox.lastChange.at,
                            entry.sandbox.lastChange.runId,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-center gap-3 text-sm">
                <button
                  type="button"
                  disabled={pageLoading || page === 0}
                  onClick={() => {
                    setResourceId('');
                    setPage((current) => current - 1);
                  }}
                  className="rounded border px-3 py-1 disabled:opacity-50"
                >
                  Previous
                </button>
                <span>
                  Page {(bundle._meta?.page ?? page) + 1} of{' '}
                  {Math.max(1, bundle._meta?.totalPages ?? 1)}
                </span>
                <button
                  type="button"
                  disabled={pageLoading || !bundle._meta?.hasNextPage}
                  onClick={() => {
                    setResourceId('');
                    setPage((current) => current + 1);
                  }}
                  className="rounded border px-3 py-1 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </>
          )}
        </section>
      )}
      {type && resourceId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeResourceDialog();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`Sandbox record ${type}/${resourceId}`}
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
          >
            <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-cyan-800">
                  Sandbox record
                </p>
                <h3 className="mt-1 break-all font-semibold text-slate-900">
                  {type}/{resourceId}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close record details"
                onClick={closeResourceDialog}
                className="shrink-0 rounded border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </header>
            <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
              {recordLoading && <p role="status">Loading resource...</p>}
              {recordError && (
                <p role="alert" className="text-rose-700">
                  {recordError}
                </p>
              )}
              {resource && (
                <section
                  aria-label="Current resource JSON"
                  className="space-y-2"
                >
                  <h4 className="font-medium">Current resource</h4>
                  {resource.sandbox && (
                    <details>
                      <summary className="cursor-pointer text-sm text-slate-700">
                        Sandbox metadata
                      </summary>
                      <pre className="mt-2 overflow-auto whitespace-pre-wrap break-all rounded bg-slate-50 p-3 text-xs">
                        {JSON.stringify(resource.sandbox, null, 2)}
                      </pre>
                    </details>
                  )}
                  <pre className="max-h-[45vh] overflow-auto whitespace-pre-wrap break-all rounded border border-slate-200 bg-slate-50 p-3 text-xs">
                    {JSON.stringify(resource.resource, null, 2)}
                  </pre>
                </section>
              )}
              <section
                aria-label="Resource version history"
                className="space-y-2"
              >
                <h4 className="font-medium">Version history</h4>
                {historyLoading && <p role="status">Loading versions...</p>}
                {historyError && (
                  <p role="alert" className="text-rose-700">
                    {historyError}
                  </p>
                )}
                {history && (history.entry || []).length === 0 && (
                  <p className="text-sm text-slate-600">
                    No versions available.
                  </p>
                )}
                {history?.entry?.map((entry, index) => (
                  <details
                    key={index}
                    className="border-b border-slate-200 py-2"
                  >
                    <summary className="cursor-pointer break-all text-sm">
                      Version {entry.sandbox?.versionId || String(index + 1)}
                      {entry.sandbox?.action && ` · ${entry.sandbox.action}`}
                      {entry.sandbox?.runKind && ` · ${entry.sandbox.runKind}`}
                      {entry.sandbox?.runId && ` · ${entry.sandbox.runId}`}
                    </summary>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded bg-slate-50 p-3 text-xs">
                      {JSON.stringify(entry, null, 2)}
                    </pre>
                  </details>
                ))}
              </section>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export function SandboxDataBrowser(props: SandboxDataBrowserProps) {
  return <Browser key={props.changeSetId} {...props} />;
}

export default SandboxDataBrowser;
