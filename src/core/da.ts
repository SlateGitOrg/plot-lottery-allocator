import type { Assignment, Instance, Matching } from './types.js';

/** Position of every applicant in each site's order (0 = highest priority). */
export function rankTable(instance: Instance): Record<string, Map<string, number>> {
  const table: Record<string, Map<string, number>> = {};
  for (const [siteId, list] of Object.entries(instance.order)) {
    table[siteId] = new Map(list.map((id, i) => [id, i]));
  }
  return table;
}

function emptyAssignment(instance: Instance): Assignment {
  const out: Assignment = {};
  for (const id of Object.keys(instance.preferences).sort()) out[id] = null;
  return out;
}

/**
 * Applicant-proposing deferred acceptance with site capacities. Each site keeps its best
 * proposers so far and only commits when proposing ends, so a seat is never given away early.
 */
export function deferredAcceptance(instance: Instance): Matching {
  const ranks = rankTable(instance);
  const next: Record<string, number> = {};
  const held: Record<string, string[]> = {};
  for (const siteId of Object.keys(instance.capacities)) held[siteId] = [];
  const queue = Object.keys(instance.preferences).sort();
  for (const id of queue) next[id] = 0;

  while (queue.length > 0) {
    const applicant = queue.pop() as string;
    const list = instance.preferences[applicant] as string[];
    const pointer = next[applicant] as number;
    if (pointer >= list.length) continue;
    next[applicant] = pointer + 1;
    const siteId = list[pointer] as string;
    const rank = ranks[siteId];
    const hold = held[siteId];
    if (!rank || !hold || !rank.has(applicant)) {
      queue.push(applicant);
      continue;
    }
    hold.push(applicant);
    hold.sort((a, b) => (rank.get(a) as number) - (rank.get(b) as number));
    if (hold.length > (instance.capacities[siteId] as number)) {
      queue.push(hold.pop() as string);
    }
  }

  const assignment = emptyAssignment(instance);
  for (const [siteId, hold] of Object.entries(held)) for (const id of hold) assignment[id] = siteId;
  return { instance, assignment };
}
