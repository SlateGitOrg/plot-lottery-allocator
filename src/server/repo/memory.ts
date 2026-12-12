import type { Application } from '../../core/types.js';
import type { RoundDoc, RoundPatch, RoundRepo, ApplicationRepo, Repos } from './types.js';
import type { RoundStatus } from '../../core/round.js';

const clone = <T>(value: T): T => structuredClone(value);

export class MemoryRoundRepo implements RoundRepo {
  private readonly rounds = new Map<string, RoundDoc>();

  async create(round: RoundDoc): Promise<void> {
    if (this.rounds.has(round.id)) throw new Error(`round ${round.id} already exists`);
    this.rounds.set(round.id, clone(round));
  }

  async get(id: string): Promise<RoundDoc | null> {
    const found = this.rounds.get(id);
    return found ? clone(found) : null;
  }

  async transition(
    id: string,
    from: RoundStatus,
    to: RoundStatus,
    patch: RoundPatch = {},
  ): Promise<RoundDoc | null> {
    const found = this.rounds.get(id);
    if (!found || found.status !== from) return null;
    const updated: RoundDoc = { ...found, ...clone(patch), status: to };
    this.rounds.set(id, updated);
    return clone(updated);
  }
}

export class MemoryApplicationRepo implements ApplicationRepo {
  private readonly byRound = new Map<string, Map<string, Application>>();

  async insert(roundId: string, application: Application): Promise<'created' | 'duplicate'> {
    let apps = this.byRound.get(roundId);
    if (!apps) this.byRound.set(roundId, (apps = new Map()));
    if (apps.has(application.applicantId)) return 'duplicate';
    apps.set(application.applicantId, clone(application));
    return 'created';
  }

  async remove(roundId: string, applicantId: string): Promise<void> {
    this.byRound.get(roundId)?.delete(applicantId);
  }

  async has(roundId: string, applicantId: string): Promise<boolean> {
    return this.byRound.get(roundId)?.has(applicantId) ?? false;
  }

  async list(roundId: string): Promise<Application[]> {
    const apps = [...(this.byRound.get(roundId)?.values() ?? [])];
    return apps
      .sort((a, b) => (a.applicantId < b.applicantId ? -1 : a.applicantId > b.applicantId ? 1 : 0))
      .map(clone);
  }
}

export function memoryRepos(): Repos {
  return { rounds: new MemoryRoundRepo(), applications: new MemoryApplicationRepo() };
}
