import type { ReactNode } from 'react';
import SandboxTestCaseManager from '../common/SandboxTestCaseManager';
import SandboxTestsPanel from '../common/SandboxTestsPanel';

export default function ChangeSetSandboxTests({
  changeSetId,
  revision,
  progress,
  canEdit,
  maintenanceOpen,
  onToggleMaintenance,
  onCasesChanged,
  onResultsChanged,
}: {
  changeSetId: string;
  revision: number;
  progress: ReactNode;
  canEdit: boolean;
  maintenanceOpen: boolean;
  onToggleMaintenance: () => void;
  onCasesChanged: () => void;
  onResultsChanged: () => void;
}) {
  return (
    <section aria-label="Sandbox tests" className="space-y-5">
      {progress}
      <div className="flex justify-end border-b border-slate-200 pb-3">
        <button
          type="button"
          aria-expanded={maintenanceOpen}
          onClick={onToggleMaintenance}
          className="text-sm font-semibold text-cyan-800 underline"
        >
          {maintenanceOpen ? 'Hide test maintenance' : 'Manage test cases'}
        </button>
      </div>
      {maintenanceOpen && (
        <SandboxTestCaseManager
          changeSetId={changeSetId}
          canEdit={canEdit}
          onChanged={onCasesChanged}
        />
      )}
      <SandboxTestsPanel
        key={`${changeSetId}:${revision}`}
        changeSetId={changeSetId}
        canEdit={canEdit}
        onChanged={onResultsChanged}
      />
    </section>
  );
}
