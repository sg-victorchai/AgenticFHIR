import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BusinessRuleManager from './BusinessRuleManager';
import {
  createBusinessRule,
  replaceBusinessRule,
} from '../../services/configuredAssetsService';

vi.mock('../../services/configuredAssetsService', () => ({
  createBusinessRule: vi.fn(),
  replaceBusinessRule: vi.fn(),
  deleteBusinessRule: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('BusinessRuleManager', () => {
  it('updates the bootstrap initial stage without discarding existing properties', async () => {
    const rule = {
      ruleId: 'bootstrap',
      targetResourceType: 'PurchaseOrder',
      triggerOperation: 'CREATE',
      phase: 'BEFORE',
      mode: 'SYNC',
      priority: 100,
      pluginId: 'workflow-bootstrap',
      enabled: true,
      properties: {
        'workflow-definition-identifier': 'purchase-order-lifecycle',
        custom: 'keep',
      },
      authoringSource: 'portal',
    };
    vi.mocked(replaceBusinessRule).mockResolvedValue({} as never);
    render(
      <BusinessRuleManager
        resourceType="PurchaseOrder"
        changeSetId="draft"
        rules={[rule]}
        onChanged={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const form = screen.getByRole('form', { name: 'Edit business rule' });
    expect(within(form).getByLabelText('Plugin type')).toHaveValue(
      'workflow-bootstrap',
    );
    fireEvent.change(within(form).getByLabelText('Required initial stage'), {
      target: { value: 'draft' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Save Rule' }));
    await waitFor(() =>
      expect(replaceBusinessRule).toHaveBeenCalledWith(
        expect.objectContaining({
          pluginId: 'workflow-bootstrap',
          properties: {
            'workflow-definition-identifier': 'purchase-order-lifecycle',
            'required-initial-stage': 'draft',
            custom: 'keep',
          },
        }),
        'draft',
      ),
    );
  });

  it('blocks saving unsupported plugin configurations', () => {
    const rule = {
      ruleId: 'custom',
      targetResourceType: 'PurchaseOrder',
      triggerOperation: 'CREATE',
      phase: 'BEFORE',
      mode: 'SYNC',
      priority: 1,
      pluginId: 'custom-plugin',
      enabled: true,
      properties: { important: true },
      authoringSource: 'portal',
    };
    render(
      <BusinessRuleManager
        resourceType="PurchaseOrder"
        rules={[rule]}
        onChanged={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const form = screen.getByRole('form', { name: 'Edit business rule' });
    expect(within(form).getByLabelText('Plugin type')).toHaveValue(
      'custom-plugin',
    );
    expect(
      within(form).getByRole('button', { name: 'Save Rule' }),
    ).toBeDisabled();
  });
  it('creates a cross-resource rule from the plugin-specific form', async () => {
    vi.mocked(createBusinessRule).mockResolvedValue({} as never);
    const onChanged = vi.fn();
    render(
      <BusinessRuleManager
        resourceType="Encounter"
        rules={[]}
        onChanged={onChanged}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Add Rule/ }));
    const form = screen.getByRole('form', { name: 'Add business rule' });
    fireEvent.change(within(form).getByLabelText('Plugin type'), {
      target: { value: 'cross-resource-check' },
    });
    fireEvent.change(within(form).getByLabelText('Search query 1'), {
      target: { value: 'Patient?_id={subject.idPart}&active=true' },
    });
    fireEvent.change(within(form).getByLabelText('Check message 1'), {
      target: { value: 'Patient must be active' },
    });
    fireEvent.change(within(form).getByLabelText('Description'), {
      target: { value: 'Require an active patient' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Save Rule' }));
    await waitFor(() => expect(createBusinessRule).toHaveBeenCalledOnce());
    expect(createBusinessRule).toHaveBeenCalledWith(
      expect.objectContaining({
        targetResourceType: 'Encounter',
        pluginId: 'cross-resource-check',
        properties: {
          checks: [
            {
              query: 'Patient?_id={subject.idPart}&active=true',
              'min-count': 1,
              message: 'Patient must be active',
            },
          ],
        },
      }),
    );
    expect(onChanged).toHaveBeenCalledOnce();
  });
});
