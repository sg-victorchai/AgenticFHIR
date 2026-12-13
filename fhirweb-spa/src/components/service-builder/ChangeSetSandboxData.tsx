import type { ReactNode } from 'react';
import SandboxDataBrowser from '../common/SandboxDataBrowser';
import SandboxRequestConsole from '../common/SandboxRequestConsole';
import SandboxSeedManager from '../common/SandboxSeedManager';

export default function ChangeSetSandboxData({
  changeSetId,
  revision,
  progress,
  canEdit,
  canOpenSetup,
  dataOpen,
  consoleOpen,
  seedsOpen,
  onToggle,
  onOpenSetup,
  onChanged,
}: {
  changeSetId: string;
  revision: number;
  progress: ReactNode;
  canEdit: boolean;
  canOpenSetup: boolean;
  dataOpen: boolean;
  consoleOpen: boolean;
  seedsOpen: boolean;
  onToggle: (section: 'data' | 'console' | 'seeds') => void;
  onOpenSetup: () => void;
  onChanged: () => void;
}) {
  const toggleClass = 'text-sm font-semibold text-cyan-800 underline';
  return (
    <section aria-label="Sandbox test data" className="space-y-5">
      {progress}
      {canOpenSetup && (
        <button
          type="button"
          onClick={onOpenSetup}
          className="rounded border border-cyan-700 px-3 py-2 text-sm text-cyan-900"
        >
          Open AI setup
        </button>
      )}
      <div className="border-t border-slate-200 pt-4">
        <button
          type="button"
          aria-expanded={dataOpen}
          onClick={() => onToggle('data')}
          className={toggleClass}
        >
          {dataOpen ? 'Hide sandbox data' : 'Sandbox data'}
        </button>
        {dataOpen && (
          <div className="mt-3">
            <SandboxDataBrowser
              key={`${changeSetId}:${revision}`}
              changeSetId={changeSetId}
            />
          </div>
        )}
      </div>
      <div className="border-t border-slate-200 pt-4">
        <button
          type="button"
          aria-expanded={consoleOpen}
          onClick={() => onToggle('console')}
          className={toggleClass}
        >
          {consoleOpen ? 'Hide request console' : 'Request console'}
        </button>
        {consoleOpen && (
          <SandboxRequestConsole
            changeSetId={changeSetId}
            canEdit={canEdit}
            onChanged={onChanged}
          />
        )}
      </div>
      <div className="border-t border-slate-200 pt-4">
        <button
          type="button"
          aria-expanded={seedsOpen}
          onClick={() => onToggle('seeds')}
          className={toggleClass}
        >
          {seedsOpen ? 'Hide seed management' : 'Manage seeds'}
        </button>
        {seedsOpen && (
          <div className="mt-3">
            <SandboxSeedManager
              changeSetId={changeSetId}
              canEdit={canEdit}
              onChanged={onChanged}
            />
          </div>
        )}
      </div>
    </section>
  );
}
