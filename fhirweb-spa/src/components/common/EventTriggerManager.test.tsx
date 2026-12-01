import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EventTriggerManager from './EventTriggerManager';
import {
  createEventTrigger,
  listEventTriggers,
  listTriggerPersonas,
  previewEventTrigger,
  replaceEventTrigger,
  saveSubscriptionTopic,
  validateSubscriptionTopic,
} from '../../services/configuredAssetsService';

vi.mock('../../services/configuredAssetsService', () => ({
  createEventTrigger: vi.fn(),
  deleteEventTrigger: vi.fn(),
  listEventTriggers: vi.fn(),
  listTriggerPersonas: vi
    .fn()
    .mockResolvedValue([{ id: 'care-coordinator', name: 'Care Coordinator' }]),
  listSubscriptionTopics: vi
    .fn()
    .mockResolvedValue([
      { id: 'encounter-arrived', title: 'Encounter arrived', status: 'active' },
    ]),
  saveSubscriptionTopic: vi.fn().mockResolvedValue({}),
  validateSubscriptionTopic: vi
    .fn()
    .mockResolvedValue({ valid: true, problems: [] }),
  replaceEventTrigger: vi.fn(),
  previewEventTrigger: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('EventTriggerManager', () => {
  it('previews a FHIR-write mapping without saving and shows the returned body', async () => {
    vi.mocked(listEventTriggers).mockResolvedValue([]);
    vi.mocked(previewEventTrigger).mockResolvedValue({
      targetType: 'Observation',
      operation: 'create',
      body: { resourceType: 'Observation', status: 'final' },
    });
    render(
      <EventTriggerManager
        resourceType="Encounter"
        changeSetId="draft-1"
        onChanged={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Add Trigger/ }));
    const form = screen.getByRole('form', { name: 'Add event trigger' });
    fireEvent.change(within(form).getByLabelText('Trigger ID'), {
      target: { value: 'preview-only' },
    });
    fireEvent.change(within(form).getByLabelText('Topic'), {
      target: { value: 'encounter-arrived' },
    });
    fireEvent.change(within(form).getByLabelText('Action type'), {
      target: { value: 'fhir-write' },
    });
    fireEvent.change(within(form).getByLabelText('Target resource type'), {
      target: { value: 'Observation' },
    });
    fireEvent.change(
      within(form).getByLabelText('Sample triggering resource'),
      { target: { value: '{"resourceType":"Encounter","status":"finished"}' } },
    );
    fireEvent.click(
      within(form).getByRole('button', { name: 'Preview mapped write' }),
    );
    expect(await within(form).findByRole('status')).toHaveTextContent(
      'Observation',
    );
    expect(within(form).getByRole('status')).toHaveTextContent(
      '"status": "final"',
    );
    expect(previewEventTrigger).toHaveBeenCalledWith(
      expect.objectContaining({ actionType: 'fhir-write' }),
      { resourceType: 'Encounter', status: 'finished' },
    );
    expect(createEventTrigger).not.toHaveBeenCalled();
  });

  it('rejects invalid sample JSON without calling the preview endpoint', async () => {
    vi.mocked(listEventTriggers).mockResolvedValue([]);
    render(
      <EventTriggerManager
        resourceType="Encounter"
        changeSetId="draft-1"
        onChanged={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Add Trigger/ }));
    const form = screen.getByRole('form', { name: 'Add event trigger' });
    fireEvent.change(within(form).getByLabelText('Action type'), {
      target: { value: 'fhir-write' },
    });
    fireEvent.change(
      within(form).getByLabelText('Sample triggering resource'),
      { target: { value: '{invalid' } },
    );
    fireEvent.click(
      within(form).getByRole('button', { name: 'Preview mapped write' }),
    );
    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'valid JSON',
    );
    expect(previewEventTrigger).not.toHaveBeenCalled();
  });
  it('creates a sandbox FHIR-write trigger with ordered mappings', async () => {
    vi.mocked(listEventTriggers).mockResolvedValue([]);
    vi.mocked(createEventTrigger).mockResolvedValue({} as never);
    render(
      <EventTriggerManager
        resourceType="Encounter"
        changeSetId="draft-1"
        onChanged={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Add Trigger/ }));
    const form = screen.getByRole('form', { name: 'Add event trigger' });
    fireEvent.change(within(form).getByLabelText('Trigger ID'), {
      target: { value: 'write-target' },
    });
    fireEvent.change(within(form).getByLabelText('Topic'), {
      target: { value: 'encounter-arrived' },
    });
    fireEvent.change(within(form).getByLabelText('Action type'), {
      target: { value: 'fhir-write' },
    });
    fireEvent.change(within(form).getByLabelText('Target resource type'), {
      target: { value: 'Observation' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Add mapping' }));
    fireEvent.change(within(form).getByLabelText('Target path 1'), {
      target: { value: 'status' },
    });
    fireEvent.change(within(form).getByLabelText('Source type 1'), {
      target: { value: 'value' },
    });
    fireEvent.change(within(form).getByLabelText('Literal value 1'), {
      target: { value: 'final' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Save Trigger' }));
    await waitFor(() =>
      expect(createEventTrigger).toHaveBeenCalledWith(
        expect.objectContaining({
          actionType: 'fhir-write',
          actionConfig: {
            resourceType: 'Observation',
            operation: 'create',
            mapping: [{ target: 'status', value: 'final' }],
          },
        }),
        'draft-1',
      ),
    );
  });

  it('preserves existing FHIR-write literal types and extra configuration', async () => {
    vi.mocked(listEventTriggers).mockResolvedValue([
      {
        triggerId: 'old-write',
        topicRef: 'encounter-arrived',
        resourceType: 'Encounter',
        scopeExtractor: 'subject.reference',
        suppressionWindow: 'PT0S',
        consolidate: 'last',
        enabled: true,
        actionType: 'fhir-write',
        actionConfig: {
          resourceType: 'Observation',
          operation: 'create',
          custom: true,
          mapping: [{ target: 'active', value: true }],
        },
      },
    ]);
    vi.mocked(replaceEventTrigger).mockResolvedValue({} as never);
    render(
      <EventTriggerManager
        resourceType="Encounter"
        changeSetId="draft-1"
        onChanged={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const form = screen.getByRole('form', { name: 'Edit event trigger' });
    expect(within(form).getByText(/Existing literal/)).toHaveTextContent(
      'true',
    );
    fireEvent.click(within(form).getByRole('button', { name: 'Save Trigger' }));
    await waitFor(() =>
      expect(replaceEventTrigger).toHaveBeenCalledWith(
        expect.objectContaining({
          actionConfig: {
            resourceType: 'Observation',
            operation: 'create',
            custom: true,
            mapping: [{ target: 'active', value: true }],
          },
        }),
        'draft-1',
      ),
    );
  });
  it('validates and saves a receipt topic in the selected sandbox', async () => {
    vi.mocked(listEventTriggers).mockResolvedValue([]);
    render(
      <EventTriggerManager
        resourceType="PurchaseOrderReceipt"
        changeSetId="draft-1"
        onChanged={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /New Topic/ }));
    const form = screen.getByRole('form', { name: 'New event topic' });
    fireEvent.change(within(form).getByLabelText('Topic ID'), {
      target: { value: 'receipt-created' },
    });
    fireEvent.change(within(form).getByLabelText('Title'), {
      target: { value: 'Receipt created' },
    });
    fireEvent.click(
      within(form).getByRole('button', { name: 'Save topic draft' }),
    );
    await waitFor(() =>
      expect(saveSubscriptionTopic).toHaveBeenCalledWith(
        'receipt-created',
        expect.objectContaining({
          resourceType: 'SubscriptionTopic',
          resourceTrigger: [
            {
              resource: 'PurchaseOrderReceipt',
              supportedInteraction: ['create'],
            },
          ],
        }),
        'draft-1',
      ),
    );
    expect(validateSubscriptionTopic).toHaveBeenCalledWith(
      expect.any(Object),
      'draft-1',
    );
  });
  it('creates a persona-mission trigger using the global trigger endpoint contract', async () => {
    vi.mocked(listEventTriggers).mockResolvedValue([]);
    vi.mocked(createEventTrigger).mockResolvedValue({} as never);
    const onChanged = vi.fn();
    render(
      <EventTriggerManager resourceType="Encounter" onChanged={onChanged} />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Add Trigger/ }));
    const form = screen.getByRole('form', { name: 'Add event trigger' });
    fireEvent.change(within(form).getByLabelText('Trigger ID'), {
      target: { value: 'encounter-care-review' },
    });
    fireEvent.change(within(form).getByLabelText('Topic'), {
      target: { value: 'encounter-arrived' },
    });
    await within(form).findByRole('option', { name: 'Care Coordinator' });
    fireEvent.change(within(form).getByLabelText('Persona ID'), {
      target: { value: 'care-coordinator' },
    });
    fireEvent.change(within(form).getByLabelText('Suppression window'), {
      target: { value: 'PT1H' },
    });
    expect(within(form).getByLabelText('Suppression window')).toHaveValue(
      'PT1H',
    );
    fireEvent.change(within(form).getByLabelText('Goal template'), {
      target: { value: 'Review {{scopeRef}} from {{topicId}}' },
    });
    fireEvent.change(
      within(form).getByLabelText('Trigger condition (FHIRPath, optional)'),
      {
        target: { value: "status = 'completed'" },
      },
    );
    fireEvent.click(within(form).getByRole('button', { name: 'Save Trigger' }));
    await waitFor(() => expect(createEventTrigger).toHaveBeenCalledOnce());
    expect(createEventTrigger).toHaveBeenCalledWith(
      expect.objectContaining({
        triggerId: 'encounter-care-review',
        topicRef: 'encounter-arrived',
        resourceType: 'Encounter',
        actionType: 'persona-mission',
        condition: "status = 'completed'",
        suppressionWindow: 'PT1H',
        actionConfig: {
          personaRef: 'care-coordinator',
          goalTemplate: 'Review {{scopeRef}} from {{topicId}}',
        },
      }),
    );
    expect(onChanged).toHaveBeenCalledOnce();
  });
  it('preserves custom durations and unavailable personas while editing', async () => {
    vi.mocked(listEventTriggers).mockResolvedValue([
      {
        triggerId: 'old',
        topicRef: 'encounter-arrived',
        resourceType: 'Encounter',
        scopeExtractor: 'subject.reference',
        suppressionWindow: 'PT2H',
        consolidate: 'last',
        actionType: 'persona-mission',
        actionConfig: { personaRef: 'legacy-persona', goalTemplate: 'Review' },
        enabled: true,
      },
    ]);
    vi.mocked(replaceEventTrigger).mockResolvedValue({} as never);
    render(
      <EventTriggerManager
        resourceType="Encounter"
        changeSetId="draft-1"
        onChanged={vi.fn()}
      />,
    );
    expect(await screen.findByText(/suppression PT2H/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const form = screen.getByRole('form', { name: 'Edit event trigger' });
    await within(form).findByRole('option', {
      name: 'legacy-persona (unavailable)',
    });
    expect(within(form).getByLabelText('Persona ID')).toHaveValue(
      'legacy-persona',
    );
    expect(
      within(form).getByLabelText('Custom suppression duration (ISO 8601)'),
    ).toHaveValue('PT2H');
    fireEvent.click(within(form).getByRole('button', { name: 'Save Trigger' }));
    await waitFor(() =>
      expect(replaceEventTrigger).toHaveBeenCalledWith(
        expect.objectContaining({
          suppressionWindow: 'PT2H',
          actionConfig: expect.objectContaining({
            personaRef: 'legacy-persona',
          }),
        }),
        'draft-1',
      ),
    );
  });
  it('shows persona load errors and prevents saving until retry succeeds', async () => {
    vi.mocked(listEventTriggers).mockResolvedValue([]);
    vi.mocked(listTriggerPersonas).mockRejectedValueOnce(
      new Error('Access denied'),
    );
    render(
      <EventTriggerManager resourceType="Encounter" onChanged={vi.fn()} />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Add Trigger/ }));
    const form = screen.getByRole('form', { name: 'Add event trigger' });
    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'Access denied',
    );
    expect(within(form).getByLabelText('Persona ID')).toBeDisabled();
    fireEvent.submit(form);
    expect(createEventTrigger).not.toHaveBeenCalled();
    fireEvent.click(within(form).getByRole('button', { name: 'Retry' }));
    expect(
      await within(form).findByRole('option', { name: 'Care Coordinator' }),
    ).toBeInTheDocument();
  });
});
