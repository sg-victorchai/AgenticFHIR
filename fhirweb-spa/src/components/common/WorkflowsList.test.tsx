import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WorkflowsList from './WorkflowsList';
import {
  listConfiguredAssets,
  listSandboxWorkflowDefinitions,
} from '../../services/configuredAssetsService';

vi.mock('../../services/configuredAssetsService', () => ({
  listConfiguredAssets: vi.fn(),
  listSandboxWorkflowDefinitions: vi.fn(),
}));

const workflows = {
  resourceType: 'Bundle' as const,
  entry: [
    {
      resource: {
        resourceType: 'WorkflowDefinition' as const,
        id: 'one',
        title: 'Patient intake',
        identifier: [{ value: 'intake' }],
        status: 'active',
        stage: [{ stageId: 'start' }, { stageId: 'end' }],
      },
    },
    {
      resource: {
        resourceType: 'WorkflowDefinition' as const,
        id: 'two',
        title: 'Review',
        identifier: [{ value: 'shared' }],
        status: 'draft',
        stage: [],
      },
    },
    {
      resource: {
        resourceType: 'WorkflowDefinition' as const,
        id: 'three',
        title: 'Other review',
        identifier: [{ value: 'shared' }],
        status: 'active',
        stage: [],
      },
    },
    {
      resource: {
        resourceType: 'WorkflowDefinition' as const,
        title: 'Unidentified',
        stage: [],
      },
    },
  ],
};

