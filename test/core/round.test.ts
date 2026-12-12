import { describe, expect, it } from 'vitest';
import {
  allocate,
  canTransition,
  canonicalJson,
  checkSubmission,
  nextStatus,
  type RoundStatus,
} from '../../src/core/round.js';
import type { Submission } from '../../src/core/types.js';
import { OTHER_SEED, SMALL_APPLICATIONS, SMALL_SITES, TEST_SEED } from '../support/fixtures.js';

const inputs = { sites: SMALL_SITES, applications: SMALL_APPLICATIONS, seed: TEST_SEED };
const submission = (over: Partial<Submission> = {}): Submission => ({
  applicantId: 'n1',
  x: 1,
  y: 1,
  yearsWaiting: 1,
  resident: true,
  ranking: ['X', 'Y'],
  ...over,
});
const open = { status: 'open' as RoundStatus, sites: SMALL_SITES };

describe('lifecycle', () => {
  it('moves draft -> open -> closed -> revealed -> allocated and no other way', () => {
    const path: RoundStatus[] = ['draft', 'open', 'closed', 'revealed', 'allocated'];
    path.slice(0, -1).forEach((s, i) => expect(nextStatus(s)).toBe(path[i + 1]));
    expect(nextStatus('allocated')).toBeNull();
    expect(canTransition('open', 'revealed')).toBe(false);
    expect(canTransition('closed', 'open')).toBe(false);
    expect(canTransition('closed', 'revealed')).toBe(true);
  });
});

describe('application validation', () => {
  it('accepts a valid application and strips the eligibility flag', () => {
    const out = checkSubmission(open, submission(), false);
    expect(out).toEqual({
      ok: true,
      application: { applicantId: 'n1', x: 1, y: 1, yearsWaiting: 1, ranking: ['X', 'Y'] },
    });
  });

  it.each([
    ['a fourth ranked site', { ranking: ['a', 'b', 'c', 'd'] }, 'too_many_sites'],
    ['a repeated site', { ranking: ['X', 'X'] }, 'duplicate_site'],
    ['an unknown site', { ranking: ['Q'] }, 'unknown_site'],
    ['an empty ranking', { ranking: [] }, 'no_sites'],
    ['a non-resident', { resident: false }, 'not_eligible'],
  ])('rejects %s', (_label, over, code) => {
    const out = checkSubmission(open, submission(over), false);
    expect(out).toMatchObject({ ok: false, code });
  });

  it('rejects a second application and applications to a round that is not open', () => {
    expect(checkSubmission(open, submission(), true)).toMatchObject({
      code: 'duplicate_application',
    });
    expect(checkSubmission({ ...open, status: 'closed' }, submission(), false)).toMatchObject({
      code: 'round_not_open',
    });
  });
});

describe('canonical JSON and the result hash', () => {
  it('sorts keys and drops whitespace', () => {
    expect(canonicalJson({ b: [1, { z: null, a: 'x' }], a: 2 })).toBe(
      '{"a":2,"b":[1,{"a":"x","z":null}]}',
    );
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
  });

  it('is identical across two runs and independent of input order', () => {
    const one = allocate(inputs);
    const two = allocate(inputs);
    const shuffled = allocate({
      ...inputs,
      sites: [...SMALL_SITES].reverse(),
      applications: [...SMALL_APPLICATIONS].reverse(),
    });
    expect(two.assignment).toEqual(one.assignment);
    expect(two.resultHash).toBe(one.resultHash);
    expect(shuffled.resultHash).toBe(one.resultHash);
    expect(one.resultHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('changes when one applicant changes their list, the seed, or a capacity', () => {
    const base = allocate(inputs).resultHash;
    const edited = SMALL_APPLICATIONS.map((a) =>
      a.applicantId === 'a3' ? { ...a, ranking: ['X', 'Y'] } : a,
    );
    expect(allocate({ ...inputs, applications: edited }).resultHash).not.toBe(base);
    expect(allocate({ ...inputs, seed: OTHER_SEED }).resultHash).not.toBe(base);
    const bigger = SMALL_SITES.map((s) => ({ ...s, capacity: 2 }));
    expect(allocate({ ...inputs, sites: bigger }).resultHash).not.toBe(base);
  });

  it('summarises fill, the lowest admitted priority and unmatched applicants', () => {
    const out = allocate(inputs);
    expect(out.unmatched).toBe(1);
    expect(out.matchedByRank).toEqual([1, 1]);
    expect(out.blockingPairs).toBe(0);
    expect(out.sites).toEqual([
      {
        siteId: 'X',
        name: 'Site X',
        capacity: 1,
        filled: 1,
        lowestAdmitted: { proximityClass: 0, yearsWaiting: 2 },
      },
      {
        siteId: 'Y',
        name: 'Site Y',
        capacity: 1,
        filled: 1,
        lowestAdmitted: { proximityClass: 0, yearsWaiting: 2 },
      },
    ]);
  });
});
