import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ChangeSetSandboxData from './ChangeSetSandboxData';
import ChangeSetSandboxTests from './ChangeSetSandboxTests';

const mounts = vi.hoisted(() => ({ browser: vi.fn(), results: vi.fn() }));
vi.mock('../common/SandboxDataBrowser', async () => {
  const { useEffect } = await import('react');
  const SandboxDataBrowserMock = ({ changeSetId }: { changeSetId: string }) => {
    useEffect(() => {
      mounts.browser(changeSetId);
    }, []);
    return <p>Data {changeSetId}</p>;
  };
  return {
    default: SandboxDataBrowserMock,
  };
});
vi.mock('../common/SandboxRequestConsole', () => ({
  default: ({ onChanged }: { onChanged: () => void }) => (
    <button onClick={onChanged}>Console changed</button>
  ),
}));
vi.mock('../common/SandboxSeedManager', () => ({
  default: ({ onChanged }: { onChanged: () => void }) => (
    <button onClick={onChanged}>Seeds changed</button>
  ),
}));
vi.mock('../common/SandboxTestCaseManager', () => ({
  default: ({ onChanged }: { onChanged: () => void }) => (
    <button onClick={onChanged}>Cases changed</button>
  ),
}));
vi.mock('../common/SandboxTestsPanel', async () => {
  const { useEffect } = await import('react');
  const SandboxTestsPanelMock = ({
    changeSetId,
    onChanged,
  }: {
    changeSetId: string;
    onChanged: () => void;
  }) => {
    useEffect(() => {
      mounts.results(changeSetId);
    }, []);
    return <button onClick={onChanged}>Results changed</button>;
  };
  return {
    default: SandboxTestsPanelMock,
  };
});

describe('sandbox views', () => {
  it('emits data intents and remounts browser only when scope/revision changes', () => {
    const onToggle = vi.fn();
    const onChanged = vi.fn();
    const onOpenSetup = vi.fn();
    const props = {
      changeSetId: 'set',
      revision: 0,
      progress: <p>Progress</p>,
      canEdit: true,
      canOpenSetup: true,
      dataOpen: true,
      consoleOpen: true,
      seedsOpen: true,
      onToggle,
      onChanged,
      onOpenSetup,
    };
    const { rerender } = render(<ChangeSetSandboxData {...props} />);
    for (const name of [
      'Hide sandbox data',
      'Hide request console',
      'Hide seed management',
    ])
      fireEvent.click(screen.getByRole('button', { name }));
    expect(onToggle.mock.calls).toEqual([['data'], ['console'], ['seeds']]);
    for (const name of ['Console changed', 'Seeds changed'])
      fireEvent.click(screen.getByRole('button', { name }));
    expect(onChanged).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Open AI setup' }));
    expect(onOpenSetup).toHaveBeenCalledOnce();
    rerender(<ChangeSetSandboxData {...props} canEdit={false} />);
    expect(mounts.browser).toHaveBeenCalledTimes(1);
    rerender(<ChangeSetSandboxData {...props} revision={1} />);
    expect(mounts.browser).toHaveBeenCalledTimes(2);
  });
  it('separates case changes from result readback and retains revision keys', () => {
    const onCasesChanged = vi.fn();
    const onResultsChanged = vi.fn();
    const onToggleMaintenance = vi.fn();
    const props = {
      changeSetId: 'set',
      revision: 0,
      progress: null,
      canEdit: true,
      maintenanceOpen: true,
      onCasesChanged,
      onResultsChanged,
      onToggleMaintenance,
    };
    const { rerender } = render(<ChangeSetSandboxTests {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cases changed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Results changed' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Hide test maintenance' }),
    );
    expect(onCasesChanged).toHaveBeenCalledOnce();
    expect(onResultsChanged).toHaveBeenCalledOnce();
    expect(onToggleMaintenance).toHaveBeenCalledOnce();
    rerender(<ChangeSetSandboxTests {...props} revision={1} />);
    expect(mounts.results).toHaveBeenCalledTimes(2);
  });
});
