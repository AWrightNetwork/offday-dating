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
