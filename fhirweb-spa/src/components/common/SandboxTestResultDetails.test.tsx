import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SandboxTestCase } from '../../services/serviceChangeSetService';
import SandboxTestResultDetails from './SandboxTestResultDetails';

const test: SandboxTestCase = {
  testId: 'receipt',
  description: 'Reject excessive receipts',
  request: { method: 'POST', path: '/fhir/r5/Receipt' },
  expect: { status: 422 },
  lastResult: 'FAILED',
  lastRunId: 'previous-run',
  lastDetail: { status: 201, failures: ['status 201, expected 422'] },
};

describe('SandboxTestResultDetails', () => {
  it('renders current failure evidence and forwards the selected run opener', () => {
    const onViewRun = vi.fn();
    render(
      <SandboxTestResultDetails
        test={test}
        result={{
          testId: 'receipt',
          result: 'FAILED',
          status: 201,
          runId: 'current-run',
          failures: ['status 201, expected 422'],
        }}
        error="Request warning"
        onViewRun={onViewRun}
      />,
    );

    expect(screen.getByText('Request warning')).toHaveAttribute(
      'role',
      'alert',
    );
    expect(screen.getByText('Test failures')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(
      'Expected HTTP 422, but received HTTP 201',
    );
    expect(screen.getByText('Actual output')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'View run details' });
    fireEvent.click(button);
    expect(onViewRun).toHaveBeenCalledWith('current-run', button);
  });

  it('renders prior failures as historical evidence without current-run warnings', () => {
    render(
      <SandboxTestResultDetails
        test={test}
        historical
        onViewRun={vi.fn()}
      />,
    );

    expect(
      screen.getByText('Previous automated test failures'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.getByText('Previous automated output')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View run details' })).toBeVisible();
  });
});