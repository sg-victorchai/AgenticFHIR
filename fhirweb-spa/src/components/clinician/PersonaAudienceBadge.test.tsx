import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  PersonaAudienceBadge,
  PersonaDetailSections,
} from './PersonaDetailSections';

describe('PersonaAudienceBadge', () => {
  it.each([
    [['CLINICIAN'], 'CLINICIAN', 'CLINICIAN'],
    [
      ['CLINICIAN', 'CARE_COORDINATOR'],
      'Multi-Role',
      'CLINICIAN, CARE_COORDINATOR',
    ],
    [[], 'Multi-Role', 'MULTI_ROLE'],
    [undefined, 'Multi-Role', 'MULTI_ROLE'],
  ])('renders audience %s', (roles, label, title) => {
    render(<PersonaAudienceBadge roles={roles} />);
    expect(screen.getByText(label)).toHaveAttribute('title', title);
  });

  it('shows individual roles in the details instead of the deprecated role', () => {
    render(
      <PersonaDetailSections
        detail={{
          personaId: 'test',
          version: 'v1',
          name: 'Test',
          personaType: 'AGENT',
          authoringSource: 'platform',
          lifecycleState: 'DRAFT',
          intendedUserRole: 'MULTI_ROLE',
          intendedUserRoles: ['CLINICIAN', 'CARE_COORDINATOR'],
        }}
      />,
    );
    expect(screen.getByText('CLINICIAN')).toBeVisible();
    expect(screen.getByText('CARE_COORDINATOR')).toBeVisible();
    expect(screen.queryByText('MULTI_ROLE')).toBeNull();
  });
});
