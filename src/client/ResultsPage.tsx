import { useEffect, useState } from 'react';
import type { Api, ResultsPayload, VerifyPayload } from './api.js';

interface Props {
  roundId: string;
  api: Api;
}

function Check({ ok, pass, fail }: { ok: boolean; pass: string; fail: string }) {
  return (
    <li className={ok ? 'pass' : 'fail'}>
      <span aria-hidden="true">{ok ? '✓' : '✗'}</span> {ok ? pass : fail}
    </li>
  );
}

/** Public page: the commitment, the revealed seed, the result hash and a Verify button. */
export function ResultsPage({ roundId, api }: Props) {
  const [results, setResults] = useState<ResultsPayload | null>(null);
  const [verification, setVerification] = useState<VerifyPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    let live = true;
    api
      .getResults(roundId)
      .then((r) => live && setResults(r))
      .catch(
        (e: unknown) =>
          live && setError(e instanceof Error ? e.message : 'Could not load results.'),
      );
    return () => {
      live = false;
    };
  }, [api, roundId]);

  async function verify() {
    setVerifying(true);
    setError(null);
    try {
      setVerification(await api.verify(roundId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  }

  if (error && !results) return <p role="alert">{error}</p>;
  if (!results) return <p>Loading results...</p>;

  return (
    <section className="card">
      <h2>{results.name}: results</h2>
      <dl>
        <dt>Commitment (SHA-256 of the seed, published before applications closed)</dt>
        <dd>
          <code>{results.commitment}</code>
        </dd>
        <dt>Revealed seed</dt>
        <dd>
          <code>{results.seed}</code>
        </dd>
        <dt>Result hash</dt>
        <dd>
          <code>{results.resultHash}</code>
        </dd>
      </dl>
      <button type="button" onClick={verify} disabled={verifying}>
        Verify
      </button>
      {error ? <p role="alert">{error}</p> : null}
      {verification ? (
        <ul aria-label="Verification checks" className="checks">
          <Check
            ok={verification.commitmentMatches}
            pass="Commitment matches"
            fail="Commitment does not match"
          />
          <Check
            ok={verification.resultHashMatches}
            pass="Result hash reproduced"
            fail="Result hash differs"
          />
          <Check
            ok={verification.stable}
            pass="Allocation is stable"
            fail="Allocation has blocking pairs"
          />
        </ul>
      ) : null}
      <p>
        {results.assignments.length - results.unmatched} of {results.assignments.length} applicants
        were given a plot.
      </p>
    </section>
  );
}
