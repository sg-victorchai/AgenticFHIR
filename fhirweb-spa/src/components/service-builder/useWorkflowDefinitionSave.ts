import { useEffect, useRef, useState } from 'react';
import {
  readWorkflowDefinition,
  saveWorkflowDefinition,
  type WorkflowObject,
} from '../../services/workflowEditorService';
import { retained, validation, withoutServerVersion } from './workflowModel';

type Options = {
  changeSetId: string;
  workflowId: string;
  canEdit: boolean;
  scope: string;
  ready: boolean;
  onChanged?: () => void;
  onSaved: (workflow: WorkflowObject) => void;
};

export function useWorkflowDefinitionSave({
  changeSetId,
  workflowId,
  canEdit,
  scope,
  ready,
  onChanged,
  onSaved,
}: Options) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const scopeRef = useRef(scope);
  const generation = useRef(0);
  const activeSave = useRef<object | null>(null);
  scopeRef.current = scope;

  useEffect(() => {
    generation.current += 1;
    activeSave.current = null;
    setIsSaving(false);
    setError('');
    setNotice('');
    return () => {
      generation.current += 1;
      activeSave.current = null;
    };
  }, [scope]);

  const save = async (workflow: WorkflowObject, original: WorkflowObject) => {
    if (
      !canEdit ||
      !changeSetId?.trim() ||
      !ready ||
      activeSave.current ||
      !workflow ||
      !original
    )
      return;
    const errors = validation(workflow);
    if (errors.length) {
      setError(errors.join(' '));
      return;
    }
    const saveToken = {};
    activeSave.current = saveToken;
    const requestScope = scope;
    const requestGeneration = generation.current;
    const isCurrent = () =>
      scopeRef.current === requestScope &&
      generation.current === requestGeneration &&
      activeSave.current === saveToken;
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      await saveWorkflowDefinition(changeSetId, workflowId, canEdit, workflow);
      onChanged?.();
      if (!isCurrent()) return;
      try {
        const actual = await readWorkflowDefinition(changeSetId, workflowId);
        if (!isCurrent()) return;
        if (
          !retained(
            withoutServerVersion(original),
            withoutServerVersion(workflow),
            withoutServerVersion(actual),
          )
        )
          setNotice(
            'Warning: the server did not retain all changed fields. Inspect the saved workflow before continuing.',
          );
        else {
          setNotice('Workflow definition saved to the change set.');
          onSaved(actual);
        }
      } catch (failure) {
        if (!isCurrent()) return;
        setNotice(
          `Warning: the workflow was saved, but read-back failed: ${failure instanceof Error ? failure.message : 'Unable to read workflow.'}`,
        );
      }
    } catch (failure) {
      if (isCurrent())
        setError(
          failure instanceof Error
            ? failure.message
            : 'Unable to save workflow.',
        );
    } finally {
      if (activeSave.current === saveToken) {
        activeSave.current = null;
        if (
          scopeRef.current === requestScope &&
          generation.current === requestGeneration
        )
          setIsSaving(false);
      }
    }
  };

  return { isSaving, error, notice, setError, setNotice, save };
}
