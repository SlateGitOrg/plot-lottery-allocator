import { describe, expect, it } from 'vitest';
import { explain } from '../../src/core/explain.js';
import { SMALL_APPLICATIONS, SMALL_SITES, TEST_SEED } from '../support/fixtures.js';

const inputs = { sites: SMALL_SITES, applications: SMALL_APPLICATIONS, seed: TEST_SEED };

describe('explain', () => {
  it('says why a1 lost X and won Y', () => {
    const e = explain(inputs, 'a1');
    expect(e?.siteId).toBe('Y');
    expect(e?.sites.map((s) => [s.siteId, s.outcome])).toEqual([
      ['X', 'full_of_higher_priority'],
      ['Y', 'admitted'],
    ]);
    expect(e?.sites[0]?.cutoff).toEqual({ proximityClass: 0, yearsWaiting: 2 });
    expect(e?.sites[0]?.text).toContain('living within 1 km');
  });

  it('explains an unmatched applicant and ignores unknown ids', () => {
    const e = explain(inputs, 'a3');
    expect(e?.siteId).toBeNull();
    expect(e?.sites[0]?.outcome).toBe('full_of_higher_priority');
    expect(explain(inputs, 'nobody')).toBeNull();
  });

  it('marks lower choices as not needed for a first-choice winner', () => {
    const e = explain(inputs, 'a2');
    expect(e?.sites.map((s) => s.outcome)).toEqual(['admitted', 'not_needed']);
  });

  it('names the lottery when the cutoff holder ties on proximity and years', () => {
    const tied = [
      { applicantId: 'b1', x: 5, y: 5, yearsWaiting: 2, ranking: ['X'] },
      { applicantId: 'b2', x: 5, y: 5, yearsWaiting: 2, ranking: ['X'] },
    ];
    const tiedInputs = { sites: SMALL_SITES, applications: tied, seed: TEST_SEED };
    const losers = ['b1', 'b2'].filter((id) => explain(tiedInputs, id)?.siteId === null);
    expect(losers).toHaveLength(1);
    const text = explain(tiedInputs, losers[0] as string)?.sites[0]?.text ?? '';
    expect(text).toContain('the lottery number decided');
    // A strict priority difference does not mention the lottery.
    expect(explain(inputs, 'a1')?.sites[0]?.text).not.toContain('lottery');
  });
});
