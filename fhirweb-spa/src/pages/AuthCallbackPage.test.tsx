import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AuthCallbackPage, { approvalReturnPath } from './AuthCallbackPage';
import { oidcUserManager } from '../services/auth/oidc';

const { navigate, dispatch } = vi.hoisted(() => ({
  navigate: vi.fn(),
  dispatch: vi.fn(),
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }));
vi.mock('react-redux', () => ({ useDispatch: () => dispatch }));
vi.mock('../services/auth/oidc', () => ({
  oidcUserManager: { signinCallback: vi.fn() },
  getOidcUserName: () => 'Approver',
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.replaceState({}, '', '/');
});

describe('approval sign-in return path', () => {
  it('returns to the selected sandbox and instance', () => {
    expect(
      approvalReturnPath({
        approvalReturn: '/smartapp/my-approvals?sandbox=set%2F1&instance=one',
      }),
    ).toBe('/my-approvals?sandbox=set%2F1&instance=one');
  });

  it('rejects external, unrelated, and unscoped destinations', () => {
    for (const approvalReturn of [
      'https://example.com/smartapp/my-approvals?sandbox=set',
      '//example.com/smartapp/my-approvals?sandbox=set',
      '/smartapp/data-assets?sandbox=set',
      '/smartapp/my-approvals',
      '/smartapp/my-approvals?sandbox=%20',
    ])
      expect(approvalReturnPath({ approvalReturn })).toBe('/');
    expect(approvalReturnPath(undefined)).toBe('/');
  });

  it('navigates to the selected sandbox after the sign-in callback', async () => {
    window.history.replaceState({}, '', '/smartapp/callback?code=test-code');
    vi.mocked(oidcUserManager.signinCallback).mockResolvedValueOnce({
      access_token: 'test-token',
      profile: { sub: 'approver' },
      state: {
        approvalReturn: '/smartapp/my-approvals?sandbox=set-1&instance=one',
      },
    } as never);
    render(<AuthCallbackPage />);
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        '/my-approvals?sandbox=set-1&instance=one',
        { replace: true },
      ),
    );
  });
});
