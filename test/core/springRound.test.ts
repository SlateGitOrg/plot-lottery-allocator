import { describe, expect, it } from 'vitest';
import { boston } from '../../src/core/boston.js';
import { justifiedEnvy } from '../../src/core/checks.js';
import { buildMarket } from '../../src/core/priority.js';
import { allocate } from '../../src/core/round.js';
import { DEMO_SEED, eligibleApplications, springRound } from '../../src/core/synthetic.js';

const round = springRound(17);
const apps = eligibleApplications(round.submissions);
const inputs = { sites: round.sites, applications: apps, seed: DEMO_SEED };

describe('seed 17 spring round', () => {
  it('has 600 applicants, 5 sites, 90 plots and about 2% ineligible', () => {
    expect(round.submissions).toHaveLength(600);
    expect(round.sites.map((s) => s.capacity)).toEqual([12, 25, 18, 20, 15]);
    expect(round.sites.reduce((n, s) => n + s.capacity, 0)).toBe(90);
    expect(round.submissions.filter((s) => !s.resident)).toHaveLength(13);
    expect(Math.max(...round.submissions.map((s) => s.yearsWaiting))).toBe(6);
    expect(Math.min(...round.submissions.map((s) => s.yearsWaiting))).toBe(0);
    for (const s of round.submissions) expect(s.ranking.length).toBeGreaterThanOrEqual(1);
  });

  it('ranks the riverside site first for roughly 40%', () => {
    const share = round.submissions.filter((s) => s.ranking[0] === 'riverside').length / 600;
    expect(share).toBeGreaterThan(0.33);
    expect(share).toBeLessThan(0.47);
  });

  it('is reproducible', () => {
    expect(springRound(17)).toEqual(round);
    expect(springRound(18)).not.toEqual(round);
  });

  it('fills all 90 plots and the rank counts add up to the matched applicants', () => {
    const out = allocate(inputs);
    expect(out.sites.map((s) => s.filled)).toEqual(out.sites.map((s) => s.capacity));
    const matched = apps.length - out.unmatched;
    expect(matched).toBe(90);
    expect(out.matchedByRank.reduce((a, b) => a + b, 0)).toBe(matched);
    expect(out.matchedByRank).toEqual([36, 35, 19]);
    expect(out.blockingPairs).toBe(0);
  });

  it('has more first-choice applicants than plots at every site', () => {
    for (const site of round.sites) {
      const firstChoice = apps.filter((a) => a.ranking[0] === site.id).length;
      expect(firstChoice, site.name).toBeGreaterThan(site.capacity);
    }
  });

  it('has no justified envy under DA and many cases under Boston', () => {
    const { instance } = buildMarket(round.sites, apps, DEMO_SEED);
    expect(justifiedEnvy(allocate(inputs).matching)).toHaveLength(0);
    expect(justifiedEnvy(boston(instance)).length).toBe(1216);
  });
});
