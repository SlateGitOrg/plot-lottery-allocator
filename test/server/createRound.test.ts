import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/server/app.js';
import { memoryRepos } from '../../src/server/repo/memory.js';
import { SMALL_SITES, TEST_SEED_COMMITMENT } from '../support/fixtures.js';

describe('POST /api/rounds', () => {
  it('stores the round as open with its commitment in a single write', async () => {
    const repos = memoryRepos();
    const app = createApp({
      repos,
      clock: () => new Date(Date.UTC(2026, 2, 1)),
      newId: () => 'r1',
    });
    const res = await request(app)
      .post('/api/rounds')
      .send({ name: 'Round', commitment: TEST_SEED_COMMITMENT, sites: SMALL_SITES });
    expect(res.status).toBe(201);
    const stored = await repos.rounds.get('r1');
    expect(stored?.status).toBe('open');
    expect(stored?.commitment).toBe(TEST_SEED_COMMITMENT);
    expect(stored?.openedAt).toBe('2026-03-01T00:00:00.000Z');
  });
});
