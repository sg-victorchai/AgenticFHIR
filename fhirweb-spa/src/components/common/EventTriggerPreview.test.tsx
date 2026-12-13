import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import EventTriggerPreview from './EventTriggerPreview';
import type { FhirWritePreview } from '../../services/configuredAssetsService';

const previewResult: FhirWritePreview = {
  targetType: 'Observation',
  operation: 'create',
  body: { resourceType: 'Observation', status: 'final' },
};

describe('EventTriggerPreview', () => {
  it('renders the sample input and emits resource-change and preview intents', () => {
    const onResourceTextChange = vi.fn();
    const onPreview = vi.fn();
    render(
      <EventTriggerPreview
        resourceText='{"resourceType":"Encounter"}'
        onResourceTextChange={onResourceTextChange}
        onPreview={onPreview}
        previewBusy={false}
        disabled={false}
        error=""
        result={null}
        fallbackTargetType=""
        fallbackOperation=""
      />,
    );

    const sample = screen.getByLabelText('Sample triggering resource');
    expect(sample).toHaveValue('{"resourceType":"Encounter"}');
    fireEvent.change(sample, { target: { value: '{"status":"finished"}' } });
    fireEvent.click(
      screen.getByRole('button', { name: 'Preview mapped write' }),
    );

    expect(onResourceTextChange).toHaveBeenCalledWith('{"status":"finished"}');
    expect(onPreview).toHaveBeenCalledOnce();
  });

  it('renders preview errors and result data, including configured fallbacks', () => {
    const { rerender } = render(
      <EventTriggerPreview
        resourceText="{}"
        onResourceTextChange={vi.fn()}
        onPreview={vi.fn()}
        previewBusy={false}
        disabled={false}
        error="Sample resource must be valid JSON."
        result={null}
        fallbackTargetType="Observation"
        fallbackOperation="create"
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('valid JSON');

    rerender(
      <EventTriggerPreview
        resourceText="{}"
        onResourceTextChange={vi.fn()}
        onPreview={vi.fn()}
        previewBusy={false}
        disabled={false}
        error=""
        result={{ ...previewResult, targetType: '', operation: '' }}
        fallbackTargetType="Observation"
        fallbackOperation="create"
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Target: Observation · create',
    );
    expect(screen.getByRole('status')).toHaveTextContent('"status": "final"');
  });

  it('disables preview while busy or unavailable and labels the busy state', () => {
    const { rerender } = render(
      <EventTriggerPreview
        resourceText="{}"
        onResourceTextChange={vi.fn()}
        onPreview={vi.fn()}
        previewBusy={true}
        disabled={false}
        error=""
        result={null}
        fallbackTargetType=""
        fallbackOperation=""
      />,
    );
    expect(screen.getByRole('button', { name: 'Previewing…' })).toBeDisabled();

    rerender(
      <EventTriggerPreview
        resourceText="{}"
        onResourceTextChange={vi.fn()}
        onPreview={vi.fn()}
        previewBusy={false}
        disabled={true}
        error=""
        result={null}
        fallbackTargetType=""
        fallbackOperation=""
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Preview mapped write' }),
    ).toBeDisabled();
  });
});