beforeEach(() => {
  vi.mocked(listSandboxWorkflowDefinitions).mockResolvedValue(workflows);
  vi.mocked(listConfiguredAssets).mockResolvedValue([
    {
      resourceType: 'Patient',
      authoringSource: 'platform',
      enabled: true,
      fhirVersions: [],
      businessRuleCount: 0,
      workflowName: 'intake',
    },
    {
      resourceType: 'Observation',
      authoringSource: 'portal',
      enabled: true,
      fhirVersions: [],
      businessRuleCount: 0,
      workflowName: 'shared',
    },
  ]);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('WorkflowsList', () => {
  it('shows set items and pending deletions, with other workflows in a separate view', async () => {
    render(
      <WorkflowsList
        changeSetId="sandbox-1"
        onOpenWorkflow={vi.fn()}
        items={[
          {
            type: 'WORKFLOW_DEFINITION',
            key: 'one',
            action: 'CREATE',
            appliesToWhenLive: 'TENANT',
          },
          {
            type: 'WORKFLOW_DEFINITION',
            key: 'deleted',
            action: 'DELETE',
            appliesToWhenLive: 'TENANT',
          },
          {
            type: 'WORKFLOW_DEFINITION',
            key: 'missing',
            action: 'UPDATE',
            appliesToWhenLive: 'TENANT',
          },
        ]}
      />,
    );
    expect(await screen.findByText('Patient intake')).toBeInTheDocument();
    expect(screen.queryByText('Review')).toBeNull();
    expect(screen.getByText('deleted').parentElement).toHaveTextContent(
      'Pending deletion',
    );
    expect(screen.getByText('missing').parentElement).toHaveTextContent(
      'Details unavailable',
    );
    fireEvent.click(
      screen.getByLabelText('Show other available workflows (read-only)'),
    );
    expect(screen.getByText('Review')).toBeInTheDocument();
    expect(screen.queryByText('Patient intake')).toBeNull();
    expect(screen.queryByText('deleted')).toBeNull();
  });
  it('updates membership when change-set items refresh', async () => {
    const { rerender } = render(
      <WorkflowsList
        changeSetId="sandbox-1"
        onOpenWorkflow={vi.fn()}
        items={[]}
      />,
    );
    expect(
      await screen.findByText('No workflows found in this onboarding set.'),
    ).toBeInTheDocument();
    rerender(
      <WorkflowsList
        changeSetId="sandbox-1"
        onOpenWorkflow={vi.fn()}
        items={[
          {
            type: 'WORKFLOW_DEFINITION',
            key: 'one',
            action: 'CREATE',
            appliesToWhenLive: 'TENANT',
          },
        ]}
      />,
    );
    expect(screen.getByText('Patient intake')).toBeInTheDocument();
  });
  it('reads both sandbox lists, displays matching assets without guessing ownership, and opens by resource ID', async () => {
    const onOpenWorkflow = vi.fn();
    render(
      <WorkflowsList changeSetId="sandbox-1" onOpenWorkflow={onOpenWorkflow} />,
    );

    expect(await screen.findByText('Patient intake')).toBeTruthy();
    expect(listSandboxWorkflowDefinitions).toHaveBeenCalledWith('sandbox-1');
    expect(listConfiguredAssets).toHaveBeenCalledWith('sandbox-1');
    const intake = screen
      .getByText('Patient intake')
      .closest('li') as HTMLElement;
    expect(within(intake).getByText('intake')).toBeTruthy();
    expect(within(intake).getByText('2')).toBeTruthy();
    expect(within(intake).getByText('active')).toBeTruthy();
    expect(within(intake).getByText('Patient')).toBeTruthy();
    expect(screen.queryByText(/platform|portal/i)).toBeNull();
    const review = screen.getByText('Review').closest('li') as HTMLElement;
    expect(
      within(review).getByText('Unknown (duplicate identifier)'),
    ).toBeTruthy();
    expect(within(review).queryByText('Observation')).toBeNull();
    const unidentified = screen
      .getByText('Unidentified')
      .closest('li') as HTMLElement;
    expect(within(unidentified).getAllByText('Not provided')).toHaveLength(2);
    expect(within(unidentified).getByText('Unknown')).toBeTruthy();
    expect(
      within(unidentified).getByRole('button', { name: 'Open Unidentified' }),
    ).toBeDisabled();
    fireEvent.click(
      within(intake).getByRole('button', { name: 'Open Patient intake' }),
    );
    expect(onOpenWorkflow).toHaveBeenCalledWith('one');
  });

  it('filters by search and status', async () => {
    render(<WorkflowsList changeSetId="sandbox-1" onOpenWorkflow={vi.fn()} />);
    await screen.findByText('Patient intake');
    fireEvent.change(screen.getByLabelText('Search workflows'), {
      target: { value: 'patient' },
    });
    expect(screen.getByText('Patient intake')).toBeTruthy();
    expect(screen.queryByText('Review')).toBeNull();
    fireEvent.change(screen.getByLabelText('Status'), {
      target: { value: 'draft' },
    });
    expect(screen.getByText('No workflows found.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search workflows'), {
      target: { value: '' },
    });
    expect(screen.getByText('Review')).toBeTruthy();
    expect(screen.queryByText('Other review')).toBeNull();
  });

  it.each(['workflows', 'assets'])(
    'reports %s read failures',
    async (source) => {
      if (source === 'workflows')
        vi.mocked(listSandboxWorkflowDefinitions).mockRejectedValueOnce(
          new Error('Workflow read failed'),
        );
      else
        vi.mocked(listConfiguredAssets).mockRejectedValueOnce(
          new Error('Asset read failed'),
        );
      render(
        <WorkflowsList changeSetId="sandbox-1" onOpenWorkflow={vi.fn()} />,
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        source === 'workflows' ? 'Workflow read failed' : 'Asset read failed',
      );
    },
  );

  it('does not read outside a sandbox when the ID is empty', async () => {
    render(<WorkflowsList changeSetId="" onOpenWorkflow={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A sandbox ID is required.',
    );
    expect(listSandboxWorkflowDefinitions).not.toHaveBeenCalled();
    expect(listConfiguredAssets).not.toHaveBeenCalled();
  });

  it('ignores late responses from the previous sandbox', async () => {
    let resolvePrevious!: (value: typeof workflows) => void;
    vi.mocked(listSandboxWorkflowDefinitions).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePrevious = resolve;
        }),
    );
    const { rerender } = render(
      <WorkflowsList changeSetId="old" onOpenWorkflow={vi.fn()} />,
    );
    rerender(<WorkflowsList changeSetId="new" onOpenWorkflow={vi.fn()} />);
    expect(await screen.findByText('Patient intake')).toBeTruthy();
    expect(listSandboxWorkflowDefinitions).toHaveBeenLastCalledWith('new');
    expect(listConfiguredAssets).toHaveBeenLastCalledWith('new');
    resolvePrevious({ resourceType: 'Bundle', entry: [] });
    await Promise.resolve();
    expect(screen.getByText('Patient intake')).toBeTruthy();
  });
});
