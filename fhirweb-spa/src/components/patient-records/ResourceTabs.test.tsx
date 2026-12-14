import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ConditionTab from './ConditionTab';
import EncounterTab from './EncounterTab';
import ObservationTab from './ObservationTab';
import OrdersTab from './OrdersTab';
import ProcedureTab from './ProcedureTab';
import CarePlanTab from './CarePlanTab';
import DiagnosticReportTab from './DiagnosticReportTab';
import MedicationTab from './MedicationTab';
import type { ResourceTabProps, ResourceTabView } from './ResourceTab';

vi.mock('../../services/fhir/client', () => ({
  useGetResourceByIdQuery: () => ({}),
  useGetObservationsByIdsQuery: () => ({}),
}));
vi.mock('../../services/auth/oidc', () => ({ getOidcUser: async () => null }));

const view: ResourceTabView = {
  currentPage: 1,
  sortDir: 'desc',
  showFilter: false,
  filterValues: {},
  expandedId: null,
  highlightId: null,
};
const fixtures: [string, React.ComponentType<ResourceTabProps<any>>, any][] = [
  ['Condition', ConditionTab, { code: { text: 'Visible condition' } }],
  ['Encounter', EncounterTab, { type: [{ text: 'Visible encounter' }] }],
  [
    'Observation',
    ObservationTab,
    {
      code: { text: 'Visible observation' },
      valueQuantity: { value: 99, unit: 'mg/dL' },
    },
  ],
  ['ServiceRequest', OrdersTab, { code: { text: 'Visible order' } }],
  ['Procedure', ProcedureTab, { code: { text: 'Visible procedure' } }],
  ['CarePlan', CarePlanTab, { title: 'Visible care plan' }],
  [
    'DiagnosticReport',
    DiagnosticReportTab,
    { code: { text: 'Visible report' } },
  ],
];

describe('neutral resource views', () => {
  it.each(fixtures)(
    'renders %s records and emits only read-only intents',
    (resourceType, View, fields) => {
      const onIntent = vi.fn();
      const props = {
        data: {
          resources: [
            { resourceType, id: 'record-1', status: 'active', ...fields },
          ],
          pagination: { total: 6 },
          loading: false,
        },
        view,
        onIntent,
      };
      const { container, rerender } = render(<View {...props} />);
      expect(screen.getAllByText(/Visible/).length).toBeGreaterThan(0);
      fireEvent.click(container.querySelector('#record-record-1')!);
      expect(onIntent).toHaveBeenCalledWith({ type: 'expand', id: 'record-1' });
      fireEvent.click(screen.getAllByTitle('Next page')[0]);
      expect(onIntent).toHaveBeenCalledWith({ type: 'page', page: 2 });
      if (resourceType === 'CarePlan')
        fireEvent.click(screen.getByRole('button', { name: /Newest first/ }));
      else fireEvent.click(container.querySelector('th')!);
      expect(onIntent).toHaveBeenCalledWith({ type: 'sort' });
      expect(
        screen.queryByRole('button', {
          name: /^(Create|Edit|Delete|Save|Update)$/,
        }),
      ).not.toBeInTheDocument();
      rerender(
        <View
          {...props}
          view={{ ...view, expandedId: 'record-1', highlightId: 'record-1' }}
        />,
      );
      expect(container.querySelector('#record-record-1')).toHaveClass(
        resourceType === 'CarePlan' ? 'border-blue-400' : 'bg-blue-50',
      );
    },
  );

  it('keeps medication subtab choice and resource expansion as distinct intents', () => {
    const onIntent = vi.fn();
    const empty = { resources: [], loading: false };
    render(
      <MedicationTab
        requests={{
          resources: [
            {
              resourceType: 'MedicationRequest',
              id: 'med-1',
              status: 'active',
              intent: 'order',
              subject: { reference: 'Patient/patient-1' },
              medication: { concept: { text: 'Visible medication' } },
            },
          ],
          loading: false,
        }}
        dispenses={empty}
        statements={empty}
        subTab="request"
        view={view}
        onIntent={onIntent}
      />,
    );
    expect(screen.getAllByText('Visible medication').length).toBeGreaterThan(0);
    fireEvent.click(
      screen.getByRole('button', { name: 'Medication Dispense' }),
    );
    expect(onIntent).toHaveBeenCalledWith({
      type: 'medication',
      subTab: 'dispense',
    });
    expect(
      screen.queryByRole('button', {
        name: /^(Create|Edit|Delete|Save|Update)$/,
      }),
    ).not.toBeInTheDocument();
  });

  it('emits filter changes and renders loading, errors and empty states without queries', () => {
    const onIntent = vi.fn();
    const props = {
      data: { resources: [], loading: false },
      view: { ...view, showFilter: true },
      onIntent,
    };
    const { container, rerender } = render(<ProcedureTab {...props} />);
    fireEvent.change(container.querySelector('input')!, {
      target: { value: '2026-12-12' },
    });
    expect(onIntent).toHaveBeenCalledWith({
      type: 'filter',
      values: expect.any(Object),
    });
    rerender(
      <ProcedureTab {...props} data={{ ...props.data, loading: true }} />,
    );
    expect(container.querySelector('.animate-spin')).toBeInTheDocument();
    rerender(
      <ProcedureTab
        {...props}
        data={{
          ...props.data,
          error: {
            status: 403,
            data: {
              resourceType: 'OperationOutcome',
              issue: [
                {
                  severity: 'error',
                  code: 'forbidden',
                  diagnostics: 'Records denied',
                },
              ],
            },
          },
        }}
      />,
    );
    expect(screen.getByText(/Records denied/)).toBeInTheDocument();
    rerender(<ProcedureTab {...props} />);
    expect(screen.getByText(/No records/)).toBeInTheDocument();
  });
});
