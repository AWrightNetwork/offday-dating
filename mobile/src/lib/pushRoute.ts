// Where tapping a push opens. The server sends website paths (the same push goes to browsers and phones); this maps
// them to the app's screens. Anything unknown (or admin-only) just opens the app where it is.
export function routeForPush(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const chat = /^\/matches\/([0-9a-f-]{1,64})$/i.exec(url);
  if (chat) return `/chat/${chat[1]}`;
  if (url === '/crossroads') return '/';
  if (url === '/me') return '/settings';
  return null;
}
