import { MongoClient } from 'mongodb';
import { afterAll } from 'vitest';
import { mongoRepos } from '../../src/server/repo/mongo.js';
import { repositoryContract } from './contract.js';

// Opt in with MONGO_URL=mongodb://localhost:27017 npm test
const url = process.env.MONGO_URL;
let client: MongoClient | null = null;

repositoryContract(
  'mongo',
  async () => {
    client ??= await new MongoClient(url as string).connect();
    const db = client.db(`plot_lottery_test_${process.pid}`);
    await db.dropDatabase();
    return mongoRepos(db);
  },
  !url,
);

afterAll(async () => {
  await client?.db(`plot_lottery_test_${process.pid}`).dropDatabase();
  await client?.close();
});
