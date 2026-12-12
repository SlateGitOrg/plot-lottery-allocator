import { buildMarket } from './priority.js';
import { allocate, type AllocationInputs } from './round.js';
import type { PriorityKey } from './types.js';

export interface SiteExplanation {
  siteId: string;
  choice: number;
  priority: { proximityClass: 0 | 1; yearsWaiting: number; lottery: string };
  outcome: 'admitted' | 'full_of_higher_priority' | 'not_needed';
  /** For a rejection: the lowest priority that was admitted, which this applicant did not beat. */
  cutoff: { proximityClass: 0 | 1; yearsWaiting: number } | null;
  text: string;
}

export interface Explanation {
  applicantId: string;
  siteId: string | null;
  sites: SiteExplanation[];
}

function describe(key: Pick<PriorityKey, 'proximityClass' | 'yearsWaiting'>): string {
  const place = key.proximityClass === 0 ? 'living within 1 km' : 'living further away';
  return `${place}, ${key.yearsWaiting} year${key.yearsWaiting === 1 ? '' : 's'} waiting`;
}

function tiedWith(
  cutoff: { proximityClass: 0 | 1; yearsWaiting: number } | null,
  mine: PriorityKey,
): boolean {
  return (
    cutoff !== null &&
    cutoff.proximityClass === mine.proximityClass &&
    cutoff.yearsWaiting === mine.yearsWaiting
  );
}

/** Walk through an applicant's list and say why each site did or did not admit them. */
export function explain(inputs: AllocationInputs, applicantId: string): Explanation | null {
  const app = inputs.applications.find((a) => a.applicantId === applicantId);
  if (!app) return null;
  const result = allocate(inputs);
  const market = buildMarket(inputs.sites, inputs.applications, inputs.seed, inputs.proximityKm);
  const final = result.assignment[applicantId] ?? null;
  const finalIndex = final === null ? app.ranking.length : app.ranking.indexOf(final);

  const sites = app.ranking.map((siteId, i): SiteExplanation => {
    const mine = market.keys[siteId]?.[applicantId] as PriorityKey;
    const priority = {
      proximityClass: mine.proximityClass,
      yearsWaiting: mine.yearsWaiting,
      lottery: mine.lottery,
    };
    const summary = result.sites.find((s) => s.siteId === siteId);
    const name = inputs.sites.find((s) => s.id === siteId)?.name ?? siteId;
    if (i === finalIndex) {
      return {
        siteId,
        choice: i + 1,
        priority,
        outcome: 'admitted',
        cutoff: null,
        text: `${name} (choice ${i + 1}): admitted with ${describe(mine)}.`,
      };
    }
    if (i < finalIndex) {
      const cutoff = summary?.lowestAdmitted ?? null;
      return {
        siteId,
        choice: i + 1,
        priority,
        outcome: 'full_of_higher_priority',
        cutoff,
        text:
          `${name} (choice ${i + 1}): all ${summary?.capacity ?? 0} plots went to applicants with ` +
          `higher priority; the last admitted was ${cutoff ? describe(cutoff) : 'nobody'}, ` +
          `you were ${describe(mine)}` +
          (tiedWith(cutoff, mine)
            ? ', so the lottery number decided and yours was drawn later.'
            : '.'),
      };
    }
    return {
      siteId,
      choice: i + 1,
      priority,
      outcome: 'not_needed',
      cutoff: null,
      text: `${name} (choice ${i + 1}): not needed, a higher choice admitted you.`,
    };
  });
  return { applicantId, siteId: final, sites };
}
