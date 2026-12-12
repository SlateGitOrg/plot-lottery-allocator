import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { MongoClient } from 'mongodb';
import { createApp } from './app.js';
import { mongoRepos } from './repo/mongo.js';
import { memoryRepos } from './repo/memory.js';

const mongoUrl = process.env.MONGO_URL;
const port = Number(process.env.PORT ?? 3000);

const client = mongoUrl ? await new MongoClient(mongoUrl).connect() : null;
const repos = client
  ? await mongoRepos(client.db(process.env.MONGO_DB ?? 'plot_lottery'))
  : memoryRepos();
if (!client) console.warn('MONGO_URL is not set: rounds are kept in memory and lost on restart.');

const api = createApp({ repos, clock: () => new Date() });
const here = dirname(fileURLToPath(import.meta.url));
const clientDir = join(here, '..', '..', 'client');
const server = express();
server.use(api);
if (existsSync(clientDir)) {
  server.use(express.static(clientDir));
  server.use((_req, res) => res.sendFile(join(clientDir, 'index.html')));
}
const listening = server.listen(port, () =>
  console.log(`plot-lottery-allocator listening on http://localhost:${port}`),
);

// A container stop sends SIGTERM: finish open requests, then close the Mongo client.
let stopping = false;
function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} received, shutting down`);
  listening.close(() => {
    void (client?.close() ?? Promise.resolve()).finally(() => process.exit(0));
  });
  listening.closeIdleConnections();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
