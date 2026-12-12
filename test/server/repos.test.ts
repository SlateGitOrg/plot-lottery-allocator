import { memoryRepos } from '../../src/server/repo/memory.js';
import { repositoryContract } from './contract.js';

repositoryContract('memory', async () => memoryRepos());
