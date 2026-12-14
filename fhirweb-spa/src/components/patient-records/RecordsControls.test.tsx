import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FilterPanel, Pagination } from './RecordsControls';
import { OBS_FILTERS } from './RecordsQuery';

describe('Patient Records pagination controls', () => {
  it.each([undefined, 0, 5])('hides controls for total %s', (total) => {
    const { container } = render(
      <Pagination total={total} page={1} pageSize={5} onChange={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('uses server links over calculated previous/next availability', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <Pagination
        total={50}
        page={4}
        pageSize={5}
        onChange={onChange}
        links={[]}
      />,
    );
    expect(screen.getByTitle('Previous page')).toBeDisabled();
    expect(screen.getByTitle('Next page')).toBeDisabled();
    expect(screen.getByText('16–20')).toBeInTheDocument();
    rerender(
      <Pagination
        total={50}
        page={4}
        pageSize={5}
        onChange={onChange}
        links={[{ relation: 'next', url: 'https://example.test/next' }]}
      />,
    );
    fireEvent.click(screen.getByTitle('Next page'));
    expect(onChange).toHaveBeenCalledWith(5);
    expect(screen.getByTitle('Previous page')).toBeDisabled();
  });

  it('uses numeric bounds without links and caps the last record range', () => {
    const onChange = vi.fn();
    render(<Pagination total={12} page={3} pageSize={5} onChange={onChange} />);
    expect(screen.getByText('11–12')).toBeInTheDocument();
    expect(screen.getByTitle('Next page')).toBeDisabled();
    fireEvent.click(screen.getByTitle('Previous page'));
    fireEvent.click(screen.getByTitle('First page'));
    expect(onChange.mock.calls).toEqual([[2], [1]]);
  });

  it('preserves parseInt jump semantics, rejects out-of-range pages, and clears successful jumps', () => {
    const onChange = vi.fn();
    render(<Pagination total={50} page={1} pageSize={5} onChange={onChange} />);
    const input = screen.getByRole('spinbutton');
    for (const value of ['', '0', '11']) {
      fireEvent.change(input, { target: { value } });
      fireEvent.click(screen.getByText('Go'));
    }
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '3.5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith(3);
    expect(input).toHaveValue(null);
  });
});

describe('Patient Records filter controls', () => {
  it('updates one value without losing others and clears the complete filter', () => {
    const onChange = vi.fn();
    render(
      <FilterPanel
        filters={OBS_FILTERS}
        values={{ status: 'final' }}
        onChange={onChange}
      />,
    );
    fireEvent.change(screen.getAllByPlaceholderText('contains…')[0], {
      target: { value: 'glucose' },
    });
    expect(onChange).toHaveBeenLastCalledWith({
      status: 'final',
      code: 'glucose',
    });
    fireEvent.click(screen.getByText('Clear'));
    expect(onChange).toHaveBeenLastCalledWith({});
  });
});
