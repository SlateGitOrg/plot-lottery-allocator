import { rankTable } from './da.js';
import type { Assignment, Instance, Matching } from './types.js';

/**
 * The immediate-acceptance ("Boston") mechanism the council used. In round k every unmatched
 * applicant applies to their k-th choice and each site admits its best applicants up to the
 * seats it has left, for good. A first choice therefore beats any later choice, whatever the
 * site's own priorities say, which is what makes an honest ranking costly.
 */
export function boston(instance: Instance): Matching {
  const ranks = rankTable(instance);
  const assignment: Assignment = {};
  for (const id of Object.keys(instance.preferences).sort()) assignment[id] = null;
  const seatsLeft: Record<string, number> = { ...instance.capacities };
  const maxLen = Math.max(0, ...Object.values(instance.preferences).map((l) => l.length));

  for (let round = 0; round < maxLen; round++) {
    const proposals: Record<string, string[]> = {};
    for (const [id, siteId] of Object.entries(assignment)) {
      if (siteId !== null) continue;
      const target = (instance.preferences[id] as string[])[round];
      if (target === undefined || !ranks[target]?.has(id)) continue;
      (proposals[target] ??= []).push(id);
    }
    for (const [siteId, ids] of Object.entries(proposals)) {
      const rank = ranks[siteId] as Map<string, number>;
      ids.sort((a, b) => (rank.get(a) as number) - (rank.get(b) as number));
      const admitted = ids.slice(0, seatsLeft[siteId] ?? 0);
      for (const id of admitted) assignment[id] = siteId;
      seatsLeft[siteId] = (seatsLeft[siteId] ?? 0) - admitted.length;
    }
  }
  return { instance, assignment };
}
