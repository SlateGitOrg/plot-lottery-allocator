import { lotteryNumber } from './lottery.js';
import type { Application, Instance, PriorityKey, ProximityClass, Site } from './types.js';

/** Residents living within this distance of a site get priority there. */
export const PROXIMITY_KM = 1;

export function proximityClass(
  app: Pick<Application, 'x' | 'y'>,
  site: Pick<Site, 'x' | 'y'>,
  radiusKm: number = PROXIMITY_KM,
): ProximityClass {
  return Math.hypot(app.x - site.x, app.y - site.y) <= radiusKm ? 0 : 1;
}

function cmp(a: string | number, b: string | number): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Total order on one site's applicants: proximity class (0 first), then more years on the
 * waiting list, then the smaller lottery number, then the applicant id as a final tie-break.
 */
export function comparePriority(a: PriorityKey, b: PriorityKey): number {
  return (
    cmp(a.proximityClass, b.proximityClass) ||
    cmp(b.yearsWaiting, a.yearsWaiting) ||
    cmp(a.lottery, b.lottery) ||
    cmp(a.applicantId, b.applicantId)
  );
}

export type PriorityKeys = Record<string, Record<string, PriorityKey>>;

export interface BuiltMarket {
  instance: Instance;
  /** keys[siteId][applicantId] */
  keys: PriorityKeys;
  lottery: Record<string, string>;
}

/** Derive every site's priority order from the applications and the revealed seed. */
export function buildMarket(
  sites: readonly Site[],
  applications: readonly Application[],
  seedHex: string,
  radiusKm: number = PROXIMITY_KM,
): BuiltMarket {
  const lottery: Record<string, string> = {};
  for (const app of applications)
    lottery[app.applicantId] = lotteryNumber(seedHex, app.applicantId);

  const keys: PriorityKeys = {};
  const order: Record<string, string[]> = {};
  const capacities: Record<string, number> = {};
  for (const site of sites) {
    capacities[site.id] = site.capacity;
    const siteKeys: Record<string, PriorityKey> = {};
    for (const app of applications) {
      siteKeys[app.applicantId] = {
        applicantId: app.applicantId,
        proximityClass: proximityClass(app, site, radiusKm),
        yearsWaiting: app.yearsWaiting,
        lottery: lottery[app.applicantId] as string,
      };
    }
    keys[site.id] = siteKeys;
    order[site.id] = Object.values(siteKeys)
      .sort(comparePriority)
      .map((k) => k.applicantId);
  }

  const preferences: Record<string, string[]> = {};
  for (const app of applications) preferences[app.applicantId] = [...app.ranking];
  return { instance: { capacities, preferences, order }, keys, lottery };
}
