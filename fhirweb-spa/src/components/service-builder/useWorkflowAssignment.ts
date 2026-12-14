import { useState } from 'react';
import {
  assignConfiguredAssetWorkflow,
  findWorkflowDefinition,
  listWorkflowDefinitions,
  removeConfiguredAssetWorkflow,
  type WorkflowDefinition,
} from '../../services/configuredAssetsService';

interface WorkflowAssignmentOptions {
  resourceType: string | null;
  workflowName?: string | null;
  changeSetId?: string;
  platformAssigned: boolean;
  onClose: () => void;
  onRefresh: () => void;
}

export function useWorkflowAssignment({
  resourceType,
  workflowName,
  changeSetId,
  platformAssigned,
  onClose,
  onRefresh,
}: WorkflowAssignmentOptions) {
  const [identifier, setIdentifier] = useState('');
  const [suggestions, setSuggestions] = useState<WorkflowDefinition[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [verified, setVerified] = useState<WorkflowDefinition | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const open = (initialIdentifier: string) => {
    setIdentifier(initialIdentifier);
    setVerified(null);
    setDialogError(null);
    setLoadingSuggestions(true);
    void listWorkflowDefinitions()
      .then(
        (bundle) => {
          setSuggestions(
            (bundle.entry || [])
              .map((entry) => entry.resource)
              .filter((resource): resource is WorkflowDefinition =>
                Boolean(resource),
              ),
          );
        },
        () => setSuggestions([]),
      )
      .finally(() => setLoadingSuggestions(false));
  };

  const updateIdentifier = (value: string) => {
    setIdentifier(value);
    setVerified(null);
    setDialogError(null);
  };

  const verify = async () => {
    const value = identifier.trim();
    if (!value) {
      setDialogError('WorkflowDefinition identifier is required.');
      setVerified(null);
      return;
    }
    setDialogError(null);
    setVerified(null);
    try {
      const bundle = await findWorkflowDefinition(value);
      const match = (bundle.entry || [])
        .map((entry) => entry.resource)
        .find((candidate) =>
          candidate?.identifier?.some(
            (entryIdentifier) => entryIdentifier.value === value,
          ),
        );
      if (!match) {
        setDialogError(
          `No WorkflowDefinition was found for identifier “${value}”.`,
        );
        return;
      }
      setVerified(match);
    } catch (failure) {
      setDialogError(
        failure instanceof Error
          ? failure.message
          : 'Unable to verify this workflow identifier.',
      );
    }
  };

  const save = async () => {
    if (!resourceType || !verified) return;
    setSaving(true);
    setDialogError(null);
    try {
      if (!changeSetId)
        throw new Error(
          'Choose an onboarding set before assigning a workflow.',
        );
      await assignConfiguredAssetWorkflow(
        resourceType,
        identifier.trim(),
        changeSetId,
      );
      onClose();
      setActionError(null);
      onRefresh();
    } catch (failure) {
      setDialogError(
        failure instanceof Error
          ? failure.message
          : 'Unable to assign this workflow.',
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!resourceType || !workflowName || platformAssigned) return;
    if (
      !window.confirm(
        `Remove the workflow assignment for ${resourceType}? The WorkflowDefinition itself will not be deleted.`,
      )
    )
      return;
    setSaving(true);
    setDialogError(null);
    try {
      if (!changeSetId)
        throw new Error('Choose an onboarding set before removing a workflow.');
      await removeConfiguredAssetWorkflow(resourceType, changeSetId);
      onRefresh();
    } catch (failure) {
      setActionError(
        failure instanceof Error
          ? failure.message
          : 'Unable to remove this workflow assignment.',
      );
    } finally {
      setSaving(false);
    }
  };

  return {
    identifier,
    setIdentifier: updateIdentifier,
    suggestions,
    loadingSuggestions,
    verified,
    dialogError,
    actionError,
    saving,
    open,
    close: onClose,
    verify,
    save,
    remove,
  };
}
