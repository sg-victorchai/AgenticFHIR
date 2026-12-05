import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SandboxRunDetails from './SandboxRunDetails';

describe('SandboxRunDetails', () => {
  it('organizes metadata, bodies, execution evidence, and full JSON', () => {
    render(
      <SandboxRunDetails
        run={{
          testId: 'purchase-order-create',
          runId: 'run-1',
          method: 'POST',
          path: '/fhir/r5/PurchaseOrder',
          status: 201,
          requestBody: { resourceType: 'PurchaseOrder' },
          responseBody: { id: 'order-1' },
          steps: [
            {
              rule: 'validate',
              phase: 'BEFORE',
              result: 'PASS',
              durationMs: 0,
            },
          ],
          changes: [
            { action: 'CREATE', resourceType: 'PurchaseOrder', id: 'order-1' },
          ],
          captures: [
            {
              channel: 'email',
              outcome: 'WOULD_BE_REFUSED',
              reason: 'Blocked',
            },
          ],
          extra: 'retained',
        }}
      />,
    );

    const overview = screen.getByRole('region', { name: 'Run overview' });
    expect(overview).toHaveTextContent('purchase-order-create');
    expect(overview).toHaveTextContent('201');
    expect(overview).toHaveTextContent('/fhir/r5/PurchaseOrder');
    fireEvent.click(screen.getByText('Request body'));
    expect(
      within(screen.getByText('Request body').parentElement!).getByText(
        /"resourceType": "PurchaseOrder"/,
      ),
    ).toBeVisible();
    fireEvent.click(screen.getByText('Response body'));
    expect(
      within(screen.getByText('Response body').parentElement!).getByText(
        /"id": "order-1"/,
      ),
    ).toBeVisible();
    fireEvent.click(screen.getByText('Execution steps (1)'));
    expect(screen.getByText('validate')).toBeVisible();
    expect(screen.getByText('0')).toBeVisible();
    fireEvent.click(screen.getByText('Resource changes (1)'));
    expect(screen.getByText('CREATE')).toBeVisible();
    fireEvent.click(screen.getByText('Captured actions (1)'));
    expect(screen.getByText('Blocked')).toBeVisible();
    fireEvent.click(screen.getByText('Full run JSON'));
    expect(screen.getByText(/"extra": "retained"/)).toBeVisible();
    expect(within(overview).getByText('Run ID')).toBeInTheDocument();
  });

  it('distinguishes empty collections from unavailable data', () => {
    render(
      <SandboxRunDetails run={{ steps: [], changes: [], captures: [] }} />,
    );
    fireEvent.click(screen.getByText('Request body'));
    expect(screen.getAllByText('Not available')[0]).toBeVisible();
    fireEvent.click(screen.getByText('Execution steps (0)'));
    expect(screen.getAllByText('None')[0]).toBeVisible();
  });
});
