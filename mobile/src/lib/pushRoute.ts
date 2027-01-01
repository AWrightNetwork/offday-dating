// Where tapping a push opens. The server sends website paths (the same push goes to browsers and phones); this maps
// them to the app's screens. Anything unknown (or admin-only) just opens the app where it is.
export function routeForPush(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const chat = /^\/matches\/([0-9a-f-]{1,64})$/i.exec(url);
  if (chat) return `/chat/${chat[1]}`;
  if (url === '/crossroads') return '/';
  if (url === '/me') return '/settings';
  // A note (like with a note, prototype): notes are shown first in Discover.
  if (url === '/discover') return '/discover';
  return null;
}

type Tap = { notification: { request: { identifier: string; content: { data?: Record<string, unknown> | null } } } } | null | undefined;

// One push tap opens its screen once. When a tap starts the app, the "last tap" read at launch and the tap listener
// can both report it, which stacked the same chat twice; and the last tap is kept until cleared, so it could open
// again later. Each tap is handled at most once, by its notification's id.
export function pushTapHandler(open: (route: string) => void): (tap: Tap) => void {
  const seen = new Set<string>();
  return (tap) => {
    const id = tap?.notification.request.identifier;
    if (!tap || !id || seen.has(id)) return;
    seen.add(id);
    const to = routeForPush(tap.notification.request.content.data?.url);
    if (to) open(to);
  };
}
