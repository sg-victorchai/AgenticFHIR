import { FormEvent, useState } from 'react';
import {
  createDraftAsset,
  DraftAssetError,
  DraftAssetInteraction,
  DraftAssetProblem,
  DraftAssetVersion,
} from '../../services/draftAssetService';

type Props = {
  changeSetId: string;
  onCreated: (resourceType: string) => void;
  onCancel: () => void;
};

const versions: DraftAssetVersion[] = ['R5', 'R4B'];
const interactionNames: DraftAssetInteraction[] = [
  'read',
  'create',
  'update',
  'search',
  'delete',
  'history',
];

export default function NewDraftAssetForm({
  changeSetId,
  onCreated,
  onCancel,
}: Props) {
  const [resourceType, setResourceType] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [fhirVersions, setFhirVersions] = useState<DraftAssetVersion[]>(['R5']);
  const [interactions, setInteractions] = useState<
    Record<DraftAssetInteraction, boolean>
  >({
    read: true,
    create: true,
    update: true,
    search: true,
    delete: false,
    history: false,
  });
  const [error, setError] = useState('');
  const [problems, setProblems] = useState<DraftAssetProblem[]>([]);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setProblems([]);
    const name = resourceType.trim();
    if (!changeSetId.trim()) {
      setError('An onboarding set is required.');
      return;
    }
    if (!/^[A-Z][A-Za-z0-9]*$/.test(name)) {
      setError(
        'Resource type must start with an uppercase letter and contain only letters and numbers.',
      );
      return;
    }
    if (fhirVersions.length === 0) {
      setError('Select at least one FHIR version.');
      return;
    }
    setBusy(true);
    try {
      await createDraftAsset(changeSetId, {
        resourceType: name,
        enabled,
        fhirVersions,
        interactions,
      });
      onCreated(name);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Unable to create draft asset.',
      );
      if (failure instanceof DraftAssetError) setProblems(failure.problems);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 text-sm">
      <h2 className="text-lg font-semibold">New draft asset</h2>
      <p className="text-slate-600">
        Drafts are available in this onboarding set's sandbox and go live for
        every tenant after admin review and approval. A custom resource type
        also requires a StructureDefinition, which must be drafted separately.
      </p>
      {!changeSetId.trim() && (
        <p className="text-rose-800">An onboarding set is required.</p>
      )}
      {error && (
        <div
          role="alert"
          className="border-l-4 border-rose-500 bg-rose-50 p-3 text-rose-800"
        >
          <p>{error}</p>
          {problems.length > 0 && (
            <ul className="mt-2 list-inside list-disc">
              {problems.map((problem, index) => (
                <li key={`${problem.path}-${index}`}>
                  {problem.path ? `${problem.path}: ` : ''}
                  {problem.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <label className="grid gap-1 font-medium">
        Resource type
        <input
          value={resourceType}
          onChange={(event) => setResourceType(event.target.value)}
          className="rounded border border-slate-300 p-2 font-normal"
        />
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
        />{' '}
        Enabled
      </label>
      <fieldset className="space-y-2">
        <legend className="font-medium">FHIR versions</legend>
        <div className="flex flex-wrap gap-4">
          {versions.map((version) => (
            <label key={version} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={fhirVersions.includes(version)}
                onChange={(event) =>
                  setFhirVersions((current) =>
                    event.target.checked
                      ? [...current, version]
                      : current.filter((value) => value !== version),
                  )
                }
              />{' '}
              {version}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="font-medium">Interactions</legend>
        <div className="flex flex-wrap gap-4">
          {interactionNames.map((interaction) => (
            <label key={interaction} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={interactions[interaction]}
                onChange={(event) =>
                  setInteractions((current) => ({
                    ...current,
                    [interaction]: event.target.checked,
                  }))
                }
              />{' '}
              {interaction}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded border border-slate-300 px-3 py-2 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || !changeSetId.trim()}
          className="rounded bg-cyan-800 px-3 py-2 text-white disabled:opacity-50"
        >
          {busy ? 'Creating...' : 'Create draft'}
        </button>
      </div>
    </form>
  );
}
