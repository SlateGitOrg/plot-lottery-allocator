import { useEffect, useState } from 'react';
import type { Api, ResultsPayload } from './api.js';

interface Props {
  roundId: string;
  api: Api;
}

const ORDINAL = ['1st', '2nd', '3rd'];

export function OfficerDashboard({ roundId, api }: Props) {
  const [results, setResults] = useState<ResultsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  if (error) return <p role="alert">{error}</p>;
  if (!results) return <p>Loading dashboard...</p>;

  return (
    <section className="card">
      <h2>{results.name}: officer dashboard</h2>
      <p>
        Unmatched applicants: <strong data-testid="unmatched">{results.unmatched}</strong>
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Site</th>
            <th scope="col">Filled</th>
            <th scope="col">Lowest admitted priority</th>
          </tr>
        </thead>
        <tbody>
          {results.sites.map((s) => (
            <tr key={s.siteId}>
              <th scope="row">{s.name}</th>
              <td>
                {s.filled} / {s.capacity}
              </td>
              <td>
                {s.lowestAdmitted
                  ? `${s.lowestAdmitted.proximityClass === 0 ? 'Within 1 km' : 'Further away'}, ${s.lowestAdmitted.yearsWaiting} years`
                  : 'No one admitted'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Matched by choice:{' '}
        {results.matchedByRank.map((n, i) => `${ORDINAL[i] ?? `${i + 1}th`} ${n}`).join(', ')}
      </p>
    </section>
  );
}
