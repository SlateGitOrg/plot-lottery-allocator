import { useState, type FormEvent } from 'react';
import type { ApplicationPayload } from './api.js';

export interface SiteOption {
  id: string;
  name: string;
}

interface Props {
  sites: SiteOption[];
  onSubmit: (payload: ApplicationPayload) => Promise<void> | void;
  maxSites?: number;
}

/** Rank up to three sites with explicit buttons, so the form works without dragging. */
export function ApplicationForm({ sites, onSubmit, maxSites = 3 }: Props) {
  const [applicantId, setApplicantId] = useState('');
  const [resident, setResident] = useState(true);
  const [x, setX] = useState('');
  const [y, setY] = useState('');
  const [years, setYears] = useState('0');
  const [ranking, setRanking] = useState<string[]>([]);
  const [message, setMessage] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const nameOf = (id: string) => sites.find((s) => s.id === id)?.name ?? id;
  const unranked = sites.filter((s) => !ranking.includes(s.id));

  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= ranking.length) return;
    const next = [...ranking];
    [next[index], next[target]] = [next[target] as string, next[index] as string];
    setRanking(next);
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const payload: ApplicationPayload = {
      applicantId: applicantId.trim(),
      resident,
      x: Number(x),
      y: Number(y),
      yearsWaiting: Number(years),
      ranking,
    };
    if (!payload.applicantId)
      return setMessage({ kind: 'error', text: 'Enter your applicant ID.' });
    if (
      x.trim() === '' ||
      y.trim() === '' ||
      !Number.isFinite(payload.x) ||
      !Number.isFinite(payload.y)
    ) {
      return setMessage({ kind: 'error', text: 'Enter your home location as two numbers.' });
    }
    if (!Number.isInteger(payload.yearsWaiting) || payload.yearsWaiting < 0) {
      return setMessage({ kind: 'error', text: 'Years waiting must be a whole number.' });
    }
    if (ranking.length === 0) return setMessage({ kind: 'error', text: 'Rank at least one site.' });
    setBusy(true);
    setMessage(null);
    try {
      await onSubmit(payload);
      setMessage({ kind: 'ok', text: 'Application received.' });
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Submission failed.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Plot application" className="card">
      <h2>Apply for a plot</h2>
      <label>
        Applicant ID
        <input value={applicantId} onChange={(e) => setApplicantId(e.target.value)} />
      </label>
      <label className="inline">
        <input type="checkbox" checked={resident} onChange={(e) => setResident(e.target.checked)} />
        I live in the council area
      </label>
      <div className="row">
        <label>
          Home east (km)
          <input inputMode="decimal" value={x} onChange={(e) => setX(e.target.value)} />
        </label>
        <label>
          Home north (km)
          <input inputMode="decimal" value={y} onChange={(e) => setY(e.target.value)} />
        </label>
        <label>
          Years on the waiting list
          <input inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value)} />
        </label>
      </div>

      <h3>Your ranking (best first, up to {maxSites})</h3>
      {ranking.length === 0 ? <p className="muted">No sites chosen yet.</p> : null}
      <ol className="ranking">
        {ranking.map((id, i) => (
          <li key={id}>
            <span>
              {i + 1}. {nameOf(id)}
            </span>
            <button
              type="button"
              aria-label={`Move up ${nameOf(id)}`}
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              Move up
            </button>
            <button
              type="button"
              aria-label={`Move down ${nameOf(id)}`}
              disabled={i === ranking.length - 1}
              onClick={() => move(i, 1)}
            >
              Move down
            </button>
            <button
              type="button"
              aria-label={`Remove ${nameOf(id)}`}
              onClick={() => setRanking(ranking.filter((r) => r !== id))}
            >
              Remove
            </button>
          </li>
        ))}
      </ol>

      <h3>Sites</h3>
      <ul className="sites">
        {unranked.map((s) => (
          <li key={s.id}>
            <span>{s.name}</span>
            <button
              type="button"
              aria-label={`Add ${s.name}`}
              disabled={ranking.length >= maxSites}
              onClick={() => setRanking([...ranking, s.id])}
            >
              Add
            </button>
          </li>
        ))}
      </ul>

      {message ? (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind}>
          {message.text}
        </p>
      ) : null}
      <button type="submit" disabled={busy}>
        Submit application
      </button>
    </form>
  );
}
