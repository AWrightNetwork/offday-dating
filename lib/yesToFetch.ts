// Say yes to (development): shared picks for a set of people, from yes_to_for (the one visibility rule). Works with the
// web and app Supabase clients. Returns {} if the function isn't there or anything fails, so screens simply show nothing.
import { sharedYes } from './yesTo';
type Rpc = { auth: { getUser: () => Promise<{ data: { user: { id: string } | null } }> }; rpc: (fn: string, args: object) => PromiseLike<{ data: unknown; error: unknown }> };
export async function sharedPicks(sb: Rpc, ids: string[]): Promise<Record<string, string[]>> {
  try {
    const { data: { user } } = await sb.auth.getUser();
    if (!user || !ids.length) return {};
    const { data, error } = await sb.rpc('yes_to_for', { targets: [user.id, ...ids.slice(0, 99)] });
    if (error || !Array.isArray(data)) return {};
    const by = new Map((data as { user_id: string; yes_to: string[] }[]).map((r) => [r.user_id, r.yes_to ?? []]));
    const mine = by.get(user.id) ?? [];
    return Object.fromEntries(ids.map((id) => [id, sharedYes(by.get(id), mine)]).filter(([, v]) => (v as string[]).length));
  } catch { return {}; }
}
