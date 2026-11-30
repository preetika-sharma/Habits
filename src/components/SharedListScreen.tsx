import { useEffect, useState } from 'react';
import { addTemplateHabits, db } from '../db';
import { todayISO } from '../lib/dates';
import { describeTemplateHabit, splitByExisting, type TemplateHabit } from '../lib/template';
import { openSharedLink } from '../share';
import { markOnboarded } from '../template';
import { HandBox, Icon, plural } from './ui';

type Loaded = { title: string; fresh: TemplateHabit[]; existing: TemplateHabit[] };

/** Someone opened a shared link: show the list and offer to add it to their journal. */
export function SharedListScreen({ linkId, firstRun, onDone }: {
  linkId: string;
  /** New account that hasn't chosen how to start: adding these counts as that choice. */
  firstRun: boolean;
  /** added: whether habits were added (and, on first run, the account marked as set up). */
  onDone: (added: boolean) => void;
}) {
  const [list, setList] = useState<Loaded | null | undefined>(undefined);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState<number | null>(null);

  const load = () => {
    setLoadError('');
    setList(undefined);
    Promise.all([openSharedLink(linkId), db.habits.toArray()]).then(([shared, mine]) => {
      if (!shared) return setList(null);
      const today = todayISO();
      const names = mine.filter((h) => !h.archivedOn || h.archivedOn > today).map((h) => h.name);
      setList({ title: shared.title, ...splitByExisting(shared.habits, names) });
    }, () => setLoadError("Couldn't open the shared list. Check your connection and try again."));
  };
  useEffect(load, [linkId]);

  const add = async () => {
    if (!list) return;
    setBusy(true);
    setError('');
    try {
      // Record the first-run choice first: if that fails nothing has changed, so trying again can't add twice.
      if (firstRun) await markOnboarded();
      await addTemplateHabits(list.fresh, todayISO());
      setAdded(list.fresh.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    }
    setBusy(false);
  };

  return (
    <div className="login">
      <div className="cover onboarding">
        <div className="cover-label">
          <span className="script">{list?.title || 'shared habits'}</span>
          <span className="typed small">someone shared their list</span>
        </div>

        {added !== null ? (
          <section className="choice" aria-live="polite">
            <h2>Added {plural(added, 'habit')}</h2>
            <p className="typed small muted">They're at the end of your list, ready to tick off today. Change or remove them any time.</p>
            <button type="button" className="btn primary wide" autoFocus onClick={() => onDone(true)}>
              Open my journal<Icon name="arrowRight" size={18} stroke={2.4} />
            </button>
          </section>
        ) : loadError ? (
          <section className="choice">
            <p className="error" role="alert">{loadError}</p>
            <button type="button" className="btn outline" onClick={load}>Try again</button>
            <button type="button" className="btn outline" onClick={() => onDone(false)}>Skip for now</button>
          </section>
        ) : list === undefined ? (
          <p className="typed muted" aria-busy="true">Opening the shared list…</p>
        ) : list === null ? (
          <section className="choice">
            <h2>This link doesn't work any more</h2>
            <p className="typed small muted">The person who shared it turned it off, or the link was copied wrong. Ask them for a new one.</p>
            <button type="button" className="btn primary wide" onClick={() => onDone(false)}>
              {firstRun ? 'Continue' : 'Open my journal'}<Icon name="arrowRight" size={18} stroke={2.4} />
            </button>
          </section>
        ) : (
          <section className="choice" aria-labelledby="shared-head">
            <h2 id="shared-head">
              {list.fresh.length ? `Add ${plural(list.fresh.length, 'habit')} to your journal?` : 'You already have all of these'}
            </h2>
            {list.fresh.length > 0 && (
              <p className="typed small muted">
                You get your own copy. Nothing you tick is shared back, and nothing already in your journal changes.
              </p>
            )}
            <HabitList habits={list.fresh} />
            {list.existing.length > 0 && (
              <>
                <p className="typed small muted">Already in your journal, so they won't be added again:</p>
                <HabitList habits={list.existing} have />
              </>
            )}
            {list.fresh.length > 0 && (
              <button type="button" className="btn primary wide" disabled={busy} onClick={() => void add()}>
                {busy ? 'Adding…' : `Add ${plural(list.fresh.length, 'habit')}`}<Icon name="arrowRight" size={18} stroke={2.4} />
              </button>
            )}
            <button type="button" className="btn outline wide" disabled={busy} onClick={() => onDone(false)}>
              {list.fresh.length ? 'Not now' : firstRun ? 'Continue' : 'Open my journal'}
            </button>
            {error && <p className="error" role="alert">{error}</p>}
          </section>
        )}
      </div>
    </div>
  );
}

function HabitList({ habits, have = false }: { habits: TemplateHabit[]; have?: boolean }) {
  if (!habits.length) return null;
  return (
    <ul className={`choice-list${have ? ' have' : ''}`}>
      {habits.map((h, i) => (
        <li key={i}>
          <HandBox checked={have} small />
          <span className="grow">
            <strong>{h.name}</strong>
            <span className="typed small muted">{describeTemplateHabit(h)}{h.steps.length ? `: ${h.steps.join(', ')}` : ''}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
