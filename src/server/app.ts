import { randomUUID } from 'node:crypto';
import express, { type ErrorRequestHandler, type Express, type Response } from 'express';
import { ZodError, type ZodType } from 'zod';
import { blockingPairs } from '../core/checks.js';
import { explain } from '../core/explain.js';
import { commit, verifyReveal } from '../core/lottery.js';
import {
  allocate,
  canTransition,
  checkSubmission,
  type AllocationInputs,
  type RejectionCode,
} from '../core/round.js';
import type { Submission } from '../core/types.js';
import { createRoundSchema, revealSchema, submissionSchema } from './schemas.js';
import type { Repos, RoundDoc, StoredAssignment } from './repo/types.js';

export interface AppOptions {
  repos: Repos;
  clock: () => Date;
  newId?: () => string;
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string = code,
  ) {
    super(message);
  }
}

const REJECTION_STATUS: Record<RejectionCode, number> = {
  round_not_open: 409,
  duplicate_application: 409,
  not_eligible: 422,
  no_sites: 400,
  too_many_sites: 400,
  duplicate_site: 400,
  unknown_site: 400,
};

function parse<T>(schema: ZodType<T>, body: unknown): T {
  const out = schema.safeParse(body);
  if (out.success) return out.data;
  const detail = out.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`);
  throw new HttpError(400, 'invalid_request', detail.join('; '));
}

export function createApp({ repos, clock, newId = randomUUID }: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  const now = () => clock().toISOString();

  async function loadRound(id: string): Promise<RoundDoc> {
    const round = await repos.rounds.get(id);
    if (!round) throw new HttpError(404, 'round_not_found');
    return round;
  }

  async function inputsOf(round: RoundDoc): Promise<AllocationInputs> {
    if (round.seed === undefined) throw new HttpError(409, 'seed_not_revealed');
    return {
      sites: round.sites,
      applications: await repos.applications.list(round.id),
      seed: round.seed,
      proximityKm: round.proximityKm,
    };
  }

  function requireAllocated(round: RoundDoc): asserts round is RoundDoc & {
    seed: string;
    result: NonNullable<RoundDoc['result']>;
  } {
    if (round.status !== 'allocated' || !round.result || round.seed === undefined) {
      throw new HttpError(409, 'not_allocated', 'the round has not been allocated yet');
    }
  }

  async function move(
    round: RoundDoc,
    to: RoundDoc['status'],
    patch: Parameters<Repos['rounds']['transition']>[3],
    code: string,
  ) {
    if (!canTransition(round.status, to))
      throw new HttpError(409, code, `round is ${round.status}`);
    const updated = await repos.rounds.transition(round.id, round.status, to, patch);
    if (!updated) throw new HttpError(409, code, `round is ${round.status}`);
    return updated;
  }

  app.post('/api/rounds', async (req, res) => {
    const body = parse(createRoundSchema, req.body);
    const at = now();
    // One insert: the round is born open with its commitment already stored, so a failure
    // cannot leave a draft round that nothing can open.
    const open: RoundDoc = {
      id: newId(),
      name: body.name,
      status: 'open',
      commitment: body.commitment,
      sites: body.sites,
      proximityKm: body.proximityKm,
      createdAt: at,
      openedAt: at,
    };
    await repos.rounds.create(open);
    res.status(201).json(publicRound(open));
  });

  app.get('/api/rounds/:id', async (req, res) => {
    res.json(publicRound(await loadRound(req.params.id)));
  });

  app.post('/api/rounds/:id/applications', async (req, res) => {
    const round = await loadRound(req.params.id);
    const submission: Submission = parse(submissionSchema, req.body);
    const already = await repos.applications.has(round.id, submission.applicantId);
    const checked = checkSubmission(round, submission, already);
    if (!checked.ok)
      throw new HttpError(REJECTION_STATUS[checked.code], checked.code, checked.message);
    const stored = await repos.applications.insert(round.id, checked.application);
    if (stored === 'duplicate') {
      throw new HttpError(409, 'duplicate_application', 'one application per applicant');
    }
    // The status was read before the insert, so close may have landed in between. Look again:
    // if the round is no longer open this application must not enter the allocation, so back
    // it out. Close happens-before any later reveal and allocate, which read the list afterwards.
    const after = await repos.rounds.get(round.id);
    if (after?.status !== 'open') {
      await repos.applications.remove(round.id, checked.application.applicantId);
      throw new HttpError(409, 'round_not_open', 'applications are not open');
    }
    res.status(201).json({ applicantId: checked.application.applicantId, status: 'received' });
  });

  app.post('/api/rounds/:id/close', async (req, res) => {
    const round = await loadRound(req.params.id);
    const closed = await move(round, 'closed', { closedAt: now() }, 'round_not_open');
    res.json(publicRound(closed));
  });

  app.post('/api/rounds/:id/reveal', async (req, res) => {
    const round = await loadRound(req.params.id);
    const { seed } = parse(revealSchema, req.body);
    if (round.status !== 'closed') throw new HttpError(409, 'round_not_closed');
    if (!verifyReveal(seed, round.commitment)) {
      throw new HttpError(422, 'seed_mismatch', 'the seed does not match the published commitment');
    }
    const revealed = await move(round, 'revealed', { seed, revealedAt: now() }, 'round_not_closed');
    res.json(publicRound(revealed));
  });

  app.post('/api/rounds/:id/allocate', async (req, res) => {
    const round = await loadRound(req.params.id);
    if (round.status === 'allocated') throw new HttpError(409, 'already_allocated');
    if (round.status !== 'revealed') throw new HttpError(409, 'seed_not_revealed');
    const inputs = await inputsOf(round);
    const result = allocate(inputs);
    const assignments: StoredAssignment[] = Object.entries(result.assignment).map(
      ([applicantId, siteId]) => ({
        applicantId,
        siteId,
        choice:
          siteId === null
            ? null
            : (result.matching.instance.preferences[applicantId] as string[]).indexOf(siteId) + 1,
      }),
    );
    const updated = await move(
      round,
      'allocated',
      {
        allocatedAt: now(),
        result: {
          resultHash: result.resultHash,
          assignments,
          sites: result.sites,
          unmatched: result.unmatched,
          matchedByRank: result.matchedByRank,
        },
      },
      'already_allocated',
    );
    res.json(resultsBody(updated));
  });

  app.get('/api/rounds/:id/results', async (req, res) => {
    const round = await loadRound(req.params.id);
    requireAllocated(round);
    res.json(resultsBody(round));
  });

  app.get('/api/rounds/:id/verify', async (req, res) => {
    const round = await loadRound(req.params.id);
    requireAllocated(round);
    const inputs = await inputsOf(round);
    const recomputed = allocate(inputs);
    res.json({
      commitmentMatches: verifyReveal(round.seed, round.commitment),
      resultHashMatches: recomputed.resultHash === round.result.resultHash,
      stable: blockingPairs(recomputed.matching).length === 0,
      commitment: round.commitment,
      commitmentOfSeed: commit(round.seed),
      publishedResultHash: round.result.resultHash,
      recomputedResultHash: recomputed.resultHash,
      applications: inputs.applications.length,
    });
  });

  // Everything needed to re-run the allocation independently: published once the seed is
  // revealed, so a resident can hash the seed, recompute lottery numbers and the matching.
  app.get('/api/rounds/:id/inputs', async (req, res) => {
    const round = await loadRound(req.params.id);
    const inputs = await inputsOf(round);
    res.json({
      roundId: round.id,
      commitment: round.commitment,
      seed: inputs.seed,
      proximityKm: inputs.proximityKm,
      sites: inputs.sites,
      applications: inputs.applications,
      resultHash: round.result?.resultHash ?? null,
    });
  });

  app.get('/api/rounds/:id/explain/:applicantId', async (req, res) => {
    const round = await loadRound(req.params.id);
    requireAllocated(round);
    const explanation = explain(await inputsOf(round), req.params.applicantId);
    if (!explanation) throw new HttpError(404, 'applicant_not_found');
    res.json(explanation);
  });

  const onError: ErrorRequestHandler = (err, _req, res: Response, _next) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.code, message: err.message });
    } else if (err instanceof ZodError) {
      res.status(400).json({ error: 'invalid_request', message: err.message });
    } else if ((err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'invalid_json', message: 'request body is not valid JSON' });
    } else {
      console.error(err);
      res.status(500).json({ error: 'internal_error' });
    }
  };
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });
  app.use(onError);
  return app;
}

function publicRound(round: RoundDoc) {
  return {
    id: round.id,
    name: round.name,
    status: round.status,
    commitment: round.commitment,
    sites: round.sites,
    proximityKm: round.proximityKm,
    seed: round.seed ?? null,
    createdAt: round.createdAt,
    openedAt: round.openedAt ?? null,
    closedAt: round.closedAt ?? null,
    revealedAt: round.revealedAt ?? null,
    allocatedAt: round.allocatedAt ?? null,
  };
}

function resultsBody(round: RoundDoc) {
  const result = round.result as NonNullable<RoundDoc['result']>;
  return {
    roundId: round.id,
    name: round.name,
    status: round.status,
    commitment: round.commitment,
    seed: round.seed ?? null,
    resultHash: result.resultHash,
    sites: result.sites,
    unmatched: result.unmatched,
    matchedByRank: result.matchedByRank,
    assignments: result.assignments,
  };
}
