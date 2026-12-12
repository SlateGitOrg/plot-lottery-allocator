import { useEffect, useState } from 'react';
import { ApplicationForm } from './ApplicationForm.js';
import { httpApi, type Api, type RoundInfo } from './api.js';
import { OfficerDashboard } from './OfficerDashboard.js';
import { ResultsPage } from './ResultsPage.js';

type Route = { view: 'apply' | 'results' | 'officer'; roundId: string } | null;

export function parseRoute(hash: string): Route {
  const m = /^#\/rounds\/([A-Za-z0-9_-]{1,64})\/(apply|results|officer)$/.exec(hash);
  return m ? { roundId: m[1] as string, view: m[2] as 'apply' | 'results' | 'officer' } : null;
}

function Apply({ roundId, api }: { roundId: string; api: Api }) {
  const [round, setRound] = useState<RoundInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api
      .getRound(roundId)
      .then((r) => live && setRound(r))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : 'Round not found.'));
    return () => {
      live = false;
    };
  }, [api, roundId]);
  if (error) return <p role="alert">{error}</p>;
  if (!round) return <p>Loading...</p>;
  return (
    <>
      <p>
        Commitment published for this draw: <code>{round.commitment}</code>
      </p>
      <ApplicationForm sites={round.sites} onSubmit={(p) => api.submitApplication(roundId, p)} />
    </>
  );
}

export function App({ api = httpApi }: { api?: Api }) {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const route = parseRoute(hash);
  return (
    <main>
      <h1>Allotment plot allocation</h1>
      {!route ? (
        <p>
          Open <code>#/rounds/&lt;round id&gt;/apply</code>, <code>/results</code> or{' '}
          <code>/officer</code>.
        </p>
      ) : route.view === 'apply' ? (
        <Apply roundId={route.roundId} api={api} />
      ) : route.view === 'results' ? (
        <ResultsPage roundId={route.roundId} api={api} />
      ) : (
        <OfficerDashboard roundId={route.roundId} api={api} />
      )}
    </main>
  );
}
