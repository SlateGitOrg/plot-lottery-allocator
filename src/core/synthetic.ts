import { hexSeed, mulberry32, normal, randInt, shuffle, type Rng } from './rng.js';
import type { Application, Site, Submission } from './types.js';

/** The seed the demo reveals. Any 32-byte seed works; this one keeps the demo reproducible. */
export const DEMO_SEED = 'a3f1c29e7b5d40e88c16f2b9d07e5a4c3b2e1f0d9c8b7a6958473625140f1e2d';

export interface SyntheticRound {
  sites: Site[];
  submissions: Submission[];
}

const SPRING_SITES: Site[] = [
  { id: 'riverside', name: 'Riverside', x: 2.5, y: 3.2, capacity: 12 },
  { id: 'hillcrest', name: 'Hillcrest', x: 6.8, y: 6.5, capacity: 25 },
  { id: 'orchard-lane', name: 'Orchard Lane', x: 4.2, y: 7.4, capacity: 18 },
  { id: 'canal-yard', name: 'Canal Yard', x: 5.6, y: 1.8, capacity: 20 },
  { id: 'millbrook', name: 'Millbrook', x: 8.1, y: 3.0, capacity: 15 },
];

/** Three residential clusters of the town, in kilometres on the council grid. */
const CLUSTERS = [
  { x: 3.0, y: 3.6, sd: 1.3 },
  { x: 6.5, y: 6.0, sd: 1.5 },
  { x: 5.5, y: 2.4, sd: 1.2 },
];

/** Weight of each site in the draw of a preference list; the riverside site is the popular one. */
const POPULARITY: Record<string, number> = {
  riverside: 0.4,
  hillcrest: 0.15,
  'orchard-lane': 0.15,
  'canal-yard': 0.15,
  millbrook: 0.15,
};

function weightedPick(rng: Rng, ids: string[], weight: (id: string) => number): string {
  const total = ids.reduce((sum, id) => sum + weight(id), 0);
  let r = rng() * total;
  for (const id of ids) {
    r -= weight(id);
    if (r < 0) return id;
  }
  return ids[ids.length - 1] as string;
}

function drawRanking(rng: Rng, siteIds: string[], weight: (id: string) => number): string[] {
  const roll = rng();
  const length = roll < 0.1 ? 1 : roll < 0.4 ? 2 : 3;
  const pool = [...siteIds];
  const ranking: string[] = [];
  while (ranking.length < Math.min(length, siteIds.length)) {
    const pick = weightedPick(rng, pool, weight);
    ranking.push(pick);
    pool.splice(pool.indexOf(pick), 1);
  }
  return ranking;
}

/**
 * The spring round: 600 applicants with home coordinates in three clusters, five sites with
 * 90 plots, ranked lists weighted by site popularity (40% rank the riverside site first),
 * 0 to 6 years on the waiting list and 2% who do not live in the council area.
 */
export function springRound(seed = 17, applicants = 600): SyntheticRound {
  const rng = mulberry32(seed);
  const ids = SPRING_SITES.map((s) => s.id);
  const submissions: Submission[] = [];
  for (let i = 1; i <= applicants; i++) {
    const c = CLUSTERS[randInt(rng, 0, CLUSTERS.length - 1)] as (typeof CLUSTERS)[number];
    submissions.push({
      applicantId: `R${String(i).padStart(4, '0')}`,
      x: round2(c.x + normal(rng) * c.sd),
      y: round2(c.y + normal(rng) * c.sd),
      yearsWaiting: randInt(rng, 0, 6),
      ranking: drawRanking(rng, ids, (id) => POPULARITY[id] ?? 0.15),
      resident: rng() >= 0.02,
    });
  }
  return { sites: SPRING_SITES.map((s) => ({ ...s })), submissions };
}

/**
 * A small random round for property tests: 2 to 5 sites of 1 to 6 plots and 20 to 60
 * applicants on a 6 km square, so proximity classes are mixed. Everyone is eligible.
 */
export function randomRound(seed: number): SyntheticRound & { lotterySeed: string } {
  const rng = mulberry32(seed);
  const siteCount = randInt(rng, 2, 5);
  const sites: Site[] = Array.from({ length: siteCount }, (_, i) => ({
    id: `s${i + 1}`,
    name: `Site ${i + 1}`,
    x: round2(rng() * 6),
    y: round2(rng() * 6),
    capacity: randInt(rng, 1, 6),
  }));
  const ids = sites.map((s) => s.id);
  const n = randInt(rng, 20, 60);
  const submissions: Submission[] = Array.from({ length: n }, (_, i) => ({
    applicantId: `a${String(i + 1).padStart(3, '0')}`,
    x: round2(rng() * 6),
    y: round2(rng() * 6),
    yearsWaiting: randInt(rng, 0, 4),
    ranking: shuffle(rng, ids).slice(0, randInt(rng, 1, Math.min(3, ids.length))),
    resident: true,
  }));
  return { sites, submissions, lotterySeed: hexSeed(rng) };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** What the council keeps after screening: the eligible submissions, without the eligibility flag. */
export function eligibleApplications(submissions: readonly Submission[]): Application[] {
  return submissions
    .filter((s) => s.resident)
    .map(({ applicantId, x, y, yearsWaiting, ranking }) => ({
      applicantId,
      x,
      y,
      yearsWaiting,
      ranking,
    }));
}
