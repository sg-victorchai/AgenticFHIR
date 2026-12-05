import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import OperationGroupsManager from './OperationGroupsManager';
import { getOidcUser, hasRealmRole } from '../../services/auth/oidc';
import {
  addOperationGroupMember,
  createOperationGroup,
  deactivateOperationGroup,
  listOperationGroupMembers,
  listOperationGroupUserNames,
  listOperationGroups,
  removeOperationGroupMember,
  updateOperationGroup,
} from '../../services/configuredAssetsService';

vi.mock('../../services/configuredAssetsService', () => ({
  addOperationGroupMember: vi.fn(),
  createOperationGroup: vi.fn(),
  deactivateOperationGroup: vi.fn(),
  listOperationGroupMembers: vi.fn(),
  listOperationGroupUserNames: vi.fn().mockResolvedValue({}),
  listOperationGroups: vi.fn(),
  removeOperationGroupMember: vi.fn(),
  updateOperationGroup: vi.fn(),
}));
vi.mock('../../services/auth/oidc', () => ({
  getOidcUser: vi.fn().mockResolvedValue({ access_token: 'author-token' }),
  hasRealmRole: vi.fn(
    (_token: string, role: string) => role === 'agentbuilder',
  ),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('OperationGroupsManager', () => {
  it('displays usernames and retains the member ID for revocation', async () => {
    vi.mocked(listOperationGroups).mockResolvedValue([
      { groupCode: 'tech', displayName: 'Technical reviewers', active: true },
    ]);
    vi.mocked(listOperationGroupMembers).mockResolvedValue([
      { groupCode: 'tech', userId: 'uuid-1' },
    ]);
    vi.mocked(listOperationGroupUserNames).mockResolvedValueOnce({
      'uuid-1': 'po-tech-lead',
    });
    vi.mocked(removeOperationGroupMember).mockResolvedValue(undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<OperationGroupsManager />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Manage members' }),
    );
    expect(await screen.findByText(/po-tech-lead/)).toHaveTextContent(
      'ID: uuid-1',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    await waitFor(() =>
      expect(removeOperationGroupMember).toHaveBeenCalledWith('tech', 'uuid-1'),
    );
  });
  it('keeps member IDs visible if the user directory is unavailable', async () => {
    vi.mocked(listOperationGroups).mockResolvedValue([
      { groupCode: 'tech', displayName: 'Technical reviewers', active: true },
    ]);
    vi.mocked(listOperationGroupMembers).mockResolvedValue([
      { groupCode: 'tech', userId: 'uuid-1' },
    ]);
    vi.mocked(listOperationGroupUserNames).mockRejectedValueOnce(
      new Error('Forbidden'),
    );
    render(<OperationGroupsManager />);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Manage members' }),
    );
    expect(
      await screen.findByText(
        'Usernames are unavailable; user IDs are shown instead.',
      ),
    ).toBeVisible();
    expect(screen.getByText('uuid-1')).toBeVisible();
  });
  it('creates tenant operation groups and manages member lifecycle', async () => {
    vi.mocked(getOidcUser).mockResolvedValue({
      access_token: 'author-token',
    } as never);
    vi.mocked(hasRealmRole).mockImplementation(
      (_token, role) => role === 'agentbuilder',
    );
    vi.mocked(listOperationGroups).mockResolvedValue([
      {
        groupCode: 'finance-approver',
        displayName: 'Finance Approvers',
        active: true,
      },
    ]);
    vi.mocked(listOperationGroupMembers).mockResolvedValue([
      { groupCode: 'finance-approver', userId: 'user-1' } as never,
    ]);
    vi.mocked(createOperationGroup).mockResolvedValue({
      groupCode: 'claims-review',
      displayName: 'Claims Review',
      active: true,
    });
    vi.mocked(addOperationGroupMember).mockResolvedValue({
      groupCode: 'finance-approver',
      userId: 'user-2',
    });
    vi.mocked(removeOperationGroupMember).mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<OperationGroupsManager />);

    fireEvent.change(await screen.findByLabelText('Group code'), {
      target: { value: 'claims-review' },
    });
    fireEvent.change(screen.getByLabelText('Display name'), {
      target: { value: 'Claims Review' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Create operation group' }),
    );
    await waitFor(() =>
      expect(createOperationGroup).toHaveBeenCalledWith({
        groupCode: 'claims-review',
        displayName: 'Claims Review',
      }),
    );

    const group = await screen.findByRole('listitem');
    fireEvent.click(
      within(group).getByRole('button', { name: 'Manage members' }),
    );
    expect(await screen.findByText('user-1')).toBeInTheDocument();
    fireEvent.change(within(group).getByLabelText('User ID'), {
      target: { value: 'user-2' },
    });
    fireEvent.click(within(group).getByRole('button', { name: 'Add member' }));
    await waitFor(() =>
      expect(addOperationGroupMember).toHaveBeenCalledWith(
        'finance-approver',
        'user-2',
        undefined,
      ),
    );
    fireEvent.click(
      within(group).getAllByRole('button', { name: 'Revoke' })[0],
    );
    await waitFor(() =>
      expect(removeOperationGroupMember).toHaveBeenCalledWith(
        'finance-approver',
        'user-1',
      ),
    );
    expect(confirm).toHaveBeenCalled();
  });

  it('supports group metadata update and deactivation', async () => {
    vi.mocked(getOidcUser).mockResolvedValue({
      access_token: 'author-token',
    } as never);
    vi.mocked(hasRealmRole).mockImplementation(
      (_token, role) => role === 'agentbuilder',
    );
    vi.mocked(listOperationGroups).mockResolvedValue([
      { groupCode: 'ops', displayName: 'Operations', active: true },
    ]);
    vi.mocked(updateOperationGroup).mockResolvedValue({
      groupCode: 'ops',
      displayName: 'Ops Team',
      active: true,
    });
    vi.mocked(deactivateOperationGroup).mockResolvedValue(undefined);
    vi.mocked(listOperationGroupMembers).mockResolvedValue([]);
    vi.spyOn(window, 'prompt')
      .mockReturnValueOnce('Ops Team')
      .mockReturnValueOnce('Operational approval pool');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<OperationGroupsManager />);
    const group = await screen.findByRole('listitem');
    fireEvent.click(within(group).getByRole('button', { name: 'Edit' }));
    await waitFor(() =>
      expect(updateOperationGroup).toHaveBeenCalledWith('ops', {
        displayName: 'Ops Team',
        description: 'Operational approval pool',
      }),
    );
    fireEvent.click(within(group).getByRole('button', { name: 'Deactivate' }));
    await waitFor(() =>
      expect(deactivateOperationGroup).toHaveBeenCalledWith('ops'),
    );
  });
});
