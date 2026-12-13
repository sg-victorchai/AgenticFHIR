import type { ReactNode } from 'react';
import type { ServiceChangeSet } from '../../services/serviceChangeSetService';
import OperationGroupsManager from '../common/OperationGroupsManager';
import EmailTemplateManager from '../common/EmailTemplateManager';
import WorkflowDefinitionEditor from '../common/WorkflowDefinitionEditor';
import WorkflowsList from '../common/WorkflowsList';

export default function ChangeSetAutomation({
  current,
  progress,
  operationGroupsOpen,
  templatesOpen,
  workflowsOpen,
  workflowId,
  canEditWorkflow,
  onToggle,
  onOpenWorkflow,
  onBackFromWorkflow,
  onWorkflowDirty,
  onChanged,
}: {
  current: ServiceChangeSet;
  progress: ReactNode;
  operationGroupsOpen: boolean;
  templatesOpen: boolean;
  workflowsOpen: boolean;
  workflowId: string | null;
  canEditWorkflow: boolean;
  onToggle: (section: 'operation-groups' | 'templates' | 'workflows') => void;
  onOpenWorkflow: (id: string) => void;
  onBackFromWorkflow: () => void;
  onWorkflowDirty: (dirty: boolean) => void;
  onChanged: () => void;
}) {
  const toggleClass = 'text-sm font-semibold text-cyan-800 underline';
  return (
    <section aria-label="Workflows and templates" className="space-y-5">
      {progress}
      <div className="border-t border-slate-200 pt-4">
        <button
          type="button"
          aria-expanded={operationGroupsOpen}
          onClick={() => onToggle('operation-groups')}
          className={toggleClass}
        >
          {operationGroupsOpen ? 'Hide operation groups' : 'Operation groups'}
        </button>
        {operationGroupsOpen && (
          <div className="mt-3">
            <OperationGroupsManager />
          </div>
        )}
      </div>
      <div className="border-t border-slate-200 pt-4">
        <button
          type="button"
          aria-expanded={templatesOpen}
          onClick={() => onToggle('templates')}
          className={toggleClass}
        >
          {templatesOpen ? 'Hide email templates' : 'Email templates'}
        </button>
        {templatesOpen && (
          <EmailTemplateManager
            changeSetId={current.serviceChangeSetId}
            items={current.items || []}
            canEdit={Boolean(current.permissions?.canEdit)}
            allowPlatformOverride
            onChanged={onChanged}
          />
        )}
      </div>
      <div className="border-t border-slate-200 pt-4">
        <button
          type="button"
          aria-expanded={workflowsOpen}
          onClick={() => onToggle('workflows')}
          className={toggleClass}
        >
          {workflowsOpen ? 'Hide workflows' : 'Workflows'}
        </button>
        {workflowsOpen && (
          <div className="mt-3">
            {workflowId ? (
              <WorkflowDefinitionEditor
                changeSetId={current.serviceChangeSetId}
                workflowId={workflowId}
                canEdit={canEditWorkflow}
                onDirtyChange={onWorkflowDirty}
                onBack={onBackFromWorkflow}
                onChanged={onChanged}
              />
            ) : (
              <WorkflowsList
                changeSetId={current.serviceChangeSetId}
                items={current.items || []}
                onOpenWorkflow={onOpenWorkflow}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
