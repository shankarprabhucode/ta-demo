// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonCombobox } from './PersonCombobox';

afterEach(cleanup);

const people = Array.from({ length: 1200 }, (_, i) => ({ id: `id-${i}`, name: `Person ${String(i).padStart(4, '0')} (synthetic)` }));

describe('PersonCombobox', () => {
  it('shows a short list and says how many more there are', () => {
    render(<PersonCombobox label="Recruiter" people={people} value={null} onChange={() => undefined} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Recruiter' }));
    expect(screen.getAllByRole('option')).toHaveLength(51);
    expect(screen.getByText('1150 more: type more of the name')).toBeTruthy();
  });

  it('finds a person far down the list by typing part of the name', () => {
    const onChange = vi.fn();
    render(<PersonCombobox label="Recruiter" people={people} value={null} onChange={onChange} />);
    const box = screen.getByRole('combobox', { name: 'Recruiter' });
    fireEvent.click(box);
    fireEvent.change(box, { target: { value: '1187' } });
    fireEvent.click(screen.getByRole('option', { name: 'Person 1187 (synthetic)' }));
    expect(onChange).toHaveBeenCalledWith('id-1187');
  });

  it('says so when no one matches', () => {
    render(<PersonCombobox label="Recruiter" people={people} value={null} onChange={() => undefined} />);
    const box = screen.getByRole('combobox', { name: 'Recruiter' });
    fireEvent.click(box);
    fireEvent.change(box, { target: { value: 'zzz' } });
    expect(screen.getByText('No one matches')).toBeTruthy();
  });
});
