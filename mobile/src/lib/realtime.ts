// Live-update channels. Supabase keeps one channel per name, and adding listeners to a channel that is already
// subscribed throws, which crashed the app when one screen replaced another (two tab bars alive for a moment).
import { supabase } from './supabase';

/** A channel only this screen uses (database changes): a unique name, so two screens never share one. */
export function ownChannel(topic: string) {
  return supabase.channel(`${topic}:${Math.random().toString(36).slice(2, 10)}`);
}

/** A channel both phones must join by the same name (typing signals): replaces any copy an older screen left. */
export function sharedChannel(topic: string) {
  for (const c of supabase.getChannels()) if (c.topic === `realtime:${topic}`) supabase.removeChannel(c);
  return supabase.channel(topic);
}
