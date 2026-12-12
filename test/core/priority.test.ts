import { describe, expect, it } from 'vitest';
import { lotteryNumber } from '../../src/core/lottery.js';
import { buildMarket, comparePriority, proximityClass } from '../../src/core/priority.js';
import type { PriorityKey } from '../../src/core/types.js';
import { SMALL_APPLICATIONS, SMALL_SITES, TEST_SEED } from '../support/fixtures.js';

const key = (over: Partial<PriorityKey>): PriorityKey => ({
  applicantId: 'z',
  proximityClass: 1,
  yearsWaiting: 0,
  lottery: 'ff',
  ...over,
});

describe('priority order', () => {
  it('puts residents within 1 km first, including exactly 1 km', () => {
    const site = { x: 0, y: 0 };
    expect(proximityClass({ x: 0.6, y: 0.8 }, site)).toBe(0);
    expect(proximityClass({ x: 0.61, y: 0.8 }, site)).toBe(1);
  });

  it('orders by proximity class, then years descending, then lottery, then id', () => {
    const near = key({ applicantId: 'near', proximityClass: 0, yearsWaiting: 0, lottery: 'ff' });
    const longWait = key({ applicantId: 'long', yearsWaiting: 6, lottery: 'ff' });
    const lucky = key({ applicantId: 'lucky', yearsWaiting: 2, lottery: '01' });
    const unlucky = key({ applicantId: 'unlucky', yearsWaiting: 2, lottery: '02' });
    const tieA = key({ applicantId: 'a', yearsWaiting: 2, lottery: '02' });
    const sorted = [unlucky, tieA, lucky, longWait, near].sort(comparePriority);
    expect(sorted.map((k) => k.applicantId)).toEqual(['near', 'long', 'lucky', 'a', 'unlucky']);
  });

  it('builds one total order per site from the lottery numbers', () => {
    const { instance, lottery } = buildMarket(SMALL_SITES, SMALL_APPLICATIONS, TEST_SEED);
    expect(instance.order.X?.slice(0, 1)).toEqual(['a2']);
    expect(instance.order.Y?.slice(0, 1)).toEqual(['a1']);
    expect(lottery.a3).toBe(lotteryNumber(TEST_SEED, 'a3'));
    for (const list of Object.values(instance.order))
      expect([...list].sort()).toEqual(['a1', 'a2', 'a3']);
    const rest = (instance.order.X as string[]).slice(1);
    expect(rest).toEqual(
      [...rest].sort((p, q) => ((lottery[p] as string) < (lottery[q] as string) ? -1 : 1)),
    );
  });
});
