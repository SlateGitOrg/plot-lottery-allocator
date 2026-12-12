import { describe, expect, it } from 'vitest';
import { boston } from '../../src/core/boston.js';
import { blockingPairs } from '../../src/core/checks.js';
import { deferredAcceptance } from '../../src/core/da.js';
import { buildMarket } from '../../src/core/priority.js';
import { eligibleApplications, randomRound } from '../../src/core/synthetic.js';
import { isStable } from '../support/bruteforce.js';

describe('stability on generated rounds', () => {
  it('deferred acceptance leaves 0 blocking pairs on 500 seeded rounds of 20-60 applicants', () => {
    let applicants = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const round = randomRound(seed);
      const apps = eligibleApplications(round.submissions);
      applicants += apps.length;
      expect(apps.length).toBeGreaterThanOrEqual(20);
      expect(apps.length).toBeLessThanOrEqual(60);
      const m = deferredAcceptance(buildMarket(round.sites, apps, round.lotterySeed).instance);
      expect(blockingPairs(m), `round ${seed}`).toEqual([]);
      expect(isStable(m.instance, m.assignment), `independent oracle, round ${seed}`).toBe(true);
    }
    expect(applicants).toBeGreaterThan(500 * 20);
  });

  it('respects capacities and only assigns listed sites', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const round = randomRound(seed);
      const apps = eligibleApplications(round.submissions);
      const { instance } = buildMarket(round.sites, apps, round.lotterySeed);
      const { assignment } = deferredAcceptance(instance);
      const load: Record<string, number> = {};
      for (const [id, site] of Object.entries(assignment)) {
        if (site === null) continue;
        expect(instance.preferences[id]).toContain(site);
        load[site] = (load[site] ?? 0) + 1;
      }
      for (const [site, n] of Object.entries(load))
        expect(n).toBeLessThanOrEqual(instance.capacities[site] as number);
    }
  });

  it('the independent oracle and blockingPairs agree on Boston matchings', () => {
    let unstable = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const round = randomRound(seed);
      const apps = eligibleApplications(round.submissions);
      const m = boston(buildMarket(round.sites, apps, round.lotterySeed).instance);
      const stable = isStable(m.instance, m.assignment);
      expect(stable, `round ${seed}`).toBe(blockingPairs(m).length === 0);
      if (!stable) unstable++;
    }
    expect(unstable).toBeGreaterThan(10);
  });

  it('Boston is not stable on at least one of the same rounds', () => {
    let unstable = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const round = randomRound(seed);
      const apps = eligibleApplications(round.submissions);
      if (
        blockingPairs(boston(buildMarket(round.sites, apps, round.lotterySeed).instance)).length > 0
      )
        unstable++;
    }
    expect(unstable).toBeGreaterThan(10);
  });
});
