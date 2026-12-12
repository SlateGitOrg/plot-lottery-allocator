import type { AddressInfo } from 'node:net';
import type { ResultsPayload, VerifyPayload } from '../src/client/api.js';
import { boston } from '../src/core/boston.js';
import { justifiedEnvy, matchedByRank } from '../src/core/checks.js';
import { commit } from '../src/core/lottery.js';
import { buildMarket } from '../src/core/priority.js';
import { DEMO_SEED, eligibleApplications, springRound } from '../src/core/synthetic.js';
import { createApp } from '../src/server/app.js';
import { memoryRepos } from '../src/server/repo/memory.js';

/** Drive the whole round over HTTP against an in-process server, then compare with Boston. */
async function main(): Promise<void> {
  const round = springRound(17);
  const app = createApp({
    repos: memoryRepos(),
    clock: () => new Date(Date.UTC(2026, 2, 1)),
    newId: () => 'spring-2026',
  });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/rounds`;

  async function send<T = Record<string, string>>(
    path: string,
    method: string,
    body?: unknown,
  ): Promise<{ status: number; body: T }> {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as T };
  }

  try {
    const commitment = commit(DEMO_SEED);
    const created = await send('', 'POST', {
      name: 'Spring 2026 allotments',
      commitment,
      sites: round.sites,
    });
    console.log(
      `Round "${created.body.name}" opened with ${round.sites.length} sites and ${round.sites.reduce((n, s) => n + s.capacity, 0)} plots`,
    );
    console.log(`Commitment published: ${commitment}`);

    let accepted = 0;
    let rejected = 0;
    let unexpected = 0;
    for (const submission of round.submissions) {
      const res = await send('/spring-2026/applications', 'POST', submission);
      if (res.status === 201) accepted++;
      else if (res.status === 422 && res.body.error === 'not_eligible') rejected++;
      else unexpected++;
    }
    if (unexpected > 0) throw new Error(`${unexpected} applications failed unexpectedly`);
    console.log(`Applications: ${accepted} accepted, ${rejected} rejected as not resident`);

    await send('/spring-2026/close', 'POST');
    const wrong = await send('/spring-2026/reveal', 'POST', { seed: '00'.repeat(32) });
    console.log(`Reveal with a wrong seed: ${wrong.status} ${wrong.body.error}`);
    await send('/spring-2026/reveal', 'POST', { seed: DEMO_SEED });
    const allocated = await send<ResultsPayload>('/spring-2026/allocate', 'POST');
    const results = allocated.body;

    console.log('\nSite            Capacity  Filled  Lowest admitted priority');
    for (const s of results.sites) {
      const low = s.lowestAdmitted
        ? `${s.lowestAdmitted.proximityClass === 0 ? 'within 1 km' : 'further away'}, ${s.lowestAdmitted.yearsWaiting} yr`
        : 'none';
      console.log(
        `${s.name.padEnd(15)} ${String(s.capacity).padStart(8)}  ${String(s.filled).padStart(6)}  ${low}`,
      );
    }

    const matched = accepted - results.unmatched;
    console.log(`\nMatched ${matched} of ${accepted} applicants, ${results.unmatched} unmatched`);
    const labels = ['1st', '2nd', '3rd'];
    console.log(
      `Matched by choice: ${results.matchedByRank.map((n: number, i: number) => `${labels[i]} ${n}`).join(', ')}`,
    );

    console.log(`\nCommitment:  ${results.commitment}`);
    console.log(`Seed:        ${results.seed}`);
    console.log(`Result hash: ${results.resultHash}`);
    const verify = (await send<VerifyPayload>('/spring-2026/verify', 'GET')).body;
    const yes = (ok: boolean) => (ok ? 'yes' : 'NO');
    console.log(`Verify: seed matches commitment: ${yes(verify.commitmentMatches)}`);
    console.log(
      `Verify: result hash reproduced from ${verify.applications} stored applications: ${yes(verify.resultHashMatches)}`,
    );
    console.log(`Verify: no blocking pairs: ${yes(verify.stable)}`);

    const market = buildMarket(round.sites, eligibleApplications(round.submissions), DEMO_SEED);
    const old = boston(market.instance);
    const envy = justifiedEnvy(old);
    const unmatchedBoston = Object.values(old.assignment).filter((s) => s === null).length;
    console.log('\nDeferred acceptance versus the immediate-acceptance mechanism used before');
    console.log(
      `Justified envy pairs: deferred acceptance 0, immediate acceptance ${envy.length} (${new Set(envy.map((e) => e.applicantId)).size} applicants)`,
    );
    console.log(
      `Matched by choice, immediate acceptance: ${matchedByRank(old)
        .map((n, i) => `${labels[i]} ${n}`)
        .join(', ')} (${unmatchedBoston} unmatched)`,
    );
  } finally {
    server.close();
  }
}

await main();
