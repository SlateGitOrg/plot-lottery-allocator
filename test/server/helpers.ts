import request from 'supertest';
import { createApp } from '../../src/server/app.js';
import { memoryRepos } from '../../src/server/repo/memory.js';
import type { Repos } from '../../src/server/repo/types.js';
import {
  SMALL_APPLICATIONS,
  SMALL_SITES,
  TEST_SEED,
  TEST_SEED_COMMITMENT,
} from '../support/fixtures.js';

export function makeApp(repos: Repos = memoryRepos()) {
  let n = 0;
  const clock = () => new Date(Date.UTC(2026, 2, 1, 9, 0, n++));
  return { app: createApp({ repos, clock, newId: () => `round-${++n}` }), repos };
}

export const roundBody = {
  name: 'Spring 2026',
  commitment: TEST_SEED_COMMITMENT,
  sites: SMALL_SITES,
};

export const submissionOf = (id: string) => {
  const a = SMALL_APPLICATIONS.find((x) => x.applicantId === id)!;
  return { ...a, resident: true };
};

/** Create a round, apply with a1-a3 and return its id. */
export async function openRoundWithApplications(app: ReturnType<typeof makeApp>['app']) {
  const created = await request(app).post('/api/rounds').send(roundBody);
  const id = created.body.id as string;
  for (const a of SMALL_APPLICATIONS) {
    await request(app)
      .post(`/api/rounds/${id}/applications`)
      .send({ ...a, resident: true })
      .expect(201);
  }
  return id;
}

export async function runToAllocated(app: ReturnType<typeof makeApp>['app']) {
  const id = await openRoundWithApplications(app);
  await request(app).post(`/api/rounds/${id}/close`).expect(200);
  await request(app).post(`/api/rounds/${id}/reveal`).send({ seed: TEST_SEED }).expect(200);
  await request(app).post(`/api/rounds/${id}/allocate`).expect(200);
  return id;
}
