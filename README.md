# plot-lottery-allocator

[![CI](https://github.com/SlateGitOrg/plot-lottery-allocator/actions/workflows/ci.yml/badge.svg)](https://github.com/SlateGitOrg/plot-lottery-allocator/actions/workflows/ci.yml)

![plot-lottery-allocator](assets/hero.png)

A MERN-style web app (MongoDB, Express 5, React 19, Node.js, all TypeScript) that allocates a city's allotment plots by applicant-proposing deferred acceptance, with site priorities built from a commit-reveal lottery. The council publishes a hash of its seed before applications close and reveals the seed afterwards, so anyone can check that the draw was not re-rolled and, from the published inputs, re-run the allocation themselves. The matching core is checked for stability on 500 generated rounds and, by brute force on small instances, for applicant-optimality and strategy-proofness. All data in this repository is synthetic.

## The problem

A city council lets about 90 allotment plots across five sites each spring to a waiting list of 600 residents. Each resident ranks up to three sites, and residents living within 1 km of a site get priority there. Officers allocate in a spreadsheet with a lottery nobody can check, so residents suspect re-rolls. The rule they use, first choice first, also punishes residents who rank a popular site honestly: a resident who ranks the riverside site first and loses it finds the other sites already filled with other residents' first choices, while someone with high priority who ranked it second never gets to use that priority there.

This project replaces both parts. Deferred acceptance makes an honest ranking the best strategy and leaves no resident with a plot they could have had by priority going to someone with less. The commit-reveal draw makes the lottery numbers reproducible by anyone.

## How it works

```mermaid
flowchart TD
    A["Council publishes<br/>commitment = SHA-256(seed)<br/>and opens the round"] --> B["Residents apply<br/>(up to 3 ranked sites,<br/>one application each)"]
    B --> C["Round closes"]
    C --> D["Council reveals the seed"]
    D --> E{"SHA-256(seed)<br/>equals commitment?"}
    E -- "no: 422 seed_mismatch,<br/>round stays closed" --> D
    E -- yes --> F["Lottery number =<br/>HMAC-SHA256(seed, applicantId)"]
    F --> G["Each site's priority order:<br/>within 1 km, years waiting,<br/>lottery number"]
    G --> H["Deferred acceptance<br/>produces the matching"]
    H --> I["Result hash = SHA-256 of<br/>inputs, seed and matching"]
    I --> J["GET /inputs publishes seed and applications;<br/>GET /verify recomputes on the server"]
```

Layout of the logic, all in `src/core` and free of web, database and UI imports (an ESLint rule enforces it):

- `lottery.ts` commits to a 32-byte seed and derives each applicant's lottery number with `node:crypto`.
- `priority.ts` builds each site's total order: proximity class (0 within 1 km of that site, else 1), then years on the waiting list descending, then lottery number, then applicant id as a last tie-break.
- `da.ts` is applicant-proposing deferred acceptance with capacities; `boston.ts` is the immediate-acceptance mechanism used before, kept for comparison.
- `checks.ts` finds blocking pairs and justified envy.
- `round.ts` holds the lifecycle `draft -> open -> closed -> revealed -> allocated`, application validation and the result hash. `explain.ts` tells one applicant why each site did or did not admit them.

The server (`src/server`) stores rounds and applications behind two repository interfaces with memory and MongoDB implementations. Every status change is a conditional update on the current status, so two concurrent requests cannot both move a round. The React client (`src/client`) has the application form, the public results page and the officer dashboard.

## Quick start

Needs Node 20.19 or newer.

```bash
npm install
npm run demo        # full round over HTTP against an in-process server
npm test            # unit, property, brute-force, API and component tests
npm run build       # vite build, then tsc for the server
npm start           # serves the API and the built client on http://localhost:3000
```

The officer endpoints (create, close, reveal, allocate) have no authentication, so do not expose this server to the internet as it is: run it on a trusted network or behind a reverse proxy that requires a login.

Without `MONGO_URL` the server keeps rounds in memory. To use MongoDB:

```bash
MONGO_URL=mongodb://localhost:27017 npm start
MONGO_URL=mongodb://localhost:27017 npm test   # also runs the repository contract on Mongo
```

For development run `npm run dev` (API on port 3000, Vite on 5173 with an `/api` proxy). Rounds are created with `POST /api/rounds`; the pages are `#/rounds/<id>/apply`, `#/rounds/<id>/results` and `#/rounds/<id>/officer`.

| Endpoint                                   | Purpose                                                                                                  |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `POST /api/rounds`                         | Create and open a round with its sites and the seed commitment                                           |
| `POST /api/rounds/:id/applications`        | Submit one application (409 `round_not_open`, 400 for more than 3 or repeated sites, 422 `not_eligible`) |
| `POST /api/rounds/:id/close`               | Stop accepting applications                                                                              |
| `POST /api/rounds/:id/reveal`              | Reveal `{seed}`; 422 `seed_mismatch` if it does not hash to the commitment                               |
| `POST /api/rounds/:id/allocate`            | Run the allocation (409 `seed_not_revealed` before the reveal)                                           |
| `GET /api/rounds/:id/results`              | Assignments, per-site fill, commitment, seed, result hash                                                |
| `GET /api/rounds/:id/inputs`               | Seed, sites and every stored application, once the seed is revealed (409 `seed_not_revealed` before)     |
| `GET /api/rounds/:id/verify`               | The server recomputes from its stored inputs and compares commitment and result hash                     |
| `GET /api/rounds/:id/explain/:applicantId` | Why each of an applicant's sites did or did not admit them                                               |

## Example output

Output of `npm run demo`: a seeded spring round (seed 17) with 600 applicants and five sites, driven through the real HTTP API.

```text
Round "Spring 2026 allotments" opened with 5 sites and 90 plots
Commitment published: 3b9d8d8dea2d404714509de89bb4d1aff5773ea90002eff32cb73834cc22e441
Applications: 587 accepted, 13 rejected as not resident
Reveal with a wrong seed: 422 seed_mismatch

Site            Capacity  Filled  Lowest admitted priority
Canal Yard            20      20  within 1 km, 1 yr
Hillcrest             25      25  further away, 6 yr
Millbrook             15      15  further away, 6 yr
Orchard Lane          18      18  further away, 6 yr
Riverside             12      12  within 1 km, 4 yr

Matched 90 of 587 applicants, 497 unmatched
Matched by choice: 1st 36, 2nd 35, 3rd 19

Commitment:  3b9d8d8dea2d404714509de89bb4d1aff5773ea90002eff32cb73834cc22e441
Seed:        a3f1c29e7b5d40e88c16f2b9d07e5a4c3b2e1f0d9c8b7a6958473625140f1e2d
Result hash: 1b83afd2852b70710ab7e356e7e60a16ee66898ee4259badf75943c355b8471e
Verify: seed matches commitment: yes
Verify: result hash reproduced from 587 stored applications: yes
Verify: no blocking pairs: yes

Deferred acceptance versus the immediate-acceptance mechanism used before
Justified envy pairs: deferred acceptance 0, immediate acceptance 1216 (99 applicants)
Matched by choice, immediate acceptance: 1st 90, 2nd 0, 3rd 0 (497 unmatched)
```

Under deferred acceptance 36 of the 90 winners get their first choice, 35 their second and 19 their third, because the plots go to the applicants with the highest priority at each site. Under the old rule all 90 plots go to first choices (the five sites are over-subscribed in the first round, which `test/core/springRound.test.ts` asserts), and 1216 (applicant, site, lower-priority holder) triples show justified envy involving 99 applicants. The envy count is the number of such triples, so one resident who envies several holders at one site counts several times.

## Design decisions

- **Deferred acceptance instead of the first-choice-first rule.** Deferred acceptance is stable and strategy-proof for applicants, so residents need no advice on how to game their list. The cost is that fewer winners get a first choice: when a high-priority resident ranks a site second, they can still take it ahead of someone who ranked it first. The tests make both claims concrete with a three-person fixture and brute force over every alternative list.
- **Commit-reveal with HMAC lottery numbers.** The council commits to `SHA-256(seed)` before applications close and each lottery number is `HMAC-SHA256(seed, applicantId)`. Nobody can re-roll without breaking the commitment, and applicants cannot compute their number early. The trade-off is that the council could still refuse to reveal; the round then stays `closed` and the failure is visible. The commitment is hashed over the 32 raw seed bytes, not the hex text.
- **The result hash covers inputs, seed and matching.** `GET /verify` is the operator's server checking itself: it re-runs the allocation from what it stores, so it catches a result that no longer matches the stored applications but cannot catch an operator who edited the applications before allocating (the hash would then be self-consistent). What anyone can check independently is the commitment (hash the revealed seed) and, through `GET /inputs`, the allocation: download the seed, sites and applications, recompute the lottery numbers and the matching, and compare the result hash. Residents should also compare their own entry in the export with what they submitted, because nothing proves the stored applications are the ones residents sent.
- **Late applications are backed out.** An application whose insert completes after the round has closed is removed again and answered with 409 `round_not_open`, so it never enters the allocation. The repository interface has no cross-collection transaction (MongoDB would need a replica set), so the app re-reads the round status after the insert instead.
- **Pure core behind repository interfaces.** The algorithms never touch Express or MongoDB, which is why they can be tested exhaustively and why the in-memory repositories are enough for the whole API test suite. The Mongo adapter shares one contract suite with the memory one and runs only when `MONGO_URL` is set.
- **Total orders everywhere.** A priority order with ties would make the matching depend on input order. Ties are broken by lottery number, then applicant id, and every collection that feeds the result hash is sorted by id.
- **Out of scope.** There is no officer authentication, address geocoding or registry lookup: home coordinates and years waiting are taken as submitted, and a real deployment would check them against council records and put the officer endpoints behind a login.

## Testing

```bash
npm test
```

83 tests pass and 7 are skipped (the MongoDB contract runs only with `MONGO_URL`). They cover:

- the SHA-256 commitment of the fixed seed, wrong-seed rejection and HMAC lottery numbers;
- the three-applicant fixture under both mechanisms, including the misreport that pays under the old rule and not under deferred acceptance;
- 0 blocking pairs on 500 seeded rounds of 20 to 60 applicants;
- brute force on 300 small instances: DA is one of all stable matchings, every applicant weakly prefers it to each of them, and none of the 16 alternative lists per applicant improves the outcome (the same search finds profitable misreports under the old rule);
- result-hash determinism, sensitivity to a single changed list, `verify` detecting a tampered input set, the inputs export reproducing the published hash, and an application in flight when the round closes being backed out;
- the whole API lifecycle with supertest, the repository contract and the React components in jsdom.

## Project layout

```text
src/core/        lottery, priority, deferred acceptance, Boston, checks, round, explain, synthetic data
src/server/      Express 5 app, zod schemas, repository interfaces, memory and MongoDB repositories
src/client/      ApplicationForm, ResultsPage, OfficerDashboard, hash router
scripts/demo.ts  seeded spring round driven over HTTP
test/            core, server, client tests; support/bruteforce.ts and fixtures
```

## License

MIT, see [LICENSE](LICENSE).
