import type { Collection, Db } from 'mongodb';
import type { RoundStatus } from '../../core/round.js';
import type { Application } from '../../core/types.js';
import type { ApplicationRepo, Repos, RoundDoc, RoundPatch, RoundRepo } from './types.js';

type RoundRow = Omit<RoundDoc, 'id'> & { _id: string };
type ApplicationRow = Application & { roundId: string };

const DUPLICATE_KEY = 11000;

function toDoc({ _id, ...rest }: RoundRow): RoundDoc {
  return { id: _id, ...rest };
}

export class MongoRoundRepo implements RoundRepo {
  constructor(private readonly rounds: Collection<RoundRow>) {}

  async create(round: RoundDoc): Promise<void> {
    const { id, ...rest } = round;
    await this.rounds.insertOne({ _id: id, ...rest });
  }

  async get(id: string): Promise<RoundDoc | null> {
    const row = await this.rounds.findOne({ _id: id });
    return row ? toDoc(row) : null;
  }

  /** The status in the filter makes the move atomic: a concurrent request finds no match. */
  async transition(
    id: string,
    from: RoundStatus,
    to: RoundStatus,
    patch: RoundPatch = {},
  ): Promise<RoundDoc | null> {
    const row = await this.rounds.findOneAndUpdate(
      { _id: id, status: from },
      { $set: { ...patch, status: to } },
      { returnDocument: 'after' },
    );
    return row ? toDoc(row) : null;
  }
}

export class MongoApplicationRepo implements ApplicationRepo {
  constructor(private readonly applications: Collection<ApplicationRow>) {}

  async insert(roundId: string, application: Application): Promise<'created' | 'duplicate'> {
    try {
      await this.applications.insertOne({ ...application, roundId });
      return 'created';
    } catch (err) {
      if ((err as { code?: number }).code === DUPLICATE_KEY) return 'duplicate';
      throw err;
    }
  }

  async remove(roundId: string, applicantId: string): Promise<void> {
    await this.applications.deleteOne({ roundId, applicantId });
  }

  async has(roundId: string, applicantId: string): Promise<boolean> {
    return (await this.applications.countDocuments({ roundId, applicantId }, { limit: 1 })) > 0;
  }

  async list(roundId: string): Promise<Application[]> {
    const rows = await this.applications
      .find({ roundId }, { projection: { _id: 0, roundId: 0 } })
      .sort({ applicantId: 1 })
      .toArray();
    return rows.map((r) => ({
      applicantId: r.applicantId,
      x: r.x,
      y: r.y,
      yearsWaiting: r.yearsWaiting,
      ranking: r.ranking,
    }));
  }
}

/** Create the repositories on `db` and the unique index that enforces one application each. */
export async function mongoRepos(db: Db): Promise<Repos> {
  const applications = db.collection<ApplicationRow>('applications');
  await applications.createIndex({ roundId: 1, applicantId: 1 }, { unique: true });
  return {
    rounds: new MongoRoundRepo(db.collection<RoundRow>('rounds')),
    applications: new MongoApplicationRepo(applications),
  };
}
