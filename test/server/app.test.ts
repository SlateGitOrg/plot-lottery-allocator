import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { allocate } from '../../src/core/round.js';
import { verifyReveal } from '../../src/core/lottery.js';
import { memoryRepos } from '../../src/server/repo/memory.js';
import { OTHER_SEED, TEST_SEED } from '../support/fixtures.js';
import {
  makeApp,
  openRoundWithApplications,
  roundBody,
  runToAllocated,
  submissionOf,
} from './helpers.js';

describe('round creation', () => {
  it('opens a round and stores the commitment', async () => {
    const { app, repos } = makeApp();
    const res = await request(app).post('/api/rounds').send(roundBody).expect(201);
    expect(res.body).toMatchObject({
      status: 'open',
      commitment: roundBody.commitment,
      seed: null,
    });
    expect((await repos.rounds.get(res.body.id))?.status).toBe('open');
  });

  it('rejects bad commitments, duplicate site ids and malformed JSON with 400', async () => {
    const { app } = makeApp();
    await request(app)
      .post('/api/rounds')
      .send({ ...roundBody, commitment: 'abc' })
      .expect(400);
    const dup = [roundBody.sites[0], roundBody.sites[0]];
    await request(app)
      .post('/api/rounds')
      .send({ ...roundBody, sites: dup })
      .expect(400);
    const bad = await request(app)
      .post('/api/rounds')
      .set('content-type', 'application/json')
      .send('{oops');
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('invalid_json');
  });

  it('answers 404 for unknown rounds and routes', async () => {
    const { app } = makeApp();
    await request(app).get('/api/rounds/nope').expect(404);
    await request(app).get('/api/other').expect(404);
  });
});

