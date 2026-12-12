// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApplicationForm } from '../../src/client/ApplicationForm.js';
import type { ApplicationPayload } from '../../src/client/api.js';
import '../support/dom.js';

const SITES = [
  { id: 'riverside', name: 'Riverside' },
  { id: 'hillcrest', name: 'Hillcrest' },
  { id: 'millbrook', name: 'Millbrook' },
  { id: 'canal', name: 'Canal Yard' },
];

async function fillBasics(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Applicant ID'), 'R0001');
  await user.type(screen.getByLabelText('Home east (km)'), '2.5');
  await user.type(screen.getByLabelText('Home north (km)'), '3.1');
  await user.clear(screen.getByLabelText('Years on the waiting list'));
  await user.type(screen.getByLabelText('Years on the waiting list'), '4');
}

describe('ApplicationForm', () => {
  it('swaps the order with Move up and submits the sites in the new order', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<(p: ApplicationPayload) => void>();
    render(<ApplicationForm sites={SITES} onSubmit={onSubmit} />);
    await fillBasics(user);
    await user.click(screen.getByRole('button', { name: 'Add Riverside' }));
    await user.click(screen.getByRole('button', { name: 'Add Hillcrest' }));
    await user.click(screen.getByRole('button', { name: 'Add Millbrook' }));

    const items = () =>
      screen.getAllByRole('listitem').filter((li) => /^\d\./.test(li.textContent ?? ''));
    expect(items().map((li) => li.textContent)).toEqual([
      expect.stringContaining('1. Riverside'),
      expect.stringContaining('2. Hillcrest'),
      expect.stringContaining('3. Millbrook'),
    ]);

    await user.click(screen.getAllByRole('button', { name: /^Move up/ })[1] as HTMLElement);
    expect(items()[0]).toHaveTextContent('1. Hillcrest');
    expect(items()[1]).toHaveTextContent('2. Riverside');

    await user.click(screen.getByRole('button', { name: 'Submit application' }));
    expect(onSubmit).toHaveBeenCalledWith({
      applicantId: 'R0001',
      resident: true,
      x: 2.5,
      y: 3.1,
      yearsWaiting: 4,
      ranking: ['hillcrest', 'riverside', 'millbrook'],
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Application received.');
  });

  it('moves a site down, removes one, and disables the edge buttons', async () => {
    const user = userEvent.setup();
    render(<ApplicationForm sites={SITES} onSubmit={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Add Riverside' }));
    await user.click(screen.getByRole('button', { name: 'Add Hillcrest' }));
    expect(screen.getByRole('button', { name: 'Move up Riverside' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move down Hillcrest' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Move down Riverside' }));
    expect(screen.getByText('1. Hillcrest')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove Hillcrest' }));
    expect(screen.getByText('1. Riverside')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Hillcrest' })).toBeInTheDocument();
  });

  it('stops at three sites', async () => {
    const user = userEvent.setup();
    render(<ApplicationForm sites={SITES} onSubmit={vi.fn()} />);
    for (const name of ['Riverside', 'Hillcrest', 'Millbrook']) {
      await user.click(screen.getByRole('button', { name: `Add ${name}` }));
    }
    expect(screen.getByRole('button', { name: 'Add Canal Yard' })).toBeDisabled();
  });

  it('asks for a ranking before submitting and shows server errors', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new Error('applications are not open'));
    render(<ApplicationForm sites={SITES} onSubmit={onSubmit} />);
    await fillBasics(user);
    await user.click(screen.getByRole('button', { name: 'Submit application' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Rank at least one site.');
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Add Riverside' }));
    await user.click(screen.getByRole('button', { name: 'Submit application' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('applications are not open');
  });
});
