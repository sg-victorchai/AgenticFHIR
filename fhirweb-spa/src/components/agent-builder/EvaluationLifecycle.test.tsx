import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AgentBuilderPage from './AgentBuilderWorkspace';
import { agentBuilderService } from '../../services/agentBuilderService';

const fixtures = vi.hoisted(() => ({
  persona: {
    personaId: 'eval-persona',
    version: 'v1',
    name: 'Eval persona',
    personaType: 'AGENT',
    authoringSource: 'portal',
    lifecycleState: 'UAT_TRAINING',
  },
  scenario: {
    scenarioId: 'saved-1',
    personaId: 'eval-persona',
    scenarioName: 'Saved',
    scenarioType: 'AGENT',
    createdAt: '2026-12-12T10:00:00Z',
  },
  job: {
    seedJobId: 'seed-1',
    evalTenantId: 'isolated-eval',
    seedStatus: 'COMPLETED',
  },
}));
vi.mock('../../services/agentBuilderService', () => ({
  agentBuilderService: {
    listPersonas: vi.fn(async () => [fixtures.persona]),
    listMine: vi.fn(async () => [fixtures.persona]),
    listSessions: vi.fn(async () => []),
    listScenarios: vi.fn(async () => [fixtures.scenario]),
    listSeedJobs: vi.fn(async () => [fixtures.job]),
    getModels: vi.fn(async () => ({ models: [], defaultModelId: 'test' })),
    getPersona: vi.fn(async () => fixtures.persona),
    getScenario: vi.fn(async () => fixtures.scenario),
    listEvalRuns: vi.fn(async () => []),
    listEvalRunsForSeedJob: vi.fn(async () => []),
    submitEval: vi.fn(async () => ({ runId: 'run-1' })),
    getEval: vi.fn(async () => ({ runId: 'run-1', runStatus: 'COMPLETED' })),
    seedScenario: vi.fn(async () => fixtures.job),
    getSeedStatus: vi.fn(async () => fixtures.job),
    createScenario: vi.fn(async () => ({ scenarioId: 'saved-1' })),
  },
}));
vi.mock('./PreviousEvalData', () => ({
  default: ({
    onSubmit,
    onSeed,
    scenarioId,
  }: {
    onSubmit: (
      scenario: typeof fixtures.scenario,
      job: typeof fixtures.job,
    ) => Promise<void>;
    onSeed: (scenarioId: string) => void;
    scenarioId: string;
  }) => (
    <>
      <button onClick={() => void onSubmit(fixtures.scenario, fixtures.job)}>
        Reuse sandbox
      </button>
      <button onClick={() => onSeed(scenarioId)}>Retry seeding</button>
    </>
  ),
}));
vi.mock('./SavedScenarioPicker', () => ({
  default: ({
    onSelect,
  }: {
    onSelect: (scenario: typeof fixtures.scenario) => void;
  }) => (
    <button onClick={() => onSelect(fixtures.scenario)}>Select saved</button>
  ),
  ScenarioBlueprint: () => null,
}));
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(agentBuilderService.listEvalRuns).mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

async function openEvaluation() {
  render(
    <MemoryRouter>
      <AgentBuilderPage />
    </MemoryRouter>,
  );
  await screen.findByText('Eval persona');
  fireEvent.click(screen.getAllByRole('button', { name: 'Evaluations' })[0]);
  fireEvent.click(
    screen.getByRole('button', { name: /Open evaluations & previous data/ }),
  );
  await screen.findByRole('button', { name: 'Reuse sandbox' });
}

it('reuses the sandbox with no patient identity and polls until completion', async () => {
  await openEvaluation();
  vi.useFakeTimers();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Reuse sandbox' }));
  });
  expect(agentBuilderService.submitEval).toHaveBeenCalledWith({
    personaId: 'eval-persona',
    version: 'v1',
    scenarioId: 'saved-1',
    tenantId: 'default',
    evalTenantId: 'isolated-eval',
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  expect(agentBuilderService.getEval).toHaveBeenCalledWith('run-1');
  cleanup();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10000);
  });
  expect(agentBuilderService.getEval).toHaveBeenCalledTimes(1);
});

it('refuses duplicate submission for an already evaluated seed tenant', async () => {
  vi.mocked(agentBuilderService.listEvalRuns).mockResolvedValue([
    {
      runId: 'previous',
      personaId: 'eval-persona',
      personaVersion: 'v1',
      evalTenantId: 'isolated-eval',
      runStatus: 'COMPLETED',
      createdAt: '',
    },
  ]);
  await openEvaluation();
  fireEvent.click(screen.getByRole('button', { name: 'Reuse sandbox' }));
  expect(
    await screen.findByText(/This seeded data has already been submitted/),
  ).toBeTruthy();
  expect(agentBuilderService.submitEval).not.toHaveBeenCalled();
});

it('retains a created scenario after seed failure and retries without creating another', async () => {
  vi.mocked(agentBuilderService.seedScenario).mockRejectedValueOnce(
    new Error('Seed unavailable'),
  );
  await openEvaluation();
  fireEvent.click(
    screen.getByRole('button', { name: 'Create a different scenario' }),
  );
  fireEvent.change(screen.getByLabelText('Evaluation name'), {
    target: { value: 'HITL cohort' },
  });
  fireEvent.change(screen.getByLabelText('Test patient population'), {
    target: { value: 'Synthetic cohort' },
  });
  fireEvent.change(screen.getByLabelText('Group name'), {
    target: { value: 'Synthetic patients' },
  });
  fireEvent.change(screen.getByLabelText(/Question to ask the agent/), {
    target: { value: 'Check care gaps' },
  });
  fireEvent.click(
    screen.getByLabelText('Enable APPROVE / REJECT / REFINE evaluation runs'),
  );
  fireEvent.change(
    screen.getByLabelText('Instruction sent to the agent for REFINE'),
    { target: { value: '  Add follow-up  ' } },
  );
  fireEvent.change(screen.getByLabelText(/Expected writes by strategy/), {
    target: { value: '{"reject":{"entries":[]}}' },
  });
  fireEvent.submit(screen.getByLabelText('Evaluation name').closest('form')!);
  expect(await screen.findByText('Seed unavailable')).toBeTruthy();
  expect(agentBuilderService.createScenario).toHaveBeenCalledWith(
    expect.objectContaining({
      personaId: 'eval-persona',
      scenarioName: 'HITL cohort',
      conversationScript: [{ role: 'user', content: 'Check care gaps' }],
      hitlSimConfig: {
        strategy: 'APPROVE',
        refineInstruction: 'Add follow-up',
        applyToCount: 10,
      },
      hitlStrategyGoldSets: { reject: { entries: [] } },
    }),
  );
  expect(
    localStorage.getItem('agentbuilder:scenario-draft:default'),
  ).toBeNull();
  vi.useFakeTimers();
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Retry seeding' }));
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(2000);
  });
  expect(agentBuilderService.getSeedStatus).toHaveBeenCalledWith('seed-1');
  expect(agentBuilderService.seedScenario).toHaveBeenCalledTimes(2);
  expect(agentBuilderService.createScenario).toHaveBeenCalledTimes(1);
});
