import type { Application, Site } from '../../src/core/types.js';

export const TEST_SEED = 'a3f1c29e7b5d40e88c16f2b9d07e5a4c3b2e1f0d9c8b7a6958473625140f1e2d';
export const TEST_SEED_COMMITMENT =
  '3b9d8d8dea2d404714509de89bb4d1aff5773ea90002eff32cb73834cc22e441';
export const OTHER_SEED = '00'.repeat(31) + '01';

/** Sites X and Y with one plot each, 10 km apart. */
export const SMALL_SITES: Site[] = [
  { id: 'X', name: 'Site X', x: 0, y: 0, capacity: 1 },
  { id: 'Y', name: 'Site Y', x: 10, y: 0, capacity: 1 },
];

/**
 * a2 lives next to X and a1 next to Y; a3 lives far from both. Everyone has 2 years waiting,
 * so the only priority differences are proximity classes.
 */
export const SMALL_APPLICATIONS: Application[] = [
  { applicantId: 'a1', x: 10.2, y: 0, yearsWaiting: 2, ranking: ['X', 'Y'] },
  { applicantId: 'a2', x: 0.2, y: 0, yearsWaiting: 2, ranking: ['X', 'Y'] },
  { applicantId: 'a3', x: 5, y: 5, yearsWaiting: 2, ranking: ['Y'] },
];
