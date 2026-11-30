import { normalizeTemplate, type TemplateHabit } from './lib/template';
import { supabase } from './supabase';

export interface SharedLink {
  id: string;
  title: string;
  habits: TemplateHabit[];
  createdAt: string;
}

/** The address people open. Query strings survive GitHub Pages and the sign-in redirect. */
export const shareUrl = (id: string) => `${new URL(import.meta.env.BASE_URL, window.location.origin)}?share=${id}`;

/** Saves a frozen copy of these habits and returns the new link. */
export async function createSharedLink(title: string, habits: TemplateHabit[]): Promise<SharedLink> {
  const { data, error } = await supabase!.from('shared_lists')
    .insert({ title: title.trim().slice(0, 80), habits: normalizeTemplate(habits) })
    .select('id, title, habits, created_at')
    .single();
  if (error) throw new Error(error.message);
  return toLink(data);
}

/** Links this account has made, newest first. */
export async function fetchMyLinks(): Promise<SharedLink[]> {
  const { data, error } = await supabase!.from('shared_lists')
    .select('id, title, habits, created_at').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data.map(toLink);
}

/** Turns a link off for good: anyone opening it afterwards is told it's gone. */
export async function turnOffLink(id: string): Promise<void> {
  const { error } = await supabase!.from('shared_lists').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/** Someone else's list, by link id. Null when the link was turned off or never existed. */
export async function openSharedLink(id: string): Promise<{ title: string; habits: TemplateHabit[] } | null> {
  const { data, error } = await supabase!.rpc('get_shared_list', { link_id: id });
  if (error) throw new Error(error.message);
  const row = (data as { title: string; habits: unknown }[] | null)?.[0];
  return row ? { title: row.title, habits: normalizeTemplate(row.habits) } : null;
}

function toLink(r: { id: string; title: string; habits: unknown; created_at: string }): SharedLink {
  return { id: r.id, title: r.title, habits: normalizeTemplate(r.habits), createdAt: r.created_at };
}

// A link opened before signing in is remembered here until the person is in the app.
const PENDING = 'pendingShare';

/** Reads ?share=… from the address, remembers it, and tidies the address bar. */
export function capturePendingShare(): void {
  const url = new URL(window.location.href);
  const id = url.searchParams.get('share');
  if (!id) return;
  if (/^[0-9a-f]{32}$/.test(id)) try { localStorage.setItem(PENDING, id); } catch { /* storage unavailable */ }
  url.searchParams.delete('share');
  history.replaceState(history.state, '', url);
}

export function pendingShare(): string | null {
  try { return localStorage.getItem(PENDING); } catch { return null; }
}

export function clearPendingShare(): void {
  try { localStorage.removeItem(PENDING); } catch { /* storage unavailable */ }
}
