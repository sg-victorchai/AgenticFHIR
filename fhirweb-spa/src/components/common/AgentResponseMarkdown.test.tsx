import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MarkdownMessageContent } from './AgentResponseMarkdown';

describe('MarkdownMessageContent', () => {
  it('renders heading levels and ordered and unordered lists with existing styles', () => {
    const { container } = render(
      <MarkdownMessageContent
        text={
          '# Main\n## Section\n### Detail\n- First\n- Second\n1. Third\n2. Fourth'
        }
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Main' })).toHaveClass(
      'text-lg',
    );
    expect(
      screen.getByRole('heading', { level: 3, name: 'Section' }),
    ).toHaveClass('text-base');
    expect(
      screen.getByRole('heading', { level: 4, name: 'Detail' }),
    ).toHaveClass('font-bold');
    expect(container.querySelector('ul')).toHaveClass('list-disc');
    expect(container.querySelector('ol')).toHaveClass('list-decimal');
    expect(
      within(container.querySelector('ul')!).getAllByRole('listitem'),
    ).toHaveLength(2);
    expect(
      within(container.querySelector('ol')!).getAllByRole('listitem'),
    ).toHaveLength(2);
  });

  it('parses markdown table rows and keeps inline emphasis in cells', () => {
    render(
      <MarkdownMessageContent
        text={'| Name | Status |\n| --- | :---: |\n| Ada | **Active** |'}
      />,
    );

    const table = screen.getByRole('table');
    expect(
      within(table).getByRole('columnheader', { name: 'Name' }),
    ).toBeVisible();
    expect(
      within(table).getByRole('columnheader', { name: 'Status' }),
    ).toBeVisible();
    expect(within(table).getByRole('cell', { name: 'Ada' })).toBeVisible();
    expect(
      within(table)
        .getByRole('cell', { name: 'Active' })
        .querySelector('strong'),
    ).not.toBeNull();
  });

  it('renders fenced blocks verbatim with the existing code block styling', () => {
    const { container } = render(
      <MarkdownMessageContent text={'```text\n  aligned  \n```'} />,
    );

    const codeBlock = container.querySelector('pre');
    expect(codeBlock?.textContent).toBe('  aligned  ');
    expect(codeBlock).toHaveClass('whitespace-pre', 'font-mono');
    expect(codeBlock?.parentElement).toHaveClass('bg-gray-900');
  });

  it('opens typed inline resource references through the supplied callback', () => {
    const onResourceLink = vi.fn();
    const resourceId = '12345678-1234-1234-1234-123456789abc';
    render(
      <MarkdownMessageContent
        text={`See Patient/${resourceId}.`}
        onResourceLink={onResourceLink}
      />,
    );

    const link = screen.getByRole('button', {
      name: `Patient/${resourceId}`,
    });
    expect(link).toHaveAttribute('title', `View Patient/${resourceId}`);
    expect(link).toHaveClass('font-mono', 'text-blue-700');
    fireEvent.click(link);
    expect(onResourceLink).toHaveBeenCalledWith('Patient', resourceId);
  });

  it('links a backticked UUID after its resource type and keeps standalone links inert', () => {
    const onResourceLink = vi.fn();
    const resourceId = '12345678-1234-1234-1234-123456789abc';
    const { unmount } = render(
      <MarkdownMessageContent
        text={`Patient \`${resourceId}\``}
        onResourceLink={onResourceLink}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: resourceId }));
    expect(onResourceLink).toHaveBeenCalledWith('Patient', resourceId);
    unmount();

    render(<MarkdownMessageContent text={`Patient/${resourceId}`} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(`Patient/${resourceId}`)).toHaveClass('text-xs');
  });
});
