import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AgentBuilderRoute,
  DataAssetsRoute,
  PatientRecordWriteRoute,
} from './routes';

const state = vi.hoisted(() => ({
  auth: { isAuthenticated: true, token: 'allowed' },
  ui: { role: 'clinician' as string | null },
}));
const assigned = vi.hoisted(() => ({ roles: ['clinician'], loading: false }));
vi.mock('./hooks/useAssignedRoles', () => ({
  useAssignedRoles: () => assigned,
}));
vi.mock('react-redux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-redux')>()),
  useSelector: (select: (state: unknown) => unknown) => select(state),
}));
vi.mock('./services/auth/oidc', () => ({
  hasRealmRole: (token: string, role: string) =>
    (token === 'allowed' && role === 'agentbuilder') || token === role,
}));
afterEach(cleanup);

describe('catalog route authorization', () => {
  it.each([
    [true, 'allowed', true],
    [true, 'other-role', false],
    [false, 'allowed', false],
  ])(
    'checks authenticated=%s and token role=%s',
    (isAuthenticated, token, allowed) => {
      state.auth.isAuthenticated = isAuthenticated;
      state.auth.token = token;
      render(
        <MemoryRouter initialEntries={['/data-assets']}>
          <Routes>
            <Route
              path="/data-assets"
              element={
                <AgentBuilderRoute>
                  <p>Protected catalog</p>
                </AgentBuilderRoute>
              }
            />
            <Route path="/" element={<p>Home destination</p>} />
          </Routes>
        </MemoryRouter>,
      );
      expect(screen.queryByText('Protected catalog') !== null).toBe(allowed);
      expect(screen.queryByText('Home destination') !== null).toBe(!allowed);
    },
  );
});

describe('data assets route authorization', () => {
  it.each([
    [true, 'agentbuilder', true],
    [true, 'tenant-admin', true],
    [true, 'admin', true],
    [true, 'other-role', false],
    [false, 'admin', false],
  ])(
    'checks authenticated=%s and role=%s',
    (isAuthenticated, token, allowed) => {
      state.auth.isAuthenticated = isAuthenticated;
      state.auth.token = token;
      render(
        <MemoryRouter initialEntries={['/data-assets']}>
          <Routes>
            <Route
              path="/data-assets"
              element={
                <DataAssetsRoute>
                  <p>Data assets</p>
                </DataAssetsRoute>
              }
            />
            <Route path="/" element={<p>Home destination</p>} />
          </Routes>
        </MemoryRouter>,
      );
      expect(screen.queryByText('Data assets') !== null).toBe(allowed);
      expect(screen.queryByText('Home destination') !== null).toBe(!allowed);
    },
  );
});

describe('patient record write route authorization', () => {
  it.each([
    ['clinician', true],
    ['psa', true],
    ['patient', false],
  ])('allows role %s to access a write page: %s', (role, allowed) => {
    state.ui.role = role;
    assigned.roles = [role];
    render(
      <MemoryRouter initialEntries={['/patient/123/careplan/new']}>
        <Routes>
          <Route
            path="/patient/:id/careplan/new"
            element={
              <PatientRecordWriteRoute>
                <p>Write form</p>
              </PatientRecordWriteRoute>
            }
          />
          <Route path="/queue" element={<p>Queue</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.queryByText('Write form') !== null).toBe(allowed);
    expect(screen.queryByText('Queue') !== null).toBe(!allowed);
  });
});
