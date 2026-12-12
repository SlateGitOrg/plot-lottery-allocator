import { mulberry32, randInt, shuffle } from '../../src/core/rng.js';
import type { Assignment, Instance, Matching } from '../../src/core/types.js';

/**
 * Stability from the definition, written without src/core/checks: nobody holds a seat they
 * rank below a site that has a free seat or that holds someone the site ranks below them.
 */
export function isStable(instance: Instance, assignment: Assignment): boolean {
  for (const [a, list] of Object.entries(instance.preferences)) {
    const mine = assignment[a] ?? null;
    const better = mine === null ? list : list.slice(0, list.indexOf(mine));
    for (const s of better) {
      const order = instance.order[s] as string[];
      const rankOfA = order.indexOf(a);
      if (rankOfA === -1) continue;
      const holders = Object.keys(assignment).filter((h) => assignment[h] === s);
      if (holders.length < (instance.capacities[s] as number)) return false;
      if (holders.some((h) => order.indexOf(h) > rankOfA)) return false;
    }
  }
  return true;
}

/** Every feasible assignment with no blocking pair. Exponential: only for tiny instances. */
export function allStableMatchings(instance: Instance): Assignment[] {
  const applicants = Object.keys(instance.preferences).sort();
  const found: Assignment[] = [];
  const load: Record<string, number> = {};
  const current: Assignment = {};

  const walk = (i: number): void => {
    if (i === applicants.length) {
      const matching: Matching = { instance, assignment: { ...current } };
      if (isStable(instance, matching.assignment)) found.push(matching.assignment);
      return;
    }
    const id = applicants[i] as string;
    const options: (string | null)[] = [null, ...(instance.preferences[id] as string[])];
    for (const siteId of options) {
      if (siteId !== null && (load[siteId] ?? 0) >= (instance.capacities[siteId] as number))
        continue;
      current[id] = siteId;
      if (siteId !== null) load[siteId] = (load[siteId] ?? 0) + 1;
      walk(i + 1);
      if (siteId !== null) load[siteId] = (load[siteId] as number) - 1;
    }
  };
  walk(0);
  return found;
}

/** Position of the outcome in the applicant's true list; unmatched or unlisted is Infinity. */
export function outcomeRank(truth: string[], outcome: string | null): number {
  if (outcome === null) return Infinity;
  const i = truth.indexOf(outcome);
  return i === -1 ? Infinity : i;
}

/** All lists made of 0 to 3 distinct sites, in every order (16 lists for 3 sites). */
export function allAlternativeLists(siteIds: string[], maxLen = 3): string[][] {
  const out: string[][] = [[]];
  const extend = (prefix: string[]): void => {
    if (prefix.length === maxLen) return;
    for (const id of siteIds) {
      if (prefix.includes(id)) continue;
      const next = [...prefix, id];
      out.push(next);
      extend(next);
    }
  };
  extend([]);
  return out;
}

export type Mechanism = (instance: Instance) => Matching;

/** An alternative list that gives `applicantId` a strictly better outcome than telling the truth. */
export function findProfitableMisreport(
  mechanism: Mechanism,
  instance: Instance,
  applicantId: string,
): { list: string[]; outcome: string | null } | null {
  const truth = instance.preferences[applicantId] as string[];
  const honest = outcomeRank(truth, mechanism(instance).assignment[applicantId] ?? null);
  for (const list of allAlternativeLists(Object.keys(instance.capacities))) {
    const tried: Instance = {
      ...instance,
      preferences: { ...instance.preferences, [applicantId]: list },
    };
    const outcome = mechanism(tried).assignment[applicantId] ?? null;
    if (outcomeRank(truth, outcome) < honest) return { list, outcome };
  }
  return null;
}

/** A random instance: 4-6 applicants, 3 sites of 1-2 seats, lists of 2-3 sites and priority orders. */
export function randomSmallInstance(seed: number): Instance {
  const rng = mulberry32(seed);
  const siteIds = ['S1', 'S2', 'S3'];
  const applicants = Array.from({ length: randInt(rng, 4, 6) }, (_, i) => `p${i + 1}`);
  const capacities: Record<string, number> = {};
  const order: Record<string, string[]> = {};
  for (const s of siteIds) {
    capacities[s] = randInt(rng, 1, 2);
    order[s] = shuffle(rng, applicants);
  }
  const preferences: Record<string, string[]> = {};
  for (const a of applicants) {
    preferences[a] = shuffle(rng, siteIds).slice(0, randInt(rng, 2, 3));
  }
  return { capacities, preferences, order };
}
