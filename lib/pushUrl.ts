// Expo's push service, used by /api/push/dispatch for the iOS and Android apps. Tests on the private backend point
// this at a local stand-in with EXPO_PUSH_URL; only a plain-http localhost address is accepted, so a stray setting
// can never send member pushes anywhere else.
export const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';

export function expoPushUrl(override: string | undefined = process.env.EXPO_PUSH_URL): string {
  if (!override) return EXPO_PUSH;
  try {
    const u = new URL(override);
    return u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname) ? u.toString() : EXPO_PUSH;
  } catch {
    return EXPO_PUSH;
  }
}

// Where Expo's delivery receipts are read: the same place as the send, ending in getReceipts. Follows the same rule,
// so a test's local stand-in answers both and nothing else is ever asked.
export function expoReceiptsUrl(override: string | undefined = process.env.EXPO_PUSH_URL): string {
  const send = expoPushUrl(override);
  const u = new URL(send);
  u.pathname = u.pathname.replace(/\/send\/?$/, '').replace(/\/$/, '') + '/getReceipts';
  return u.toString();
}
