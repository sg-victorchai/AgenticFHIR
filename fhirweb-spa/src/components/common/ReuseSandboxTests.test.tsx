import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ReuseSandboxTests from './ReuseSandboxTests';
import {
  getSandboxTestCase,
  listSandboxTestCases,
} from '../../services/sandboxTestCaseService';
import {
  createSandboxTest,
  getServiceChangeSet,
  listServiceChangeSets,
} from '../../services/serviceChangeSetService';
import {
  copySandboxSeeds,
  getSandboxSeeds,
} from '../../services/sandboxSeedService';

vi.mock('../../services/sandboxTestCaseService', () => ({
  getSandboxTestCase: vi.fn(),
  listSandboxTestCases: vi.fn(),
}));
vi.mock('../../services/serviceChangeSetService', () => ({
  createSandboxTest: vi.fn(),
  getServiceChangeSet: vi.fn(),
  listServiceChangeSets: vi.fn(),
}));
vi.mock('../../services/sandboxSeedService', () => ({
  copySandboxSeeds: vi.fn(),
  getSandboxSeeds: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const sourceSets = [
  {
    serviceChangeSetId: 'target',
    title: 'Target',
    status: 'DRAFT',
    createdBy: 'author',
  },
  {
    serviceChangeSetId: 'source',
    title: 'Purchase Orders',
    status: 'PROMOTED',
    createdBy: 'author',
  },
  {
    serviceChangeSetId: 'deleted',
    title: 'Deleted',
    status: 'DISCARDED',
    createdBy: 'author',
  },
];
const testCase = {
  testId: 'create-order',
  description: 'Create order',
  request: {
    method: 'POST',
    path: '/fhir/r5/PurchaseOrder',
    body: { resourceType: 'PurchaseOrder', quantity: { value: 100 } },
  },
  expect: { status: 201 },
  seq: 1,
  lastResult: 'FAILED',
  lastRunId: 'old',
  lastRunAt: '2026-01-01',
  lastRunVersion: 4,
  lastDetail: { status: 403 },
  custom: { keep: true },
};

describe('reuse sandbox tests', () => {
  it('resolves generated source names from accessible change-set details', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce([
      {
        serviceChangeSetId: 'source',
        title: 'Onboarding session 97450756-f0ef-4279-bfe5-02d808972db6',
        status: 'PROMOTED',
        createdBy: 'author',
      },
    ] as never);
    vi.mocked(getServiceChangeSet).mockResolvedValueOnce({
      data: {
        serviceChangeSetId: 'source',
        items: [
          { type: 'RESOURCE_CONFIG', key: 'PurchaseOrder', action: 'CREATE' },
        ],
      },
    } as never);
    render(
      <ReuseSandboxTests
        changeSetId="target"
        canEdit
        existingIds={[]}
        onChanged={vi.fn()}
      />,
    );
    expect(
      await screen.findByRole('option', {
        name: /Purchase Order Onboarding Set.*PROMOTED.*author/,
      }),
    ).toBeVisible();
  });
  it('only copies replayable source seeds after separate confirmation', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce(sourceSets as never);
    vi.mocked(listSandboxTestCases).mockResolvedValueOnce([testCase]);
    vi.mocked(getSandboxSeeds).mockResolvedValueOnce([
      {
        runId: 'supplier',
        label: 'Test supplier',
        replay: true,
        loaded: { Organization: 1 },
      },
      {
        runId: 'old',
        label: 'Old fixture',
        replay: false,
        loaded: { PurchaseOrder: 1 },
      },
    ]);
    vi.mocked(copySandboxSeeds).mockResolvedValueOnce({
      status: 'OK',
      copied: ['supplier'],
    });
    const confirm = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const changed = vi.fn();
    render(
      <ReuseSandboxTests
        changeSetId="target"
        canEdit
        existingIds={[]}
        onChanged={changed}
      />,
    );
    await screen.findByRole('option', { name: /Purchase Orders/ });
    fireEvent.change(screen.getByLabelText('Source onboarding set'), {
      target: { value: 'source' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Review source seeds' }),
    );
    expect(
      await screen.findByText(
        /Test supplier · Replay enabled · Organization: 1/,
      ),
    ).toBeVisible();
    expect(screen.getByText(/Old fixture · Not replayed/)).toBeVisible();
    const copy = screen.getByRole('button', {
      name: 'Copy all replayable source seeds',
    });
    fireEvent.click(copy);
    expect(copySandboxSeeds).not.toHaveBeenCalled();
    fireEvent.click(copy);
    expect(
      await screen.findByText(/Seed copy status: OK. Copied 1 seed run/),
    ).toBeVisible();
    expect(copySandboxSeeds).toHaveBeenCalledWith('target', 'source');
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(createSandboxTest).not.toHaveBeenCalled();
  });
  it('copies only selected definitions and excludes prior result metadata', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce(sourceSets as never);
    vi.mocked(listSandboxTestCases)
      .mockResolvedValueOnce([testCase, { ...testCase, testId: 'other' }])
      .mockResolvedValueOnce([]);
    vi.mocked(getSandboxTestCase).mockResolvedValueOnce(testCase);
    vi.mocked(createSandboxTest).mockResolvedValueOnce({} as never);
    const changed = vi.fn();
    render(
      <ReuseSandboxTests
        changeSetId="target"
        canEdit
        existingIds={[]}
        onChanged={changed}
      />,
    );
    const selector = await screen.findByLabelText('Source onboarding set');
    await screen.findByRole('option', { name: /Purchase Orders/ });
    expect(screen.queryByRole('option', { name: /Target|Deleted/ })).toBeNull();
    fireEvent.change(selector, { target: { value: 'source' } });
    fireEvent.click(
      await screen.findByRole('checkbox', { name: /create-order/ }),
    );
    expect(screen.getByText(/Test data seeds are not copied/)).toBeVisible();
    expect(
      screen.getByText(/does not by itself verify the storage schema/),
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole('button', { name: 'Copy selected tests (1)' }),
    );
    expect(
      await screen.findByText(
        '1 test case copied. No test data seeds were copied and no tests were run.',
      ),
    ).toBeVisible();
    expect(getSandboxTestCase).toHaveBeenCalledTimes(1);
    expect(createSandboxTest).toHaveBeenCalledWith('target', {
      testId: 'create-order',
      description: 'Create order',
      request: testCase.request,
      expect: testCase.expect,
      custom: { keep: true },
    });
    expect(changed).toHaveBeenCalledTimes(1);
  });
  it('disables duplicates and never copies a duplicate ID', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce(sourceSets as never);
    vi.mocked(listSandboxTestCases).mockResolvedValueOnce([testCase]);
    render(
      <ReuseSandboxTests
        changeSetId="target"
        canEdit
        existingIds={['create-order']}
        onChanged={vi.fn()}
      />,
    );
    await screen.findByRole('option', { name: /Purchase Orders/ });
    fireEvent.change(screen.getByLabelText('Source onboarding set'), {
      target: { value: 'source' },
    });
    expect(
      await screen.findByRole('checkbox', { name: /create-order/ }),
    ).toBeDisabled();
    expect(screen.getByText(/Already in this set/)).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Copy selected tests (0)' }),
    ).toBeDisabled();
    expect(createSandboxTest).not.toHaveBeenCalled();
  });
  it('reports partial copy failures and refreshes successfully copied cases', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce(sourceSets as never);
    vi.mocked(listSandboxTestCases)
      .mockResolvedValueOnce([testCase, { ...testCase, testId: 'other' }])
      .mockResolvedValueOnce([]);
    vi.mocked(getSandboxTestCase)
      .mockResolvedValueOnce(testCase)
      .mockResolvedValueOnce({ ...testCase, testId: 'other' });
    vi.mocked(createSandboxTest)
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(new Error('Conflict'));
    const changed = vi.fn();
    render(
      <ReuseSandboxTests
        changeSetId="target"
        canEdit
        existingIds={[]}
        onChanged={changed}
      />,
    );
    await screen.findByRole('option', { name: /Purchase Orders/ });
    fireEvent.change(screen.getByLabelText('Source onboarding set'), {
      target: { value: 'source' },
    });
    fireEvent.click(
      await screen.findByRole('checkbox', { name: /create-order/ }),
    );
    fireEvent.click(screen.getByRole('checkbox', { name: /other/ }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Copy selected tests (2)' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'other: Conflict',
    );
    expect(screen.getByRole('status')).toHaveTextContent('1 test case copied');
    expect(changed).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('checkbox', { name: /other/ })).toBeChecked();
  });
  it('ignores a late response from a previously selected source', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce([
      ...sourceSets,
      {
        serviceChangeSetId: 'second',
        title: 'Second',
        status: 'DRAFT',
        createdBy: 'author',
      },
    ] as never);
    let resolve!: (value: Array<typeof testCase>) => void;
    vi.mocked(listSandboxTestCases)
      .mockReturnValueOnce(
        new Promise((done) => {
          resolve = done;
        }),
      )
      .mockResolvedValueOnce([{ ...testCase, testId: 'second-case' }]);
    render(
      <ReuseSandboxTests
        changeSetId="target"
        canEdit
        existingIds={[]}
        onChanged={vi.fn()}
      />,
    );
    await screen.findByRole('option', { name: /Second/ });
    const selector = screen.getByLabelText('Source onboarding set');
    fireEvent.change(selector, { target: { value: 'source' } });
    fireEvent.change(selector, { target: { value: 'second' } });
    expect(
      await screen.findByRole('checkbox', { name: /second-case/ }),
    ).toBeVisible();
    await act(async () => {
      resolve([testCase]);
    });
    expect(screen.queryByRole('checkbox', { name: /create-order/ })).toBeNull();
  });
  it('does not overwrite a case added after the source list was loaded', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce(sourceSets as never);
    vi.mocked(listSandboxTestCases)
      .mockResolvedValueOnce([testCase])
      .mockResolvedValueOnce([testCase]);
    render(
      <ReuseSandboxTests
        changeSetId="target"
        canEdit
        existingIds={[]}
        onChanged={vi.fn()}
      />,
    );
    await screen.findByRole('option', { name: /Purchase Orders/ });
    fireEvent.change(screen.getByLabelText('Source onboarding set'), {
      target: { value: 'source' },
    });
    fireEvent.click(
      await screen.findByRole('checkbox', { name: /create-order/ }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Copy selected tests (1)' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'already exists in this set',
    );
    expect(createSandboxTest).not.toHaveBeenCalled();
  });
  it('keeps copying disabled without edit permission', async () => {
    vi.mocked(listServiceChangeSets).mockResolvedValueOnce(sourceSets as never);
    render(
      <ReuseSandboxTests
        changeSetId="target"
        canEdit={false}
        existingIds={[]}
        onChanged={vi.fn()}
      />,
    );
    await waitFor(() => expect(listServiceChangeSets).toHaveBeenCalled());
    expect(screen.getByLabelText('Source onboarding set')).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Copy selected tests (0)' }),
    ).toBeDisabled();
  });
});