describe('applications', () => {
  it('accepts valid applications and refuses a second one from the same applicant', async () => {
    const { app } = makeApp();
    const id = await openRoundWithApplications(app);
    const again = await request(app)
      .post(`/api/rounds/${id}/applications`)
      .send(submissionOf('a1'));
    expect(again.status).toBe(409);
    expect(again.body.error).toBe('duplicate_application');
  });

  it('returns 400 for a fourth ranked site and for a repeated site', async () => {
    const { app } = makeApp();
    const id = await openRoundWithApplications(app);
    const base = { ...submissionOf('a1'), applicantId: 'n1' };
    await request(app)
      .post(`/api/rounds/${id}/applications`)
      .send({ ...base, ranking: ['X', 'Y', 'Z', 'W'] })
      .expect(400);
    const repeated = await request(app)
      .post(`/api/rounds/${id}/applications`)
      .send({ ...base, ranking: ['X', 'X'] });
    expect(repeated.status).toBe(400);
    expect(repeated.body.error).toBe('duplicate_site');
  });

  it('returns 422 for an applicant who is not a resident', async () => {
    const { app } = makeApp();
    const id = await openRoundWithApplications(app);
    const res = await request(app)
      .post(`/api/rounds/${id}/applications`)
      .send({ ...submissionOf('a1'), applicantId: 'n2', resident: false });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('not_eligible');
  });

  it('returns 409 round_not_open after the round closes', async () => {
    const { app } = makeApp();
    const id = await openRoundWithApplications(app);
    await request(app).post(`/api/rounds/${id}/close`).expect(200);
    const res = await request(app)
      .post(`/api/rounds/${id}/applications`)
      .send({ ...submissionOf('a1'), applicantId: 'late' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('round_not_open');
  });
});

describe('applications in flight when the round closes', () => {
  it('rejects an application stored after close and keeps it out of the allocation', async () => {
    const repos = memoryRepos();
    const { app } = makeApp(repos);
    const id = await openRoundWithApplications(app);
    // Simulate the race: the status check passed, then close lands before the insert completes.
    const realInsert = repos.applications.insert.bind(repos.applications);
    repos.applications.insert = async (roundId, application) => {
      await request(app).post(`/api/rounds/${roundId}/close`).expect(200);
      return realInsert(roundId, application);
    };
    const late = await request(app)
      .post(`/api/rounds/${id}/applications`)
      .send({ ...submissionOf('a1'), applicantId: 'late', resident: true });
    expect(late.status).toBe(409);
    expect(late.body.error).toBe('round_not_open');
    expect(await repos.applications.has(id, 'late')).toBe(false);

    await request(app).post(`/api/rounds/${id}/reveal`).send({ seed: TEST_SEED }).expect(200);
    await request(app).post(`/api/rounds/${id}/allocate`).expect(200);
    const verify = await request(app).get(`/api/rounds/${id}/verify`).expect(200);
    expect(verify.body.applications).toBe(3);
    expect(verify.body.resultHashMatches).toBe(true);
  });
});

describe('public inputs export', () => {
  it('is withheld until the seed is revealed', async () => {
    const { app } = makeApp();
    const id = await openRoundWithApplications(app);
    const res = await request(app).get(`/api/rounds/${id}/inputs`);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('seed_not_revealed');
  });

  it('exports enough to re-run the allocation and reproduce the published hash', async () => {
    const { app } = makeApp();
    const id = await runToAllocated(app);
    const { body } = await request(app).get(`/api/rounds/${id}/inputs`).expect(200);
    expect(verifyReveal(body.seed, body.commitment)).toBe(true);
    const rerun = allocate({
      sites: body.sites,
      applications: body.applications,
      seed: body.seed,
      proximityKm: body.proximityKm,
    });
    expect(rerun.resultHash).toBe(body.resultHash);
    expect(body.applications).toHaveLength(3);
  });
});

describe('reveal and allocate', () => {
  it('rejects a wrong seed with 422 seed_mismatch and keeps the round closed', async () => {
    const { app } = makeApp();
    const id = await openRoundWithApplications(app);
    await request(app).post(`/api/rounds/${id}/close`).expect(200);
    const res = await request(app).post(`/api/rounds/${id}/reveal`).send({ seed: OTHER_SEED });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('seed_mismatch');
    const after = await request(app).get(`/api/rounds/${id}`);
    expect(after.body).toMatchObject({ status: 'closed', seed: null });
    await request(app).post(`/api/rounds/${id}/reveal`).send({ seed: 'short' }).expect(422);
    await request(app).post(`/api/rounds/${id}/reveal`).send({}).expect(400);
  });

  it('refuses to reveal an open round, and allocation before the reveal with 409 seed_not_revealed', async () => {
    const { app } = makeApp();
    const id = await openRoundWithApplications(app);
    await request(app).post(`/api/rounds/${id}/reveal`).send({ seed: TEST_SEED }).expect(409);
    const early = await request(app).post(`/api/rounds/${id}/allocate`);
    expect(early.status).toBe(409);
    expect(early.body.error).toBe('seed_not_revealed');
    await request(app).post(`/api/rounds/${id}/close`).expect(200);
    const closed = await request(app).post(`/api/rounds/${id}/allocate`);
    expect(closed.body.error).toBe('seed_not_revealed');
  });

  it('refuses to close twice and to allocate twice', async () => {
    const { app } = makeApp();
    const id = await runToAllocated(app);
    await request(app).post(`/api/rounds/${id}/close`).expect(409);
    const again = await request(app).post(`/api/rounds/${id}/allocate`);
    expect(again.status).toBe(409);
    expect(again.body.error).toBe('already_allocated');
  });

  it('guards each move by the current status in the repository', async () => {
    const { app, repos } = makeApp();
    const id = await openRoundWithApplications(app);
    expect(await repos.rounds.transition(id, 'closed', 'revealed')).toBeNull();
    expect((await repos.rounds.get(id))?.status).toBe('open');
  });
});

describe('results, verify and explain', () => {
  it('publishes the allocation, commitment, seed and result hash', async () => {
    const { app } = makeApp();
    const id = await runToAllocated(app);
    const res = await request(app).get(`/api/rounds/${id}/results`).expect(200);
    expect(res.body.seed).toBe(TEST_SEED);
    expect(res.body.resultHash).toMatch(/^[0-9a-f]{64}$/);
    expect(res.body.unmatched).toBe(1);
    expect(res.body.assignments).toEqual([
      { applicantId: 'a1', siteId: 'Y', choice: 2 },
      { applicantId: 'a2', siteId: 'X', choice: 1 },
      { applicantId: 'a3', siteId: null, choice: null },
    ]);
    expect(res.body.sites[0]).toMatchObject({ siteId: 'X', filled: 1, capacity: 1 });
  });

  it('does not serve results, verification or explanations before allocation', async () => {
    const { app } = makeApp();
    const id = await openRoundWithApplications(app);
    for (const path of ['results', 'verify', 'explain/a1']) {
      const res = await request(app).get(`/api/rounds/${id}/${path}`);
      expect(res.status, path).toBe(409);
      expect(res.body.error).toBe('not_allocated');
    }
  });

  it('verify recomputes everything from stored inputs and reproduces the hash', async () => {
    const { app } = makeApp();
    const id = await runToAllocated(app);
    const results = await request(app).get(`/api/rounds/${id}/results`);
    const verify = await request(app).get(`/api/rounds/${id}/verify`).expect(200);
    expect(verify.body).toMatchObject({
      commitmentMatches: true,
      resultHashMatches: true,
      stable: true,
      applications: 3,
      publishedResultHash: results.body.resultHash,
      recomputedResultHash: results.body.resultHash,
    });
  });

  it('verify detects a result that no longer matches the stored inputs', async () => {
    const { app, repos } = makeApp();
    const id = await runToAllocated(app);
    await repos.applications.insert(id, {
      applicantId: 'sneaky',
      x: 0,
      y: 0,
      yearsWaiting: 6,
      ranking: ['X'],
    });
    const verify = await request(app).get(`/api/rounds/${id}/verify`).expect(200);
    expect(verify.body.commitmentMatches).toBe(true);
    expect(verify.body.resultHashMatches).toBe(false);
  });

  it('explains one applicant and 404s on an unknown one', async () => {
    const { app } = makeApp();
    const id = await runToAllocated(app);
    const res = await request(app).get(`/api/rounds/${id}/explain/a1`).expect(200);
    expect(res.body.siteId).toBe('Y');
    expect(res.body.sites[0].outcome).toBe('full_of_higher_priority');
    await request(app).get(`/api/rounds/${id}/explain/ghost`).expect(404);
  });

  it('gives the same result hash for the same inputs in a second round', async () => {
    const { app } = makeApp();
    const first = await runToAllocated(app);
    const second = await runToAllocated(app);
    const hash = async (id: string) =>
      (await request(app).get(`/api/rounds/${id}/results`)).body.resultHash;
    expect(await hash(second)).toBe(await hash(first));
  });
});
