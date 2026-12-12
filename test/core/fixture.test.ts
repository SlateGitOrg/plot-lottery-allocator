import { describe, expect, it } from 'vitest';
import { boston } from '../../src/core/boston.js';
import { blockingPairs, justifiedEnvy } from '../../src/core/checks.js';
import { deferredAcceptance } from '../../src/core/da.js';
import { buildMarket } from '../../src/core/priority.js';
import type { Application } from '../../src/core/types.js';
import { SMALL_APPLICATIONS, SMALL_SITES, TEST_SEED } from '../support/fixtures.js';

const market = (apps: Application[] = SMALL_APPLICATIONS) =>
  buildMarket(SMALL_SITES, apps, TEST_SEED).instance;

describe('small fixture, truthful lists', () => {
  it('has the proximity classes the fixture describes', () => {
    const { keys } = buildMarket(SMALL_SITES, SMALL_APPLICATIONS, TEST_SEED);
    const classOf = (site: string, id: string) => keys[site]?.[id]?.proximityClass;
    expect([classOf('X', 'a2'), classOf('Y', 'a1')]).toEqual([0, 0]);
    expect([
      classOf('X', 'a1'),
      classOf('X', 'a3'),
      classOf('Y', 'a2'),
      classOf('Y', 'a3'),
    ]).toEqual([1, 1, 1, 1]);
  });

  it('deferred acceptance gives a1 Y, a2 X and leaves a3 out, with no blocking pair', () => {
    const m = deferredAcceptance(market());
    expect(m.assignment).toEqual({ a1: 'Y', a2: 'X', a3: null });
    expect(blockingPairs(m)).toEqual([]);
  });

  it('Boston gives a2 X, a3 Y and leaves a1 out, with one justified-envy pair', () => {
    const m = boston(market());
    expect(m.assignment).toEqual({ a1: null, a2: 'X', a3: 'Y' });
    expect(justifiedEnvy(m)).toEqual([{ applicantId: 'a1', siteId: 'Y', over: 'a3' }]);
    expect(blockingPairs(m)).toHaveLength(1);
  });
});

describe('small fixture, a1 reports [Y, X]', () => {
  const misreport = SMALL_APPLICATIONS.map((a) =>
    a.applicantId === 'a1' ? { ...a, ranking: ['Y', 'X'] } : a,
  );

  it('pays under Boston', () => {
    expect(boston(market()).assignment.a1).toBeNull();
    expect(boston(market(misreport)).assignment.a1).toBe('Y');
  });

  it('does not pay under deferred acceptance', () => {
    expect(deferredAcceptance(market(misreport)).assignment.a1).toBe('Y');
    expect(deferredAcceptance(market(misreport)).assignment).toEqual(
      deferredAcceptance(market()).assignment,
    );
  });
});

describe('checks on hand-built matchings', () => {
  it('flags an unfilled seat that an applicant would rather have', () => {
    const instance = market();
    const wasteful = { instance, assignment: { a1: null, a2: 'X', a3: null } };
    expect(blockingPairs(wasteful)).toEqual([
      { kind: 'unfilled_seat', applicantId: 'a1', siteId: 'Y' },
      { kind: 'unfilled_seat', applicantId: 'a3', siteId: 'Y' },
    ]);
  });
});
