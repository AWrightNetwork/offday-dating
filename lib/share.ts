// Send text to a friend from the member's own phone: the share sheet, then (optionally) the clipboard, then a text message.
// Nothing goes through Off Day. One place for the Share My Date behavior.
export type ShareResult = 'shared' | 'cancelled' | 'copied' | 'sms';

export async function sendToFriend(text: string, opts: { copyFirst?: boolean } = {}): Promise<ShareResult> {
  try {
    if (navigator.share) { await navigator.share({ text }); return 'shared'; }
  } catch { return 'cancelled'; /* they closed the share sheet */ }
  if (opts.copyFirst) {
    try { await navigator.clipboard.writeText(text); return 'copied'; } catch { /* fall through to a text message */ }
  }
  window.location.href = `sms:?&body=${encodeURIComponent(text)}`;
  return 'sms';
}
