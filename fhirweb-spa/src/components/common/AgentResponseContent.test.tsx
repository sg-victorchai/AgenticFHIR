import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  AgentResponseContent,
  detectResponseType,
} from './AgentResponseContent';

describe('detectResponseType', () => {
  it.each([
    ['', 'text'],
    ['A plain response', 'text'],
    ['{"status":"ok"}', 'json'],
    ['# Summary', 'markdown'],
    ['| Name | Status |', 'table'],
    ['Failed to load the record', 'error'],
  ] as const)('detects %s as %s', (text, expectedType) => {
    expect(detectResponseType(text)).toBe(expectedType);
  });
});

describe('AgentResponseContent', () => {
  const onResourceLink = vi.fn();

  it('renders plain text with preserved whitespace', () => {
    const { container } = render(
      <AgentResponseContent
        text={'First line\nSecond line'}
        onResourceLink={onResourceLink}
      />,
    );

    expect(container.querySelector('p')).toHaveClass('whitespace-pre-wrap');
    expect(screen.getByText(/First line/)).toHaveTextContent(
      'First line Second line',
    );
  });

  it('renders JSON objects as key-value content and arrays as tables', () => {
    const { rerender } = render(
      <AgentResponseContent
        text={'{"status":"ready"}'}
        onResourceLink={onResourceLink}
      />,
    );

    expect(screen.getByText('status:')).toBeVisible();
    expect(screen.getByText('ready')).toBeVisible();

    rerender(
      <AgentResponseContent
        text={'[{"name":"Ada"}]'}
        onResourceLink={onResourceLink}
      />,
    );
    expect(screen.getByRole('columnheader', { name: 'name' })).toBeVisible();
    expect(screen.getByRole('cell', { name: 'Ada' })).toBeVisible();
  });

  it('renders table-like text and error content with their dedicated styles', () => {
    const { container, rerender } = render(
      <AgentResponseContent
        text={'| Name | Status |'}
        onResourceLink={onResourceLink}
      />,
    );

    expect(container.querySelector('pre')).toHaveTextContent(
      '| Name | Status |',
    );

    rerender(
      <AgentResponseContent
        text="Error: request failed"
        onResourceLink={onResourceLink}
      />,
    );
    expect(screen.getByText('Error: request failed')).toHaveClass(
      'text-red-700',
    );
  });

  it('passes markdown resource links to the supplied callback', () => {
    const resourceId = '12345678-1234-1234-1234-123456789abc';
    render(
      <AgentResponseContent
        text={`# Patient summary\nSee Patient/${resourceId}.`}
        onResourceLink={onResourceLink}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: `Patient/${resourceId}` }),
    );
    expect(onResourceLink).toHaveBeenCalledWith('Patient', resourceId);
  });
});
