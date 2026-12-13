import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { agentBuilderService } from '../../services/agentBuilderService';
import { PlatformAssets } from './PlatformAssets';

vi.mock('../../services/agentBuilderService', () => ({
  agentBuilderService: {
    listSkills: vi.fn(async () => [
      { id: 'care', name: 'Care skill', stepCount: 2 },
    ]),
    listFormatters: vi.fn(async () => ({
      default: {
        personaId: 'default',
        resourceTypes: ['CarePlan'],
        formatters: [],
      },
    })),
    syncSkills: vi.fn(async () => ({ skillsUpdated: 1 })),
  },
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it('loads only when active and refreshes asset coverage after syncing', async () => {
  const notify = vi.fn(),
    busyChanged = vi.fn();
  const view = render(
    <PlatformAssets
      active={false}
      busy={false}
      onBusyChange={busyChanged}
      onNotify={notify}
    />,
  );
  expect(agentBuilderService.listSkills).not.toHaveBeenCalled();
  view.rerender(
    <PlatformAssets
      active
      busy={false}
      onBusyChange={busyChanged}
      onNotify={notify}
    />,
  );
  expect(await screen.findByText('Care skill')).toBeTruthy();
  expect(screen.getByText('CarePlan')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Sync skills' }));
  await waitFor(() =>
    expect(agentBuilderService.listSkills).toHaveBeenCalledTimes(2),
  );
  expect(busyChanged).toHaveBeenCalledWith(true);
  expect(busyChanged).toHaveBeenLastCalledWith(false);
  expect(notify).toHaveBeenCalledWith(
    'success',
    expect.stringContaining('1 updated'),
  );
});
