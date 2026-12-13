import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DataAssetsPage, { buildStructureTree } from './DataAssetsPage';
import {
  listConfiguredAssets,
  getConfiguredAsset,
  getAssetBusinessRules,
} from '../services/configuredAssetsService';

const serviceMocks = vi.hoisted(() => ({
  listDataAssets: vi.fn(),
  getDataAssetDetails: vi.fn(),
  getDataAssetDefinitionUrls: vi.fn().mockResolvedValue({}),
}));

vi.mock('../services/fhir/dataAssetsService', () => ({
  listDataAssets: serviceMocks.listDataAssets,
  getDataAssetDetails: serviceMocks.getDataAssetDetails,
  getDataAssetDefinitionUrls: serviceMocks.getDataAssetDefinitionUrls,
}));

vi.mock('../services/configuredAssetsService', () => ({
  listConfiguredAssets: vi.fn(async () => []),
  getConfiguredAsset: vi.fn(),
  getAssetBusinessRules: vi.fn(),
  getConfiguredAssetWorkflow: vi.fn(async () => ({
    resourceType: 'WorkflowDefinition',
    stage: [],
  })),
  getDataSource: vi.fn(async () => ({
    kind: 'INTERNAL',
    scope: 'INTERNAL',
    status: 'LIVE',
  })),
  listDataSources: vi.fn(async () => []),
  saveDataSource: vi.fn(),
  testDataSource: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('DataAssetsPage', () => {
  it('lists metadata resources and opens definition, search, and operation details', async () => {
    serviceMocks.getDataAssetDefinitionUrls.mockResolvedValueOnce({
      Patient: 'http://hl7.org/fhir/StructureDefinition/Patient',
      AbacPolicy: 'http://fhir4java.org/StructureDefinition/AbacPolicy',
      LegacyResource: 'http://example.org/StructureDefinition/LegacyResource',
    });
    serviceMocks.listDataAssets.mockResolvedValue([
      {
        type: 'Patient',
        supportedProfile: ['http://hl7.org/fhir/StructureDefinition/Patient'],
        interaction: [{ code: 'read' }, { code: 'search-type' }],
        searchParam: [
          { name: '_id', type: 'token', documentation: 'Logical resource id' },
        ],
        operation: [
          { name: '$validate', definition: 'OperationDefinition/validate' },
        ],
      },
      {
        type: 'AbacPolicy',
        supportedProfile: [
          'http://fhir4java.org/StructureDefinition/AbacPolicy',
        ],
        interaction: [{ code: 'read' }],
      },
      {
        type: 'LegacyResource',
        interaction: [{ code: 'read' }],
      },
      { type: 'StructureDefinition' },
      { type: 'SearchParameter' },
      { type: 'OperationDefinition' },
    ]);
    serviceMocks.getDataAssetDetails.mockResolvedValue({
      structureDefinition: {
        resourceType: 'StructureDefinition',
        type: 'Patient',
        url: 'http://hl7.org/fhir/StructureDefinition/Patient',
        snapshot: {
          element: [
            { path: 'Patient' },
            {
              path: 'Patient.name',
              short: 'A name associated with the patient',
            },
            {
              path: 'Patient.name.family',
              min: 0,
              max: '1',
              type: [{ code: 'string' }],
            },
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
                min: 1,
                max: '1',
                type: 'Resource',
              },
              {
                name: 'return',
                use: 'out',
                min: 1,
                max: '1',
                type: 'OperationOutcome',
              },
            ],
          },
        },
      ],
    });

    render(<DataAssetsPage />);

    expect(
      await screen.findByRole('heading', {
        name: 'Resource Catalogue and Service Builder',
      }),
    ).toBeTruthy();
    expect(document.title).toBe('Service Marketplace | AgentiFHIR Platform');
    expect(await screen.findAllByText('Read')).toHaveLength(3);
    expect(
      screen.getByText(/The Resource Catalogue gives your organization/),
    ).toBeTruthy();
    const resourceTab = screen.getByRole('tab', { name: 'Resource Catalog' });
    expect(resourceTab.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(resourceTab, { key: 'ArrowRight' });
    expect(
      screen
        .getByRole('tab', { name: 'Service Assets' })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(
      screen
        .getByText(/The Resource Catalogue gives your organization/)
        .closest('[role="tabpanel"]')
        ?.hasAttribute('hidden'),
    ).toBe(true);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Service Assets' }), {
      key: 'Home',
    });
    expect(resourceTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getAllByText('Supported Interactions')).toHaveLength(3);
    expect(await screen.findAllByAltText('HL7 FHIR')).toHaveLength(2);
    expect(screen.getByText('3 available resource types')).toBeTruthy();
    expect(screen.getByText('Custom')).toBeTruthy();
    expect(
      screen
        .getByRole('button', {
          name: 'View LegacyResource resource details',
        })
        .querySelector('img[alt="HL7 FHIR"]'),
    ).toBeTruthy();
    for (const type of [
      'StructureDefinition',
      'SearchParameter',
      'OperationDefinition',
    ]) {
      expect(
        screen.queryByRole('button', {
          name: `View ${type} resource details`,
        }),
      ).toBeNull();
    }
    fireEvent.click(
      screen.getByRole('button', { name: 'View Patient resource details' }),
    );

    expect(await screen.findByText('family')).toBeTruthy();
    const structureSection = screen
      .getByText('Structure definition')
      .closest('section');
    expect(structureSection).toBeTruthy();
    const structure = within(structureSection as HTMLElement);
    const structureTable = structure.getByRole('table');
    const columns = structureTable.querySelectorAll('colgroup col');
    expect(structureTable.classList.contains('table-fixed')).toBe(true);
    expect(columns).toHaveLength(5);
    expect(columns[4].getAttribute('style')).toContain('50%');
    expect(
      structure.getByRole('columnheader', { name: 'Name' }).className,
    ).toContain('py-1.5');
    expect(structure.getAllByText('Patient').length).toBeGreaterThanOrEqual(2);
    expect(structure.getByRole('columnheader', { name: 'Name' })).toBeTruthy();
    expect(structure.getByRole('columnheader', { name: 'Flags' })).toBeTruthy();
    expect(structure.getByRole('columnheader', { name: 'Card.' })).toBeTruthy();
    expect(structure.getByRole('columnheader', { name: 'Type' })).toBeTruthy();
    expect(
      structureSection?.querySelectorAll('.border-dotted').length,
    ).toBeGreaterThan(0);
    const rootRow = structure
      .getByRole('button', { name: 'Collapse Patient' })
      .closest('tr');
    expect(
      rootRow?.querySelector('.border-dotted.border-slate-500'),
    ).toBeTruthy();
    expect(
      structure.getByRole('columnheader', {
        name: 'Description & Constraints',
      }),
    ).toBeTruthy();
    expect(screen.getByText('_id')).toBeTruthy();
    expect(screen.getByText('$validate')).toBeTruthy();
    expect(screen.getAllByText('resource')).toHaveLength(2);
    expect(screen.getByText('return')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'Back to Service Assets' }),
    );
    expect(
      screen.getByRole('button', { name: 'View Patient resource details' }),
    ).toBeTruthy();
  });

  it('classifies resource cards and details from StructureDefinition URLs, not advertised profiles', async () => {
    serviceMocks.listDataAssets.mockResolvedValueOnce([
      {
        type: 'PurchaseOrder',
        supportedProfile: ['http://hl7.org/fhir/StructureDefinition/Basic'],
      },
      { type: 'PurchaseOrderReceipt' },
      {
        type: 'Patient',
        profile: 'http://fhir4java.org/StructureDefinition/Other',
      },
      {
        type: 'Other',
        profile: 'http://fhir4java.org/StructureDefinition/Other',
      },
      { type: 'Unavailable' },
    ]);
    serviceMocks.getDataAssetDefinitionUrls.mockResolvedValueOnce({
      PurchaseOrder: 'http://fhir4java.org/StructureDefinition/PurchaseOrder',
      PurchaseOrderReceipt:
        'http://fhir4java.org/StructureDefinition/PurchaseOrderReceipt',
      Patient: 'http://hl7.org/fhir/StructureDefinition/Patient',
      Other: 'http://example.org/StructureDefinition/Other',
      Unavailable: undefined,
    });
    serviceMocks.getDataAssetDetails.mockResolvedValueOnce({
      structureDefinition: {
        type: 'PurchaseOrder',
        url: 'http://fhir4java.org/StructureDefinition/PurchaseOrder',
      },
      operations: [],
    });
    render(<DataAssetsPage />);
    const order = await screen.findByRole('button', {
      name: 'View PurchaseOrder resource details',
    });
    expect(await within(order).findByText('Custom')).toBeVisible();
    expect(
      within(
        screen.getByRole('button', {
          name: 'View PurchaseOrderReceipt resource details',
        }),
      ).getByText('Custom'),
    ).toBeVisible();
    expect(
      within(
        screen.getByRole('button', { name: 'View Patient resource details' }),
      ).getByAltText('HL7 FHIR'),
    ).toBeVisible();
    expect(
      within(
        screen.getByRole('button', { name: 'View Other resource details' }),
      ).getByAltText('HL7 FHIR'),
    ).toBeVisible();
    expect(
      within(
        screen.getByRole('button', {
          name: 'View Unavailable resource details',
        }),
      ).getByText('Definition unavailable'),
    ).toBeVisible();
    fireEvent.click(order);
    expect(await screen.findByText('Custom')).toBeVisible();
    expect(screen.queryByAltText('HL7 FHIR')).toBeNull();
  });

  it('opens the Encounter data asset detail from the Data Assets intro link', async () => {
    const encounterAsset = {
      resourceType: 'Encounter',
      authoringSource: 'platform',
      enabled: true,
      fhirVersions: ['R5'],
      businessRuleCount: 0,
      workflowName: null,
    };
    vi.mocked(listConfiguredAssets).mockResolvedValue([encounterAsset]);
    vi.mocked(getConfiguredAsset).mockResolvedValue({
      ...encounterAsset,
      interactions: { read: true },
      profileUrls: [],
      eventTriggerCount: 0,
      nlSearchSynonyms: [],
      embeddingEnabled: false,
    });
    vi.mocked(getAssetBusinessRules).mockResolvedValue([]);

    render(<DataAssetsPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Service Assets' }));
    await screen.findByText('1 service assets');
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'View the Encounter service asset example',
      }),
    );

    expect(
      screen
        .getByRole('tab', { name: 'Service Assets' })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(
      await screen.findByRole('heading', { name: 'Encounter' }),
    ).toBeTruthy();
    expect(getConfiguredAsset).toHaveBeenCalledWith('Encounter');
  });

  it('returns from the resource catalog to the same configured asset detail', async () => {
    const asset = {
      resourceType: 'Encounter',
      authoringSource: 'platform',
      enabled: true,
      fhirVersions: ['R5'],
      businessRuleCount: 1,
      workflowName: 'patient-visit',
    };
    serviceMocks.listDataAssets.mockResolvedValue([{ type: 'Encounter' }]);
    serviceMocks.getDataAssetDetails.mockResolvedValue({ operations: [] });
    vi.mocked(listConfiguredAssets).mockResolvedValueOnce([asset]);
    vi.mocked(getConfiguredAsset).mockResolvedValueOnce({
      ...asset,
      interactions: {},
      profileUrls: [],
      eventTriggerCount: 0,
      nlSearchSynonyms: [],
      embeddingEnabled: false,
    });
    vi.mocked(getAssetBusinessRules).mockResolvedValueOnce([]);
    render(<DataAssetsPage />);
    await screen.findByText('1 available resource types');
    fireEvent.click(screen.getByRole('tab', { name: 'Service Assets' }));
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'View Encounter configuration',
      }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'View in Resource Catalog' }),
    );
    expect(
      screen
        .getByRole('tab', { name: 'Resource Catalog' })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(await screen.findByText('Structure definition')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Back to Encounter Service Assets',
      }),
    );
    expect(
      screen
        .getByRole('tab', { name: 'Service Assets' })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByRole('heading', { name: 'Encounter' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Manage Business Rules' }),
    ).toBeTruthy();
    expect(getConfiguredAsset).toHaveBeenCalledTimes(1);
  });

  it('keeps the page-owned filter through detail selection and tab changes', async () => {
    const encounter = {
      type: 'Encounter',
      supportedProfile: ['http://example.org/profiles/visit'],
    };
    serviceMocks.listDataAssets.mockResolvedValueOnce([
      { type: 'Patient' },
      encounter,
    ]);
    serviceMocks.getDataAssetDetails.mockResolvedValueOnce({ operations: [] });
    vi.mocked(listConfiguredAssets).mockResolvedValueOnce([]);
    render(<DataAssetsPage />);
    await screen.findByRole('button', {
      name: 'View Patient resource details',
    });
    const input = screen.getByRole('textbox', {
      name: 'Filter service assets',
    });

    fireEvent.change(input, { target: { value: '  VISIT  ' } });
    expect(
      screen.queryByRole('button', { name: 'View Patient resource details' }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'View Encounter resource details' }),
    );
    await screen.findByText('Structure definition');
    expect(serviceMocks.getDataAssetDetails).toHaveBeenCalledExactlyOnceWith(
      encounter,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Service Assets' }));
    expect(screen.queryByText('Structure definition')).not.toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Resource Catalog' }));
    expect(screen.getByText('Structure definition')).toBeVisible();
    fireEvent.click(
      screen.getByRole('button', { name: 'Back to Service Assets' }),
    );
    expect(
      screen.getByRole('textbox', { name: 'Filter service assets' }),
    ).toHaveValue('  VISIT  ');
    expect(
      screen.queryByRole('button', { name: 'View Patient resource details' }),
    ).toBeNull();

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'missing' },
    });
    expect(
      screen.getByText('No resource types match this filter.'),
    ).toBeVisible();
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'pAtIeNt' },
    });
    expect(
      screen.getByRole('button', { name: 'View Patient resource details' }),
    ).toBeVisible();
  });

  it('moves keyboard focus and selection together across both tabs', async () => {
    serviceMocks.listDataAssets.mockResolvedValueOnce([]);
    vi.mocked(listConfiguredAssets).mockResolvedValue([]);
    render(<DataAssetsPage />);
    await screen.findByText('0 available resource types');
    const resourcesTab = screen.getByRole('tab', { name: 'Resource Catalog' });
    const configuredTab = screen.getByRole('tab', { name: 'Service Assets' });
    resourcesTab.focus();

    for (const [current, key, next] of [
      [resourcesTab, 'ArrowRight', configuredTab],
      [configuredTab, 'ArrowRight', resourcesTab],
      [resourcesTab, 'ArrowLeft', configuredTab],
      [configuredTab, 'ArrowLeft', resourcesTab],
      [resourcesTab, 'End', configuredTab],
      [configuredTab, 'Home', resourcesTab],
    ] as const) {
      fireEvent.keyDown(current, { key });
      expect(next).toHaveFocus();
      expect(next).toHaveAttribute('aria-selected', 'true');
      expect(next).toHaveAttribute('tabindex', '0');
      expect(current).toHaveAttribute('aria-selected', 'false');
      expect(current).toHaveAttribute('tabindex', '-1');
      expect(screen.getByRole('tabpanel')).toHaveAttribute(
        'aria-labelledby',
        next.id,
      );
    }
    fireEvent.keyDown(resourcesTab, { key: 'Escape' });
    expect(resourcesTab).toHaveFocus();
    expect(resourcesTab).toHaveAttribute('aria-selected', 'true');
  });

  it('builds a nested structure tree from differential elements when snapshot is absent', () => {
    const tree = buildStructureTree(
      {
        type: 'AbacPolicy',
        differential: {
          element: [
            { path: 'AbacPolicy' },
            { path: 'AbacPolicy.policy' },
            { path: 'AbacPolicy.policy.action', min: 1, max: '*' },
          ],
        },
      },
      'AbacPolicy',
    );

    expect(tree.children[0].name).toBe('policy');
    expect(tree.children[0].children[0].name).toBe('action');
    expect(tree.children[0].children[0].element?.min).toBe(1);
  });
});
