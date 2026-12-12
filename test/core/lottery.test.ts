import { describe, expect, it } from 'vitest';
import {
  commit,
  generateSeed,
  isSeed,
  lotteryNumber,
  verifyReveal,
} from '../../src/core/lottery.js';
import { OTHER_SEED, TEST_SEED, TEST_SEED_COMMITMENT } from '../support/fixtures.js';

describe('commit-reveal lottery', () => {
  it('commits to the 32 raw seed bytes with SHA-256', () => {
    expect(commit(TEST_SEED)).toBe(TEST_SEED_COMMITMENT);
  });

  it('accepts the real seed and rejects any other', () => {
    expect(verifyReveal(TEST_SEED, TEST_SEED_COMMITMENT)).toBe(true);
    expect(verifyReveal(OTHER_SEED, TEST_SEED_COMMITMENT)).toBe(false);
  });

  it('rejects malformed seeds and commitments instead of throwing', () => {
    expect(verifyReveal('abc', TEST_SEED_COMMITMENT)).toBe(false);
    expect(verifyReveal(TEST_SEED.toUpperCase(), TEST_SEED_COMMITMENT)).toBe(false);
    expect(verifyReveal(TEST_SEED, 'zz')).toBe(false);
    expect(() => commit('abc')).toThrow(/32 bytes/);
  });

  it('derives a stable, per-applicant HMAC lottery number', () => {
    const a = lotteryNumber(TEST_SEED, 'a1');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(lotteryNumber(TEST_SEED, 'a1')).toBe(a);
    expect(lotteryNumber(TEST_SEED, 'a2')).not.toBe(a);
    expect(lotteryNumber(OTHER_SEED, 'a1')).not.toBe(a);
  });

  it('generates valid, distinct seeds', () => {
    const one = generateSeed();
    expect(isSeed(one)).toBe(true);
    expect(generateSeed()).not.toBe(one);
  });
});
