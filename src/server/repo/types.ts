import type { RoundStatus, SiteSummary } from '../../core/round.js';
import type { Application, Site } from '../../core/types.js';

export interface StoredAssignment {
  applicantId: string;
  siteId: string | null;
  /** 1 for a first choice, 2 for a second, ...; null when unmatched. */
  choice: number | null;
}

export interface StoredResult {
  resultHash: string;
  assignments: StoredAssignment[];
  sites: SiteSummary[];
  unmatched: number;
  matchedByRank: number[];
}

export interface RoundDoc {
  id: string;
  name: string;
  status: RoundStatus;
  /** SHA-256 of the seed, published when applications open. */
  commitment: string;
  sites: Site[];
  proximityKm: number;
  createdAt: string;
  openedAt?: string;
  closedAt?: string;
  revealedAt?: string;
  allocatedAt?: string;
  /** Present from `revealed` on. */
  seed?: string;
  /** Present once `allocated`. */
  result?: StoredResult;
}

export type RoundPatch = Partial<Omit<RoundDoc, 'id' | 'status'>>;

export interface RoundRepo {
  /** Insert a new round; rejects if the id is taken. */
  create(round: RoundDoc): Promise<void>;
  get(id: string): Promise<RoundDoc | null>;
  /**
   * Move a round from `from` to `to` and apply `patch`, but only if it is still in `from`.
   * Returns the updated round, or null if the round is missing or in another status.
   */
  transition(
    id: string,
    from: RoundStatus,
    to: RoundStatus,
    patch?: RoundPatch,
  ): Promise<RoundDoc | null>;
}

export interface ApplicationRepo {
  /** Store an application; `duplicate` if this applicant already applied to the round. */
  insert(roundId: string, application: Application): Promise<'created' | 'duplicate'>;
  /** Remove one stored application (used to back out an insert that raced with close). */
  remove(roundId: string, applicantId: string): Promise<void>;
  has(roundId: string, applicantId: string): Promise<boolean>;
  /** All applications of a round, sorted by applicant id. */
  list(roundId: string): Promise<Application[]>;
}

export interface Repos {
  rounds: RoundRepo;
  applications: ApplicationRepo;
}
