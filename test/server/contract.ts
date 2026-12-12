import { beforeEach, describe, expect, it } from 'vitest';
import type { Repos, RoundDoc } from '../../src/server/repo/types.js';

const round = (id: string): RoundDoc => ({
  id,
  name: 'Spring',
  status: 'draft',
  commitment: 'c'.repeat(64),
  sites: [{ id: 'X', name: 'Site X', x: 0, y: 0, capacity: 2 }],
  proximityKm: 1,
  createdAt: '2026-03-01T09:00:00.000Z',
});

/** Behaviour every repository implementation must share. */
export function repositoryContract(name: string, make: () => Promise<Repos>, skip = false) {
  describe.skipIf(skip)(`repository contract: ${name}`, () => {
    let repos: Repos;
    let id: string;
    let n = 0;
    beforeEach(async () => {
      repos = await make();
      id = `contract-${Date.now()}-${n++}`;
    });

    it('stores and returns a round, and returns null for a missing one', async () => {
      await repos.rounds.create(round(id));
      expect(await repos.rounds.get(id)).toEqual(round(id));
      expect(await repos.rounds.get('missing')).toBeNull();
    });

    it('rejects a second round with the same id', async () => {
      await repos.rounds.create(round(id));
      await expect(repos.rounds.create(round(id))).rejects.toThrow();
    });

    it('moves a round only from the expected status and applies the patch', async () => {
      await repos.rounds.create(round(id));
      const open = await repos.rounds.transition(id, 'draft', 'open', {
        openedAt: '2026-03-01T10:00:00.000Z',
      });
      expect(open).toMatchObject({
        status: 'open',
        openedAt: '2026-03-01T10:00:00.000Z',
        name: 'Spring',
      });
      expect(await repos.rounds.transition(id, 'draft', 'open')).toBeNull();
      expect(await repos.rounds.transition(id, 'closed', 'revealed')).toBeNull();
      expect((await repos.rounds.get(id))?.status).toBe('open');
      expect(await repos.rounds.transition('missing', 'draft', 'open')).toBeNull();
    });

    it('lets only one of two concurrent transitions win', async () => {
      await repos.rounds.create(round(id));
      const results = await Promise.all([
        repos.rounds.transition(id, 'draft', 'open'),
        repos.rounds.transition(id, 'draft', 'open'),
      ]);
      expect(results.filter((r) => r !== null)).toHaveLength(1);
    });

    it('keeps one application per applicant and round', async () => {
      const app = { applicantId: 'a1', x: 1, y: 2, yearsWaiting: 3, ranking: ['X'] };
      expect(await repos.applications.insert(id, app)).toBe('created');
      expect(await repos.applications.insert(id, { ...app, ranking: ['Y'] })).toBe('duplicate');
      expect(await repos.applications.insert(`${id}-other`, app)).toBe('created');
      expect(await repos.applications.has(id, 'a1')).toBe(true);
      expect(await repos.applications.has(id, 'a2')).toBe(false);
    });

    it('removes one application and leaves the others', async () => {
      const base = { x: 1, y: 2, yearsWaiting: 0, ranking: ['X'] };
      await repos.applications.insert(id, { applicantId: 'a', ...base });
      await repos.applications.insert(id, { applicantId: 'b', ...base });
      await repos.applications.remove(id, 'a');
      await repos.applications.remove(id, 'missing');
      expect((await repos.applications.list(id)).map((a) => a.applicantId)).toEqual(['b']);
    });

    it("lists a round's applications sorted by applicant id, unchanged", async () => {
      const base = { x: 1, y: 2, yearsWaiting: 0, ranking: ['X'] };
      for (const applicantId of ['b', 'c', 'a'])
        await repos.applications.insert(id, { applicantId, ...base });
      await repos.applications.insert(`${id}-other`, { applicantId: 'z', ...base });
      const list = await repos.applications.list(id);
      expect(list.map((a) => a.applicantId)).toEqual(['a', 'b', 'c']);
      expect(list[0]).toEqual({ applicantId: 'a', ...base });
    });
  });
}
