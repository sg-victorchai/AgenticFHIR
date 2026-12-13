import type { ComponentProps } from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ResourceCatalogView from './ResourceCatalogView';

const patient = {
  type: 'Patient',
  interaction: [{ code: 'search-type' }],
  searchParam: [{ name: '_id', type: 'token' }],
};

const defaultProps = (): ComponentProps<typeof ResourceCatalogView> => ({
  catalogResources: [patient, { type: 'Encounter' }],
  visibleResources: [patient],
  loading: false,
  loadError: null,
  filter: 'Patient',
  selected: null,
  details: null,
  detailsLoading: false,
  definitionUrls: {
    Patient: 'http://hl7.org/fhir/StructureDefinition/Patient',
  },
  onFilterChange: vi.fn(),
  onSelectResource: vi.fn(),
});

afterEach(cleanup);

describe('ResourceCatalogView', () => {
  it('renders the supplied list and reports filter and selection intent without owning state', () => {
    const props = defaultProps();
    render(<ResourceCatalogView {...props} />);

    expect(screen.getByText('2 available resource types')).toBeVisible();
    expect(
      screen.queryByRole('button', {
        name: 'View Encounter resource details',
      }),
    ).toBeNull();
    const input = screen.getByRole('textbox', {
      name: 'Filter service assets',
    });
    expect(input).toHaveValue('Patient');
    fireEvent.change(input, { target: { value: 'Encounter' } });
    expect(props.onFilterChange).toHaveBeenCalledWith('Encounter');
    expect(input).toHaveValue('Patient');

    const card = screen.getByRole('button', {
      name: 'View Patient resource details',
    });
    expect(within(card).getByText('Search Type')).toBeVisible();
    expect(within(card).getByAltText('HL7 FHIR')).toHaveAttribute(
      'src',
      'https://hl7.org/fhir/assets/images/fhir-logo.png',
    );
    fireEvent.click(card);
    expect(props.onSelectResource).toHaveBeenCalledExactlyOnceWith(patient);
    expect(card).toBeVisible();
  });

  it('renders loading, load failure, and empty filter states', () => {
    const props = defaultProps();
    const { rerender } = render(<ResourceCatalogView {...props} loading />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading FHIR resources...',
    );
    expect(
      screen.queryByRole('button', {
        name: 'View Patient resource details',
      }),
    ).toBeNull();

    rerender(<ResourceCatalogView {...props} loadError="Server unavailable" />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to load service assets: Server unavailable',
    );
    expect(
      screen.queryByRole('button', {
        name: 'View Patient resource details',
      }),
    ).toBeNull();

    rerender(<ResourceCatalogView {...props} visibleResources={[]} />);
    expect(
      screen.getByText('No resource types match this filter.'),
    ).toBeVisible();
  });

  it('distinguishes pending and unavailable catalog definitions', () => {
    const props = defaultProps();
    const { rerender } = render(
      <ResourceCatalogView {...props} definitionUrls={null} />,
    );
    expect(screen.getByText('Checking definition...')).toBeVisible();
    rerender(<ResourceCatalogView {...props} definitionUrls={{}} />);
    expect(screen.getByText('Definition unavailable')).toBeVisible();
    expect(screen.queryByAltText('HL7 FHIR')).toBeNull();
  });

  it('uses shared definition tables and preserves the FHIR link and operation parameter presentation', () => {
    render(
      <ResourceCatalogView
        {...defaultProps()}
        selected={patient}
        details={{
          structureDefinition: {
            type: 'Patient',
            url: 'http://hl7.org/fhir/StructureDefinition/Patient',
            differential: {
              element: [
                { path: 'Patient' },
                { path: 'Patient.name', min: 0, max: '*' },
              ],
            },
          },
          operations: [
            {
              capability: {
                name: '$validate',
                definition: 'OperationDefinition/validate',
              },
              definition: {
                parameter: [
                  {
                    name: 'resource',
                    use: 'in',
                    type: 'Resource',
                    min: 1,
                    max: '1',
                    documentation: 'Resource to validate',
                    part: [{ name: 'mode', type: 'code' }],
                  },
                  { name: 'return', use: 'out', type: 'OperationOutcome' },
                ],
              },
            },
          ],
        }}
      />,
    );

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      'https://hl7.org/fhir/index.html',
    );
    expect(screen.getByRole('link')).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link')).toHaveAttribute('rel', 'noreferrer');
    expect(
      screen.getByRole('columnheader', { name: 'Description & Constraints' }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Patient' }));
    expect(screen.queryByText('name')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand Patient' }));
    expect(screen.getByText('name')).toBeVisible();
    expect(screen.getByText('_id')).toBeVisible();
    const operationRow = screen.getByText('$validate').closest('tr')!;
    const cells = within(operationRow).getAllByRole('cell');
    expect(within(cells[1]).getByText('Resource to validate')).toBeVisible();
    expect(within(cells[1]).getByText('mode')).toBeVisible();
    expect(within(cells[1]).queryByText('return')).toBeNull();
    expect(within(cells[2]).getByText('return')).toBeVisible();
    expect(within(cells[2]).queryByText('Resource to validate')).toBeNull();
  });

  it('renders detail loading and unavailable definition and operation fallbacks', () => {
    const props = { ...defaultProps(), selected: patient };
    const { rerender } = render(
      <ResourceCatalogView {...props} detailsLoading />,
    );
    expect(screen.getAllByRole('status')).toHaveLength(2);
    expect(
      screen.queryByText(
        'No snapshot elements are available for this resource.',
      ),
    ).toBeNull();

    rerender(
      <ResourceCatalogView
        {...props}
        details={{
          structureDefinitionError: 'Not found',
          operations: [
            { capability: { name: '$validate' }, error: 'Not found' },
          ],
        }}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'StructureDefinition unavailable: Not found',
    );
    expect(
      screen.getByText('No snapshot elements are available for this resource.'),
    ).toBeVisible();
    expect(screen.getByText('Definition unavailable: Not found')).toBeVisible();
    expect(screen.getAllByText('None')).toHaveLength(2);

    rerender(<ResourceCatalogView {...props} details={{ operations: [] }} />);
    expect(
      screen.getByText('No operations are declared for this resource.'),
    ).toBeVisible();
  });
});
