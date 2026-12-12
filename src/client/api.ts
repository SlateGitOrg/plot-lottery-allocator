import type { RoundStatus, SiteSummary } from '../core/round.js';
import type { Site } from '../core/types.js';

export interface RoundInfo {
  id: string;
  name: string;
  status: RoundStatus;
  commitment: string;
  sites: Site[];
}

export interface ApplicationPayload {
  applicantId: string;
  resident: boolean;
  x: number;
  y: number;
  yearsWaiting: number;
  /** Site ids, best first. */
  ranking: string[];
}

export interface ResultsPayload {
  roundId: string;
  name: string;
  commitment: string;
  seed: string | null;
  resultHash: string;
  sites: SiteSummary[];
  unmatched: number;
  matchedByRank: number[];
  assignments: { applicantId: string; siteId: string | null; choice: number | null }[];
}

export interface VerifyPayload {
  commitmentMatches: boolean;
  resultHashMatches: boolean;
  stable: boolean;
  publishedResultHash: string;
  recomputedResultHash: string;
  applications: number;
}

export interface Api {
  getRound(roundId: string): Promise<RoundInfo>;
  submitApplication(roundId: string, payload: ApplicationPayload): Promise<void>;
  getResults(roundId: string): Promise<ResultsPayload>;
  verify(roundId: string): Promise<VerifyPayload>;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json' },
  });
  const body: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { error, message } = body as { error?: string; message?: string };
    throw new Error(message ?? error ?? `request failed (${res.status})`);
  }
  return body as T;
}

export const httpApi: Api = {
  getRound: (id) => call(`/api/rounds/${encodeURIComponent(id)}`),
  submitApplication: async (id, payload) => {
    await call(`/api/rounds/${encodeURIComponent(id)}/applications`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getResults: (id) => call(`/api/rounds/${encodeURIComponent(id)}/results`),
  verify: (id) => call(`/api/rounds/${encodeURIComponent(id)}/verify`),
};
