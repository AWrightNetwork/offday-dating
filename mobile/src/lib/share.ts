// Native twin of lib/share.ts: Share My Date goes out through the phone's own share sheet (Messages, WhatsApp…).
// Nothing goes through Off Day.
import { Share } from 'react-native';
export type ShareResult = 'shared' | 'cancelled';
export async function sendToFriend(text: string): Promise<ShareResult> {
  try { const r = await Share.share({ message: text }); return r.action === Share.dismissedAction ? 'cancelled' : 'shared'; }
  catch { return 'cancelled'; }
}
