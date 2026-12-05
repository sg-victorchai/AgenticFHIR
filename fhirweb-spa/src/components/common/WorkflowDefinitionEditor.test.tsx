import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WorkflowDefinitionEditor from './WorkflowDefinitionEditor';
import {
  readWorkflowDefinition,
  saveWorkflowDefinition,
} from '../../services/workflowEditorService';

vi.mock('../../services/auth/oidc', () => ({
  getAuthenticatedHeaders: vi.fn(async (headers) => ({
    ...headers,
    Authorization: 'Bearer test-token',
  })),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('workflow editor sandbox service', () => {
  it('uses authenticated sandbox headers and refuses unsafe writes', async () => {
    const workflow = { resourceType: 'WorkflowDefinition', id: 'one' };
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify(workflow)),
    );
    vi.stubGlobal('fetch', fetchMock);
    await readWorkflowDefinition('set-1', 'one');
    await saveWorkflowDefinition('set-1', 'one', true, workflow);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'PUT',
      headers: { 'X-Sandbox-ID': 'set-1', Authorization: 'Bearer test-token' },
    });
    await expect(
      saveWorkflowDefinition(' ', 'one', true, workflow),
    ).rejects.toThrow('change set');
    expect(() =>
      saveWorkflowDefinition('set-1', 'one', false, workflow),
    ).toThrow('not permitted');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

const fixture = () => ({
  resourceType: 'WorkflowDefinition',
  id: 'one',
  title: 'Original',
  extra: { unknown: true },
  stage: [
    {
      stageId: 'draft',
      label: 'Draft',
      stageExpression: "Patient.status = 'draft'",
      uiHint: { icon: 'file', terminal: false },
      customStage: { keep: 1 },
      action: [
        {
          actionId: 'submit',
          actionType: 'transition',
          label: 'Submit',
          toStage: 'done',
          requiredRole: ['Nurse'],
          guard: ['keep'],
          prerequisite: [
            { checkQuery: 'Observation?subject={subjectId}', custom: true },
          ],
          conditionalToStage: [
            {
              conditionQuery: 'Patient?active=true',
              toStage: 'done',
              fhirMutation: [
                { mutationType: 'operation', expression: 'untouched' },
              ],
            },
          ],
          fhirMutation: [
            {
              sequenceNumber: 1,
              mutationType: 'fhirpath',
              expression: "Patient.status = 'active'",
              custom: 'keep',
            },
            {
              sequenceNumber: 2,
              mutationType: 'operation',
              expression: 'keep operation',
            },
          ],
          customAction: { keep: true },
        },
        {
          actionId: 'cancel',
          actionType: 'transition',
          label: 'Cancel',
          toStage: 'done',
          requiredRole: ['Doctor'],
        },
        {
          actionId: 'open',
          actionType: 'navigate',
          label: 'Open',
          navigationKey: 'notes',
          custom: 'keep',
        },
      ],
    },
    {
      stageId: 'done',
      label: 'Done',
      stageExpression: "Patient.status = 'done'",
      uiHint: { terminal: true },
    },
  ],
});

describe('WorkflowDefinitionEditor', () => {
  it('accepts omitted empty recognition expressions on newly saved stages', async () => {
    let saved: any;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          saved = JSON.parse(String(init.body));
          return new Response('{}');
        }
        const result = saved ? structuredClone(saved) : fixture();
        if (saved) delete result.stage[result.stage.length - 1].stageExpression;
        return new Response(JSON.stringify(result));
      }),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.click(screen.getByRole('button', { name: 'Add stage' }));
    fireEvent.change(screen.getByLabelText('Stage label'), {
      target: { value: 'Review' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'saved to the change set',
    );
  });
  it('recognizes uppercase deadline actions and requires an escalation target', async () => {
    const original = fixture();
    Object.assign(original.stage[0], {
      stageType: 'approval',
      approvalConfig: {
        group: 'PO_TECH_REVIEW',
        toStage: 'done',
        rejectStage: 'done',
        deadlineDuration: 'P7D',
        onDeadline: 'ESCALATE',
      },
    });
    const fetchMock = vi.fn(
      async (url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify(
            String(url).includes('/api/admin/operation-groups') ? [] : original,
          ),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    expect(screen.getByLabelText('On deadline')).toHaveValue('escalate');
    expect(screen.getByLabelText('Escalate to operation group')).toBeInvalid();
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(
      fetchMock.mock.calls.every(([, init]) => !init || init.method !== 'PUT'),
    ).toBe(true);
  });
  it('saves approval stage configuration through the existing workflow endpoint', async () => {
    const original = fixture();
    let saved: any;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        if (String(url).includes('/api/admin/operation-groups'))
          return new Response(
            JSON.stringify([
              {
                groupCode: 'finance-approver',
                displayName: 'Finance Approvers',
                active: true,
              },
            ]),
          );
        if (init?.method === 'PUT') {
          saved = JSON.parse(String(init.body));
          return new Response('{}');
        }
        return new Response(JSON.stringify(saved || original));
      }),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    const stage = screen.getByRole('group', { name: /^Stage 1 ·/ });
    fireEvent.change(within(stage).getByLabelText('Stage type'), {
      target: { value: 'approval' },
    });
    fireEvent.change(
      within(stage).getByLabelText('Assigned user or FHIRPath'),
      { target: { value: 'practitioner-abc' } },
    );
    fireEvent.change(within(stage).getByLabelText('Approve to stage'), {
      target: { value: 'done' },
    });
    fireEvent.change(within(stage).getByLabelText('Reject to stage'), {
      target: { value: 'done' },
    });
    await within(stage).findByRole('option', { name: 'Finance Approvers' });
    fireEvent.change(within(stage).getByLabelText('Approval group'), {
      target: { value: 'finance-approver' },
    });
    fireEvent.change(within(stage).getByLabelText('Deadline duration'), {
      target: { value: 'P7D' },
    });
    fireEvent.change(within(stage).getByLabelText('On deadline'), {
      target: { value: 'auto-reject' },
    });
    fireEvent.change(
      within(stage).getByLabelText('Action to fire on deadline'),
      {
        target: { value: 'submit' },
      },
    );
    fireEvent.click(within(stage).getByLabelText('Allow approver comments'));
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'saved to the change set',
    );
    expect(saved.stage[0]).toMatchObject({
      stageType: 'approval',
      approvalConfig: {
        assignedTo: { value: 'practitioner-abc' },
        group: 'finance-approver',
        toStage: 'done',
        rejectStage: 'done',
        deadlineDuration: 'P7D',
        onDeadline: 'auto-reject',
        onDeadlineActionId: 'submit',
        allowComment: false,
      },
    });
    expect(saved.stage[0].customStage).toEqual({ keep: 1 });
  });
  it('rejects incomplete writes on a non-selected stage', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify(fixture())),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.click(screen.getAllByRole('button', { name: 'Add write' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Edit stage: Done' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A target resource type is required',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('saves transition related writes without changing conditional routes', async () => {
    const original = fixture();
    let saved: any;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          saved = JSON.parse(String(init.body));
          return new Response('{}');
        }
        return new Response(JSON.stringify(saved || original));
      }),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    const stage = screen.getByRole('group', { name: /^Stage 1 ·/ });
    fireEvent.click(
      within(stage).getAllByRole('button', { name: 'Add write' })[0],
    );
    fireEvent.change(within(stage).getByLabelText('Target resource type'), {
      target: { value: 'Observation' },
    });
    fireEvent.click(within(stage).getByRole('button', { name: 'Add mapping' }));
    fireEvent.change(within(stage).getByLabelText('Target path 1'), {
      target: { value: 'status' },
    });
    fireEvent.change(within(stage).getByLabelText('Source type 1'), {
      target: { value: 'value' },
    });
    fireEvent.change(within(stage).getByLabelText('Literal value 1'), {
      target: { value: 'final' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'saved to the change set',
    );
    expect(saved.stage[0].action[0].relatedWrites).toEqual([
      {
        resourceType: 'Observation',
        operation: 'create',
        mapping: [{ target: 'status', value: 'final' }],
      },
    ]);
    expect(saved.stage[0].action[0].conditionalToStage).toEqual(
      original.stage[0].action![0].conditionalToStage,
    );
    expect(saved.stage[0].action[0].customAction).toEqual({ keep: true });
  });
  it('edits related writes on the selected conditional branch and preserves route metadata', async () => {
    const original = fixture();
    let saved: any;
    original.stage[0].action![0].conditionalToStage![0] = {
      conditionQuery: 'Patient?active=true',
      toStage: 'done',
      fhirMutation: [{ mutationType: 'operation', expression: 'untouched' }],
    };
    Object.assign(original.stage[0].action![0].conditionalToStage![0], {
      branchId: 'patient-active',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          saved = JSON.parse(String(init.body));
          return new Response('{}');
        }
        return new Response(JSON.stringify(saved || original));
      }),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    const stage = screen.getByRole('group', { name: /^Stage 1 ·/ });
    fireEvent.click(
      within(stage).getByRole('button', { name: 'Add branch mutation' }),
    );
    fireEvent.change(within(stage).getByLabelText('Branch mutation 2'), {
      target: { value: 'Patient.active = true' },
    });
    fireEvent.click(
      within(stage).getByRole('button', { name: 'Add branch write' }),
    );
    fireEvent.change(within(stage).getByLabelText('Target resource type'), {
      target: { value: 'Observation' },
    });
    fireEvent.click(within(stage).getByRole('button', { name: 'Add mapping' }));
    fireEvent.change(within(stage).getByLabelText('Target path 1'), {
      target: { value: 'status' },
    });
    fireEvent.change(within(stage).getByLabelText('Source type 1'), {
      target: { value: 'value' },
    });
    fireEvent.change(within(stage).getByLabelText('Literal value 1'), {
      target: { value: 'final' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'saved to the change set',
    );
    expect(saved.stage[0].action[0].conditionalToStage[0]).toMatchObject({
      branchId: 'patient-active',
      fhirMutation: [
        { mutationType: 'operation', expression: 'untouched' },
        {
          sequenceNumber: 1,
          mutationType: 'fhirpath',
          expression: 'Patient.active = true',
        },
      ],
      relatedWrites: [
        {
          resourceType: 'Observation',
          operation: 'create',
          mapping: [{ target: 'status', value: 'final' }],
        },
      ],
    });
  });
  it('warns and keeps the local draft if the server restores a removed transition', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify(fixture())),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove transition' })[1],
    );
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Remove transition',
      }),
    );
    expect(screen.queryByText(/draft → done · Cancel/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(
      await screen.findByText(/server did not retain all changed fields/),
    ).toBeInTheDocument();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    expect(screen.queryByText(/draft → done · Cancel/)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('removes a later stage transition from the overview and retains the removal after save and reopen', async () => {
    const data = fixture();
    data.stage[1].action = [
      {
        actionId: 'complete',
        actionType: 'transition',
        label: 'Complete',
        toStage: 'draft',
        requiredRole: [],
      },
      {
        actionId: 'cancel-later',
        actionType: 'transition',
        label: 'Cancel',
        toStage: 'draft',
        requiredRole: [],
      },
    ];
    let stored = structuredClone(data);
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') stored = JSON.parse(String(init.body));
        return new Response(JSON.stringify(stored));
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    const props = {
      changeSetId: 'draft',
      workflowId: 'one',
      canEdit: true,
      onBack: vi.fn(),
    };
    const { unmount } = render(<WorkflowDefinitionEditor {...props} />);
    await screen.findByDisplayValue('Original');
    const overview = screen.getByRole('region', { name: 'Workflow overview' });
    fireEvent.click(
      within(overview).getByRole('button', { name: 'Edit stage: Done' }),
    );
    expect(
      within(overview).getByText(/done → draft · Cancel/),
    ).toBeInTheDocument();
    expect(
      within(overview).getByText(/draft → done · Cancel/),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Remove transition' })[1],
    );
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Remove "Cancel" from Done to draft');
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Remove transition' }),
    );
    expect(within(overview).queryByText(/done → draft · Cancel/)).toBeNull();
    expect(
      within(overview).getByText(/draft → done · Cancel/),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Save to change set');
    expect(screen.getAllByLabelText('Transition ID')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(
      await screen.findByText('Workflow definition saved to the change set.'),
    ).toBeInTheDocument();
    expect(stored.stage[1].action?.map((action) => action.actionId)).toEqual([
      'complete',
    ]);
    unmount();
    render(<WorkflowDefinitionEditor {...props} />);
    const reloadedOverview = await screen.findByRole('region', {
      name: 'Workflow overview',
    });
    expect(
      within(reloadedOverview).queryByText(/done → draft · Cancel/),
    ).toBeNull();
    expect(
      within(reloadedOverview).getByText(/draft → done · Cancel/),
    ).toBeInTheDocument();
    expect(
      within(reloadedOverview).getByText(/done → draft · Complete/),
    ).toBeInTheDocument();
  });
  it('confirms transition removal in an in-app dialog and keeps it on cancel', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(fixture()))),
    );
    const nativeConfirm = vi.spyOn(window, 'confirm');
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    const remove = screen.getAllByRole('button', {
      name: 'Remove transition',
    })[0];
    remove.focus();
    fireEvent.click(remove);
    let dialog = screen.getByRole('alertdialog', {
      name: 'Remove transition?',
    });
    expect(dialog).toHaveTextContent('Submit');
    expect(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    ).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(remove).toHaveFocus();
    expect(screen.getAllByLabelText('Transition ID')).toHaveLength(2);
    fireEvent.click(remove);
    dialog = screen.getByRole('alertdialog', { name: 'Remove transition?' });
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Remove transition' }),
    );
    expect(screen.getAllByLabelText('Transition ID')).toHaveLength(1);
    expect(screen.getByLabelText('Transition ID')).toHaveValue('cancel');
    expect(nativeConfirm).not.toHaveBeenCalled();
  });
  it('keeps the selected stage and all editor fields synchronized while moving it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(fixture()))),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    const overview = screen.getByRole('region', { name: 'Workflow overview' });
    fireEvent.change(screen.getByLabelText('Stage label'), {
      target: { value: 'Draft edited' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Move stage down' }));
    expect(
      within(overview).getByRole('button', {
        name: 'Edit stage: Draft edited',
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Stage ID')).toHaveValue('draft');
    expect(screen.getByLabelText('Stage label')).toHaveValue('Draft edited');
    expect(screen.getByLabelText('Recognition expression')).toHaveValue(
      "Patient.status = 'draft'",
    );
    expect(screen.getAllByLabelText('Transition ID')[0]).toHaveValue('submit');
    fireEvent.click(screen.getByRole('button', { name: 'Move stage up' }));
    expect(
      within(overview).getByRole('button', {
        name: 'Edit stage: Draft edited',
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Stage ID')).toHaveValue('draft');
    expect(screen.getByLabelText('Stage label')).toHaveValue('Draft edited');
    expect(screen.getByLabelText('Recognition expression')).toHaveValue(
      "Patient.status = 'draft'",
    );
    expect(screen.getAllByLabelText('Transition ID')[0]).toHaveValue('submit');
  });
  it('reports unsaved state to the parent and clears it after saving', async () => {
    let saved: unknown;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          saved = JSON.parse(String(init.body));
          return new Response('{}');
        }
        return new Response(JSON.stringify(saved || fixture()));
      }),
    );
    const onDirtyChange = vi.fn();
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
        onDirtyChange={onDirtyChange}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Changed' },
    });
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });
  it('updates the live overview, selects stages and confirms before discarding', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(fixture()))),
    );
    const onBack = vi.fn();
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={onBack}
      />,
    );
    await screen.findByDisplayValue('Original');
    const overview = screen.getByRole('region', { name: 'Workflow overview' });
    fireEvent.change(screen.getByLabelText('Stage label'), {
      target: { value: 'Preparing' },
    });
    expect(
      within(overview).getByRole('button', { name: 'Edit stage: Preparing' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    fireEvent.click(
      within(overview).getByRole('button', { name: 'Edit stage: Done' }),
    );
    expect(screen.getByLabelText('Stage ID')).toHaveValue('done');
    expect(
      screen.getByRole('button', { name: 'Edit', pressed: true }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Cancel',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Discard changes',
      }),
    );
    expect(onBack).toHaveBeenCalledTimes(1);
  });
  it('accepts server-managed version and timestamp changes on read-back', async () => {
    let saved: any;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          saved = JSON.parse(String(init.body));
          return new Response('{}');
        }
        return new Response(
          JSON.stringify(
            saved
              ? {
                  ...saved,
                  meta: { versionId: '2', lastUpdated: '2026-11-26T00:00:00Z' },
                }
              : { ...fixture(), meta: { versionId: '1' } },
          ),
        );
      }),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Updated' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'saved to the change set',
    );
  });
  it('warns when the server strips unchanged workflow content during a save', async () => {
    let reads = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') return new Response('{}');
        reads += 1;
        const result = fixture();
        if (reads > 1) {
          result.title = 'Updated';
          delete (result.stage[0].action![0] as { prerequisite?: unknown })
            .prerequisite;
        }
        return new Response(JSON.stringify(result));
      }),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Updated' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'did not retain',
    );
  });
  it('edits multiple transitions while preserving unsupported content and verifies the saved resource', async () => {
    const original = fixture();
    let saved: unknown;
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          saved = JSON.parse(String(init.body));
          return new Response('{}');
        }
        return new Response(JSON.stringify(saved || original));
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    const onChanged = vi.fn();
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
        onChanged={onChanged}
      />,
    );
    expect(await screen.findByDisplayValue('Original')).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: /^Stage 1 ·/ })).getByRole(
        'button',
        { name: 'Add stage' },
      ),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Updated' },
    });
    const stage = screen.getByRole('group', { name: /^Stage 1 ·/ });
    fireEvent.change(within(stage).getByLabelText('Stage label'), {
      target: { value: 'In progress' },
    });
    const labels = within(stage).getAllByLabelText('Transition label');
    fireEvent.change(labels[0], { target: { value: 'Send' } });
    fireEvent.change(labels[1], { target: { value: 'Stop' } });
    fireEvent.change(within(stage).getByLabelText('Mutation 1'), {
      target: { value: "Patient.status = 'sent'" },
    });
    fireEvent.change(within(stage).getAllByLabelText('Role 1')[0], {
      target: { value: 'Clerk' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'saved to the change set',
    );
    const expected = fixture();
    expected.title = 'Updated';
    expected.stage[0].label = 'In progress';
    expected.stage[0].action![0].label = 'Send';
    expected.stage[0].action![1].label = 'Stop';
    expected.stage[0].action![0].requiredRole![0] = 'Clerk';
    expected.stage[0].action![0].fhirMutation![0].expression =
      "Patient.status = 'sent'";
    expect(saved).toEqual(expected);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const [, init] of fetchMock.mock.calls)
      expect(init?.headers).toMatchObject({
        'X-Sandbox-ID': 'draft',
        Authorization: 'Bearer test-token',
      });
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Read-only action')).toBeInTheDocument();
  });

  it('adds and reorders stages and transitions, and confirms removal of a targeted stage', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify(fixture())),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.click(screen.getByRole('button', { name: 'Add stage' }));
    expect(screen.getByDisplayValue('stage-1')).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole('group', { name: /^Stage 3 ·/ })).getByRole(
        'button',
        { name: 'Move stage up' },
      ),
    );
    expect(
      within(screen.getByRole('group', { name: /^Stage 2 ·/ })).getByLabelText(
        'Stage ID',
      ),
    ).toHaveValue('stage-1');
    fireEvent.click(
      within(screen.getByRole('group', { name: /^Stage 2 ·/ })).getByRole(
        'button',
        { name: 'Add transition' },
      ),
    );
    expect(
      within(screen.getByRole('group', { name: /^Stage 2 ·/ })).getByLabelText(
        'Transition ID',
      ),
    ).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Edit stage: Done' }));
    fireEvent.click(
      within(screen.getByRole('group', { name: /^Stage 3 ·/ })).getByRole(
        'button',
        { name: 'Remove stage' },
      ),
    );
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Cancel',
      }),
    );
    expect(
      within(screen.getByRole('group', { name: /^Stage 3 ·/ })).getByLabelText(
        'Stage ID',
      ),
    ).toHaveValue('done');
    fireEvent.click(
      within(screen.getByRole('group', { name: /^Stage 3 ·/ })).getByRole(
        'button',
        { name: 'Remove stage' },
      ),
    );
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Remove stage',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'existing target stage',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('allows adding the first stage to an empty workflow', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response(JSON.stringify({ ...fixture(), stage: [] })),
      ),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.click(screen.getByRole('button', { name: 'Add stage' }));
    expect(screen.getByLabelText('Stage ID')).toHaveValue('stage-1');
    expect(
      within(screen.getByRole('group', { name: /^Stage 1 ·/ })).getByRole(
        'button',
        { name: 'Add stage' },
      ),
    ).toBeInTheDocument();
  });

  it('blocks duplicate IDs and missing targets', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(fixture()))),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    const stage = screen.getByRole('group', { name: /^Stage 1 ·/ });
    fireEvent.change(within(stage).getAllByLabelText('Transition ID')[1], {
      target: { value: 'submit' },
    });
    fireEvent.change(within(stage).getAllByLabelText('Target stage ID')[1], {
      target: { value: 'missing' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Action IDs must be unique',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'existing target stage',
    );
  });

  it('creates a transition with a role and FHIRPath mutation', async () => {
    let saved: any;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT') {
          saved = JSON.parse(String(init.body));
          return new Response('{}');
        }
        return new Response(JSON.stringify(saved || fixture()));
      }),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.click(screen.getByRole('button', { name: 'Edit stage: Done' }));
    const stage = screen.getByRole('group', { name: /^Stage 2 ·/ });
    fireEvent.click(
      within(stage).getByRole('button', { name: 'Add transition' }),
    );
    fireEvent.change(within(stage).getByLabelText('Transition ID'), {
      target: { value: 'reopen' },
    });
    fireEvent.change(within(stage).getByLabelText('Transition label'), {
      target: { value: 'Reopen' },
    });
    fireEvent.change(within(stage).getByLabelText('Target stage ID'), {
      target: { value: 'draft' },
    });
    fireEvent.click(within(stage).getByRole('button', { name: 'Add role' }));
    fireEvent.change(within(stage).getByLabelText('Role 1'), {
      target: { value: 'Nurse' },
    });
    fireEvent.click(
      within(stage).getByRole('button', { name: 'Add mutation' }),
    );
    fireEvent.change(within(stage).getByLabelText('Mutation 1'), {
      target: { value: "Patient.status = 'draft'" },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'saved to the change set',
    );
    expect(saved.stage[1].action).toEqual([
      {
        actionId: 'reopen',
        actionType: 'transition',
        label: 'Reopen',
        toStage: 'draft',
        requiredRole: ['Nurse'],
        fhirMutation: [
          {
            sequenceNumber: 1,
            mutationType: 'fhirpath',
            expression: "Patient.status = 'draft'",
          },
        ],
      },
    ]);
  });

  it('does not apply an old save result after switching workflows', async () => {
    let finishPut: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn(
      async (url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PUT')
          return new Promise<Response>((resolve) => {
            finishPut = resolve;
          });
        return new Response(
          JSON.stringify(
            String(url).endsWith('/two')
              ? { ...fixture(), id: 'two', title: 'Second' }
              : fixture(),
          ),
        );
      },
    );
    vi.stubGlobal('fetch', fetchMock);
    const onChanged = vi.fn();
    const { rerender } = render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
        onChanged={onChanged}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    await waitFor(() => expect(finishPut).toBeDefined());
    rerender(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="two"
        canEdit
        onBack={vi.fn()}
        onChanged={onChanged}
      />,
    );
    expect(await screen.findByDisplayValue('Second')).toBeInTheDocument();
    rerender(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
        onChanged={onChanged}
      />,
    );
    expect(await screen.findByDisplayValue('Original')).toBeInTheDocument();
    await act(async () => {
      finishPut!(new Response('{}'));
    });
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.getByDisplayValue('Original')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('blocks duplicate stage IDs from the server', async () => {
    const workflow = fixture();
    workflow.stage[1].stageId = 'draft';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(workflow))),
    );
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.click(screen.getByRole('button', { name: /^Edit$/ }));
    fireEvent.submit(
      screen
        .getByRole('button', { name: 'Save to change set' })
        .closest('form')!,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Stage IDs must be unique',
    );
  });

  it('prevents editing without permission or a sandbox', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify(fixture())),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit={false}
        onBack={vi.fn()}
      />,
    );
    expect(
      await screen.findByRole('region', { name: 'Workflow overview' }),
    ).toHaveTextContent('Original');
    expect(screen.queryByLabelText('Title')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Save to change set' }),
    ).not.toBeInTheDocument();
    rerender(
      <WorkflowDefinitionEditor
        changeSetId=""
        workflowId="one"
        canEdit
        onBack={vi.fn()}
      />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'service change set',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows FHIR errors and does not report a failed PUT as saved', async () => {
    const fetchMock = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'PUT'
          ? new Response(
              JSON.stringify({ issue: [{ diagnostics: 'Invalid workflow' }] }),
              { status: 422 },
            )
          : new Response(JSON.stringify(fixture())),
    );
    vi.stubGlobal('fetch', fetchMock);
    const onChanged = vi.fn();
    render(
      <WorkflowDefinitionEditor
        changeSetId="draft"
        workflowId="one"
        canEdit
        onBack={vi.fn()}
        onChanged={onChanged}
      />,
    );
    await screen.findByDisplayValue('Original');
    fireEvent.click(screen.getByRole('button', { name: 'Save to change set' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid workflow',
    );
    expect(onChanged).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(['mismatch', 'failure'])(
    'warns when read-back reports %s after a successful PUT',
    async (mode) => {
      let count = 0;
      vi.stubGlobal(
        'fetch',
        vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
          if (init?.method === 'PUT') return new Response('{}');
          count += 1;
          if (count > 1 && mode === 'failure')
            return new Response(JSON.stringify({ message: 'Unavailable' }), {
              status: 503,
            });
          return new Response(JSON.stringify(fixture()));
        }),
      );
      const onChanged = vi.fn();
      render(
        <WorkflowDefinitionEditor
          changeSetId="draft"
          workflowId="one"
          canEdit
          onBack={vi.fn()}
          onChanged={onChanged}
        />,
      );
      await screen.findByDisplayValue('Original');
      fireEvent.change(screen.getByLabelText('Title'), {
        target: { value: 'Changed' },
      });
      fireEvent.click(
        screen.getByRole('button', { name: 'Save to change set' }),
      );
      expect(await screen.findByRole('status')).toHaveTextContent(
        mode === 'failure' ? 'read-back failed' : 'did not retain',
      );
      expect(onChanged).toHaveBeenCalledTimes(1);
    },
  );
});
