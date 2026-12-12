import { describe, expect, it } from 'vitest';
import { boston } from '../../src/core/boston.js';
import { blockingPairs } from '../../src/core/checks.js';
import { deferredAcceptance } from '../../src/core/da.js';
import {
  allAlternativeLists,
  allStableMatchings,
  findProfitableMisreport,
  outcomeRank,
  randomSmallInstance,
} from '../support/bruteforce.js';

const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

describe('brute force on 300 small instances', () => {
  it('enumerates 16 alternative lists for 3 sites', () => {
    expect(allAlternativeLists(['S1', 'S2', 'S3'])).toHaveLength(16);
  });

  it('DA is itself one of the stable matchings', () => {
    for (const seed of SEEDS) {
      const instance = randomSmallInstance(seed);
      const da = deferredAcceptance(instance);
      expect(blockingPairs(da)).toEqual([]);
      expect(allStableMatchings(instance), `instance ${seed}`).toContainEqual(da.assignment);
    }
  });

  it('every applicant weakly prefers DA to every stable matching (applicant-optimality)', () => {
    let withChoice = 0;
    for (const seed of SEEDS) {
      const instance = randomSmallInstance(seed);
      const da = deferredAcceptance(instance).assignment;
      const stable = allStableMatchings(instance);
      if (stable.length > 1) withChoice++;
      for (const other of stable) {
        for (const [id, list] of Object.entries(instance.preferences)) {
          expect(outcomeRank(list, da[id] ?? null), `instance ${seed}, ${id}`).toBeLessThanOrEqual(
            outcomeRank(list, other[id] ?? null),
          );
        }
      }
    }
    // The check is only meaningful if some instances really have several stable matchings.
    expect(withChoice).toBeGreaterThan(20);
  });

  it('no applicant gains from any alternative list under DA (strategy-proofness)', () => {
    for (const seed of SEEDS) {
      const instance = randomSmallInstance(seed);
      for (const id of Object.keys(instance.preferences)) {
        expect(
          findProfitableMisreport(deferredAcceptance, instance, id),
          `instance ${seed}, ${id}`,
        ).toBeNull();
      }
    }
  });

  it('the same search does find profitable misreports under Boston', () => {
    let manipulable = 0;
    for (const seed of SEEDS) {
      const instance = randomSmallInstance(seed);
      for (const id of Object.keys(instance.preferences)) {
        if (findProfitableMisreport(boston, instance, id)) manipulable++;
      }
    }
    expect(manipulable).toBeGreaterThan(10);
  });
});
