/** A site with a fixed number of plots. Coordinates are kilometres on the council's local grid. */
export interface Site {
  id: string;
  name: string;
  x: number;
  y: number;
  capacity: number;
}

/** An application that has passed validation. `ranking` lists site ids, best first. */
export interface Application {
  applicantId: string;
  x: number;
  y: number;
  yearsWaiting: number;
  ranking: string[];
}

/** What a resident submits. `resident` is the residency-eligibility flag checked by the council. */
export interface Submission extends Application {
  resident: boolean;
}

export type ProximityClass = 0 | 1;

/** Sort key of one applicant at one site. Smaller sorts first (higher priority). */
export interface PriorityKey {
  applicantId: string;
  proximityClass: ProximityClass;
  yearsWaiting: number;
  /** Hex HMAC-SHA256 lottery number of the applicant. */
  lottery: string;
}

/**
 * A many-to-one matching market in its plain form.
 * `order[siteId]` lists every applicant, highest priority first, as a total order.
 */
export interface Instance {
  capacities: Record<string, number>;
  preferences: Record<string, string[]>;
  order: Record<string, string[]>;
}

/** `assignment[applicantId]` is the site id, or `null` when unmatched. */
export type Assignment = Record<string, string | null>;

export interface Matching {
  instance: Instance;
  assignment: Assignment;
}

/** `applicantId` has justified envy towards the seat held at `siteId` by lower-priority `over`. */
export interface JustifiedEnvy {
  applicantId: string;
  siteId: string;
  over: string;
}

export type BlockingPair =
  | { kind: 'justified_envy'; applicantId: string; siteId: string; over: string }
  | { kind: 'unfilled_seat'; applicantId: string; siteId: string };
