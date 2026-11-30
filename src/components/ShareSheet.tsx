import { useEffect, useState } from 'react';
import { describeTemplateHabit, toTemplateHabit } from '../lib/template';
import type { ISODate } from '../lib/types';
import type { Scorer } from '../lib/scoring';
import { createSharedLink, fetchMyLinks, shareUrl, turnOffLink, type SharedLink } from '../share';
import { HandBox, Sheet, plural } from './ui';

/** Make a link to a copy of some of your habits, and manage links you've made. */
export function ShareSheet({ scorer, today, onClose }: { scorer: Scorer; today: ISODate; onClose: () => void }) {
  const habits = [...scorer.habitsOn(today, 'daily'), ...scorer.habitsOn(today, 'weekly')];
  const [picked, setPicked] = useState<Set<string>>(() => new Set(habits.map((h) => h.id)));
  const [title, setTitle] = useState('');
  const [making, setMaking] = useState(false);
  const [made, setMade] = useState<SharedLink | null>(null);
  const [error, setError] = useState('');
  const [links, setLinks] = useState<SharedLink[] | null>(null);
  const [linksError, setLinksError] = useState('');

  const loadLinks = () => {
    setLinksError('');
    fetchMyLinks().then(setLinks, (e) => setLinksError(`Couldn't load your links: ${e.message}`));
  };
  useEffect(loadLinks, []);

  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id); else next.add(id);
    setPicked(next);
  };

  const make = async () => {
    setMaking(true);
    setError('');
    try {
      const list = habits.filter((h) => picked.has(h.id)).map((h) => toTemplateHabit(scorer, h, today));
      const link = await createSharedLink(title, list);
      setMade(link);
      setLinks((l) => [link, ...(l ?? [])]);
    } catch (e) {
      setError(`Couldn't make the link: ${e instanceof Error ? e.message : 'unknown error'}. Check your connection and try again.`);
    }
    setMaking(false);
  };

  const turnOff = async (link: SharedLink) => {
    if (!confirm(`Turn off the link to “${link.title || 'Untitled list'}”? Anyone who opens it after this is told it's no longer available. Habits people already added stay in their journals. You can't turn it back on, but you can make a new link.`)) return;
    try {
      await turnOffLink(link.id);
      setLinks((l) => l?.filter((x) => x.id !== link.id) ?? null);
      if (made?.id === link.id) setMade(null);
    } catch (e) {
      setLinksError(`Couldn't turn the link off: ${e instanceof Error ? e.message : 'unknown error'}.`);
    }
  };

  return (
    <Sheet title="Share habits" onClose={onClose} actions={<button type="button" className="link-btn strong" onClick={onClose}>Done</button>}>
      <div className="form">
        {made ? (
          <div className="field">
            <span className="label-text">Your link is ready</span>
            <p className="hint tight">
              Send it to anyone. After they sign in, they can add {plural(made.habits.length, 'habit')} to their own journal.
            </p>
            <CopyLink link={made} autoFocus />
            <button type="button" className="btn outline" onClick={() => { setMade(null); setTitle(''); }}>Make another link</button>
          </div>
        ) : (
          <>
            <p className="hint tight">
              People with the link get a copy of the habits you tick below: names, weekly targets and steps.
              Never your ticks, scores or streaks. If you change your habits later, the link doesn't change; make a new one.
            </p>

            <div className="field">
              <label htmlFor="share-title" className="label-text">Name this list (optional)</label>
              <input id="share-title" type="text" maxLength={80} value={title} placeholder="e.g. My morning routine"
                onChange={(e) => setTitle(e.target.value)} />
            </div>

            <fieldset className="field">
              <legend className="label-text">Habits to share · {picked.size} of {habits.length}</legend>
              {habits.length === 0 && <p className="hint tight">You don't have any habits yet. Add some first with the + button.</p>}
              <ul className="choice-list">
                {habits.map((h) => (
                  <li key={h.id}>
                    <label className="pick">
                      <input type="checkbox" className="visually-hidden" checked={picked.has(h.id)} onChange={() => toggle(h.id)} />
                      <HandBox checked={picked.has(h.id)} small />
                      <span className="grow">
                        <strong>{h.name}</strong>
                        <span className="typed small muted">{describeTemplateHabit(toTemplateHabit(scorer, h, today))}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>

            <button type="button" className="btn primary wide" disabled={making || picked.size === 0} onClick={() => void make()}>
              {making ? 'Making link…' : `Make link for ${plural(picked.size, 'habit')}`}
            </button>
            {error && <p className="error" role="alert">{error}</p>}
          </>
        )}

        <div className="field">
          <span className="label-text">Links you've made</span>
          {linksError && <p className="error" role="alert">{linksError} <button type="button" className="link-btn" onClick={loadLinks}>Try again</button></p>}
          {!links && !linksError && <p className="hint tight" aria-busy="true">Loading…</p>}
          {links?.length === 0 && <p className="hint tight">None yet.</p>}
          {links?.map((link) => (
            <div key={link.id} className="card soft share-link">
              <div className="grow">
                <strong className="ellipsis">{link.title || 'Untitled list'}</strong>
                <span className="hint tight">
                  {plural(link.habits.length, 'habit')} · made {new Date(link.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </span>
              </div>
              <CopyButton text={shareUrl(link.id)} />
              <button type="button" className="btn outline small" onClick={() => void turnOff(link)}>Turn off</button>
            </div>
          ))}
        </div>
      </div>
    </Sheet>
  );
}

function CopyLink({ link, autoFocus }: { link: SharedLink; autoFocus?: boolean }) {
  const url = shareUrl(link.id);
  const canShare = typeof navigator.share === 'function';
  return (
    <div className="row">
      <input type="text" className="grow" readOnly value={url} aria-label="Link" data-autofocus={autoFocus || undefined}
        onFocus={(e) => e.target.select()} />
      <CopyButton text={url} primary />
      {canShare && (
        <button type="button" className="btn outline small"
          onClick={() => void navigator.share({ title: link.title || 'My habits', url }).catch(() => {})}>
          Share…
        </button>
      )}
    </div>
  );
}

function CopyButton({ text, primary }: { text: string; primary?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      prompt('Copy this link:', text);
    }
  };
  return (
    <button type="button" className={`btn ${primary ? 'primary' : 'outline'} small`} onClick={() => void copy()} aria-live="polite">
      {copied ? 'Copied' : 'Copy link'}
    </button>
  );
}
