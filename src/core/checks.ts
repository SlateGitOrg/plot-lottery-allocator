import { rankTable } from './da.js';
import type { BlockingPair, JustifiedEnvy, Matching } from './types.js';

function matchedBySite(matching: Matching): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const siteId of Object.keys(matching.instance.capacities)) out[siteId] = [];
  for (const [id, siteId] of Object.entries(matching.assignment)) {
    if (siteId !== null) (out[siteId] ??= []).push(id);
  }
  return out;
}

/** Sites an applicant strictly prefers to the one they hold (all listed sites when unmatched). */
function strictlyPreferred(matching: Matching, applicantId: string): string[] {
  const list = matching.instance.preferences[applicantId] ?? [];
  const current = matching.assignment[applicantId] ?? null;
  return current === null ? list : list.slice(0, list.indexOf(current));
}

/**
 * Every (applicant, site, lower-priority holder) where the applicant prefers the site to
 * their own seat and the site's order puts them ahead of someone who holds a seat there.
 */
export function justifiedEnvy(matching: Matching): JustifiedEnvy[] {
  const ranks = rankTable(matching.instance);
  const held = matchedBySite(matching);
  const out: JustifiedEnvy[] = [];
  for (const applicantId of Object.keys(matching.instance.preferences).sort()) {
    for (const siteId of strictlyPreferred(matching, applicantId)) {
      const rank = ranks[siteId];
      const mine = rank?.get(applicantId);
      if (rank === undefined || mine === undefined) continue;
      for (const other of [...(held[siteId] ?? [])].sort()) {
        if ((rank.get(other) as number) > mine) out.push({ applicantId, siteId, over: other });
      }
    }
  }
  return out;
}

/**
 * Blocking pairs: justified envy, plus an applicant who prefers a site that still has an
 * empty seat. A matching with none of these is stable.
 */
export function blockingPairs(matching: Matching): BlockingPair[] {
  const held = matchedBySite(matching);
  const out: BlockingPair[] = justifiedEnvy(matching).map((e) => ({
    kind: 'justified_envy' as const,
    ...e,
  }));
  const ranks = rankTable(matching.instance);
  for (const applicantId of Object.keys(matching.instance.preferences).sort()) {
    for (const siteId of strictlyPreferred(matching, applicantId)) {
      const free = (matching.instance.capacities[siteId] ?? 0) - (held[siteId]?.length ?? 0);
      if (free > 0 && ranks[siteId]?.has(applicantId)) {
        out.push({ kind: 'unfilled_seat', applicantId, siteId });
      }
    }
  }
  return out;
}

/** How many matched applicants got their 1st, 2nd, ... choice. */
export function matchedByRank(matching: Matching): number[] {
  const maxLen = Math.max(0, ...Object.values(matching.instance.preferences).map((l) => l.length));
  const counts = new Array<number>(maxLen).fill(0);
  for (const [id, siteId] of Object.entries(matching.assignment)) {
    if (siteId === null) continue;
    const i = (matching.instance.preferences[id] as string[]).indexOf(siteId);
    counts[i] = (counts[i] ?? 0) + 1;
  }
  return counts;
}
