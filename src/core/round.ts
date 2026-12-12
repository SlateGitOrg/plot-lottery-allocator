import { createHash } from 'node:crypto';
import { blockingPairs, matchedByRank } from './checks.js';
import { deferredAcceptance } from './da.js';
import { buildMarket, PROXIMITY_KM } from './priority.js';
import type { Application, Assignment, Matching, Site, Submission } from './types.js';

export const MAX_RANKED_SITES = 3;

export type RoundStatus = 'draft' | 'open' | 'closed' | 'revealed' | 'allocated';

/** The only legal move out of each status. */
const NEXT: Record<RoundStatus, RoundStatus | null> = {
  draft: 'open',
  open: 'closed',
  closed: 'revealed',
  revealed: 'allocated',
  allocated: null,
};

export function nextStatus(status: RoundStatus): RoundStatus | null {
  return NEXT[status];
}

export function canTransition(from: RoundStatus, to: RoundStatus): boolean {
  return NEXT[from] === to;
}

export type RejectionCode =
  | 'round_not_open'
  | 'no_sites'
  | 'too_many_sites'
  | 'duplicate_site'
  | 'unknown_site'
  | 'not_eligible'
  | 'duplicate_application';

export type SubmissionCheck =
  { ok: true; application: Application } | { ok: false; code: RejectionCode; message: string };

/** Semantic validation of one application against the round it is sent to. */
export function checkSubmission(
  round: { status: RoundStatus; sites: readonly Pick<Site, 'id'>[] },
  submission: Submission,
  alreadyApplied: boolean,
): SubmissionCheck {
  const reject = (code: RejectionCode, message: string): SubmissionCheck => ({
    ok: false,
    code,
    message,
  });
  const { ranking } = submission;
  if (ranking.length === 0) return reject('no_sites', 'rank at least one site');
  if (ranking.length > MAX_RANKED_SITES) {
    return reject('too_many_sites', `rank at most ${MAX_RANKED_SITES} sites`);
  }
  if (new Set(ranking).size !== ranking.length) {
    return reject('duplicate_site', 'a site can be ranked only once');
  }
  const known = new Set(round.sites.map((s) => s.id));
  const unknown = ranking.find((id) => !known.has(id));
  if (unknown !== undefined) return reject('unknown_site', `unknown site ${unknown}`);
  if (round.status !== 'open') return reject('round_not_open', 'applications are not open');
  if (!submission.resident) {
    return reject('not_eligible', 'applicants must live in the council area');
  }
  if (alreadyApplied) return reject('duplicate_application', 'one application per applicant');
  const { applicantId, x, y, yearsWaiting } = submission;
  return { ok: true, application: { applicantId, x, y, yearsWaiting, ranking: [...ranking] } };
}

/** JSON with sorted object keys and no whitespace: the same value always gives the same text. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

export interface AllocationInputs {
  sites: readonly Site[];
  applications: readonly Application[];
  seed: string;
  proximityKm?: number;
}

function sortedById<T extends { id?: string; applicantId?: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const x = (a.id ?? a.applicantId) as string;
    const y = (b.id ?? b.applicantId) as string;
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

/** SHA-256 of the canonical JSON of the inputs, the revealed seed and the matching. */
export function resultHash(inputs: AllocationInputs, assignment: Assignment): string {
  const body = {
    inputs: {
      proximityKm: inputs.proximityKm ?? PROXIMITY_KM,
      sites: sortedById(inputs.sites),
      applications: sortedById(inputs.applications),
    },
    seed: inputs.seed,
    matching: assignment,
  };
  return createHash('sha256').update(canonicalJson(body), 'utf8').digest('hex');
}

export interface PriorityCutoff {
  proximityClass: 0 | 1;
  yearsWaiting: number;
}

export interface SiteSummary {
  siteId: string;
  name: string;
  capacity: number;
  filled: number;
  /** The lowest-priority applicant admitted, or null when the site admitted nobody. */
  lowestAdmitted: PriorityCutoff | null;
}

export interface AllocationResult {
  resultHash: string;
  matching: Matching;
  assignment: Assignment;
  sites: SiteSummary[];
  unmatched: number;
  matchedByRank: number[];
  blockingPairs: number;
}

/** Run the whole allocation from stored inputs. Pure: the same inputs always give the same result. */
export function allocate(inputs: AllocationInputs): AllocationResult {
  const radius = inputs.proximityKm ?? PROXIMITY_KM;
  const market = buildMarket(inputs.sites, inputs.applications, inputs.seed, radius);
  const matching = deferredAcceptance(market.instance);

  const sites: SiteSummary[] = sortedById(inputs.sites).map((site) => {
    const admitted = Object.entries(matching.assignment)
      .filter(([, siteId]) => siteId === site.id)
      .map(([id]) => id);
    const order = market.instance.order[site.id] as string[];
    const lowestId = [...admitted].sort((a, b) => order.indexOf(a) - order.indexOf(b)).pop();
    const key = lowestId === undefined ? undefined : market.keys[site.id]?.[lowestId];
    return {
      siteId: site.id,
      name: site.name,
      capacity: site.capacity,
      filled: admitted.length,
      lowestAdmitted: key
        ? { proximityClass: key.proximityClass, yearsWaiting: key.yearsWaiting }
        : null,
    };
  });

  return {
    resultHash: resultHash(inputs, matching.assignment),
    matching,
    assignment: matching.assignment,
    sites,
    unmatched: Object.values(matching.assignment).filter((s) => s === null).length,
    matchedByRank: matchedByRank(matching),
    blockingPairs: blockingPairs(matching).length,
  };
}
