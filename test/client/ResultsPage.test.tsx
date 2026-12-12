// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Api, ResultsPayload, VerifyPayload } from '../../src/client/api.js';
import { OfficerDashboard } from '../../src/client/OfficerDashboard.js';
import { ResultsPage } from '../../src/client/ResultsPage.js';
import { TEST_SEED, TEST_SEED_COMMITMENT } from '../support/fixtures.js';
import '../support/dom.js';

const results: ResultsPayload = {
  roundId: 'r1',
  name: 'Spring 2026',
  commitment: TEST_SEED_COMMITMENT,
  seed: TEST_SEED,
  resultHash: 'ab'.repeat(32),
  sites: [
    {
      siteId: 'riverside',
      name: 'Riverside',
      capacity: 12,
      filled: 12,
      lowestAdmitted: { proximityClass: 0, yearsWaiting: 4 },
    },
    {
      siteId: 'hillcrest',
      name: 'Hillcrest',
      capacity: 25,
      filled: 24,
      lowestAdmitted: { proximityClass: 1, yearsWaiting: 6 },
    },
    { siteId: 'empty', name: 'Empty Plot', capacity: 3, filled: 0, lowestAdmitted: null },
  ],
  unmatched: 497,
  matchedByRank: [36, 35, 19],
  assignments: [
    { applicantId: 'a', siteId: 'riverside', choice: 1 },
    { applicantId: 'b', siteId: null, choice: null },
  ],
};
const verification: VerifyPayload = {
  commitmentMatches: true,
  resultHashMatches: true,
  stable: true,
  publishedResultHash: results.resultHash,
  recomputedResultHash: results.resultHash,
  applications: 2,
};

const fakeApi = (verify: Api['verify'] = async () => verification): Api => ({
  getRound: vi.fn(),
  submitApplication: vi.fn(),
  getResults: vi.fn().mockResolvedValue(results),
  verify: vi.fn(verify),
});

describe('ResultsPage', () => {
  it('shows the commitment, seed and result hash, and each check after Verify', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    render(<ResultsPage roundId="r1" api={api} />);
    expect(await screen.findByText(TEST_SEED_COMMITMENT)).toBeInTheDocument();
    expect(screen.getByText(TEST_SEED)).toBeInTheDocument();
    expect(screen.getByText(results.resultHash)).toBeInTheDocument();
    expect(screen.queryByText('Commitment matches')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Commitment matches')).toBeInTheDocument();
    expect(screen.getByText('Result hash reproduced')).toBeInTheDocument();
    expect(screen.getByText('Allocation is stable')).toBeInTheDocument();
    expect(api.verify).toHaveBeenCalledWith('r1');
  });

  it('reports a failed check in words', async () => {
    const user = userEvent.setup();
    const api = fakeApi(async () => ({ ...verification, resultHashMatches: false }));
    render(<ResultsPage roundId="r1" api={api} />);
    await user.click(await screen.findByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Result hash differs')).toBeInTheDocument();
    expect(screen.getByText('Commitment matches')).toBeInTheDocument();
  });

  it('shows an error when the results cannot be loaded', async () => {
    const api = fakeApi();
    api.getResults = vi.fn().mockRejectedValue(new Error('the round has not been allocated yet'));
    render(<ResultsPage roundId="r1" api={api} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('has not been allocated');
  });
});

describe('OfficerDashboard', () => {
  it('lists fill, lowest admitted priority and the unmatched count per round', async () => {
    render(<OfficerDashboard roundId="r1" api={fakeApi()} />);
    expect(await screen.findByTestId('unmatched')).toHaveTextContent('497');
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Riverside12 / 12Within 1 km, 4 years');
    expect(rows[1]).toHaveTextContent('Hillcrest24 / 25Further away, 6 years');
    expect(rows[2]).toHaveTextContent('Empty Plot0 / 3No one admitted');
    expect(screen.getByText(/1st 36, 2nd 35, 3rd 19/)).toBeInTheDocument();
  });
});
