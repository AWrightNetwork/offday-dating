// Rows for the admin pilot dashboard: label, definition and the two counts (genuine pilot vs test).
// No runtime imports, so the unit test can load it directly.

export type Split = { pilot: number; test: number };
export type Dashboard = {
  since: string; no_profile: number;
  registrations: Split; approved: Split; pending: Split; discoverable_overlaps: Split; completed_profiles: Split; with_upcoming_routes: Split; route_overlaps: Split;
  likes: Split; matches: Split; conversations: Split; plans_proposed: Split; plans_accepted: Split;
  meetings_confirmed: Split; meetings_one_yes: Split; reports: Split; blocks: Split;
};
export type Row = { key: keyof Dashboard; label: string; help: string; group: 'Members' | 'Activity' | 'Meetings' | 'Safety' };

export const ROWS: Row[] = [
  { key: 'registrations', label: 'Registrations', help: 'Signed up since the pilot started', group: 'Members' },
  { key: 'approved', label: 'Approved members', help: 'Approved now', group: 'Members' },
  { key: 'pending', label: 'Waiting for approval', help: 'Sent for review, not yet decided', group: 'Members' },
  { key: 'completed_profiles', label: 'Completed profiles', help: 'A photo, a department and a home base', group: 'Members' },
  { key: 'with_upcoming_routes', label: 'With upcoming routes', help: 'At least one date from today on', group: 'Members' },
  { key: 'route_overlaps', label: 'Route overlaps', help: 'Pairs of members in the same city on the same date in the next 60 days', group: 'Activity' },
  { key: 'discoverable_overlaps', label: 'Discoverable overlaps', help: 'Of those, pairs who can actually see each other now', group: 'Activity' },
  { key: 'likes', label: 'Likes', help: 'Sent since the pilot started', group: 'Activity' },
  { key: 'matches', label: 'Matches', help: 'Both liked each other', group: 'Activity' },
  { key: 'conversations', label: 'Conversations', help: 'Matches where both people have written', group: 'Activity' },
  { key: 'plans_proposed', label: 'Plans proposed', help: 'Off-day plans suggested', group: 'Meetings' },
  { key: 'plans_accepted', label: 'Plans accepted', help: 'Of those, accepted', group: 'Meetings' },
  { key: 'meetings_confirmed', label: 'Confirmed meetings', help: 'Both said "Yes, we met"', group: 'Meetings' },
  { key: 'meetings_one_yes', label: 'One-sided yes', help: 'One said yes, the other has not answered', group: 'Meetings' },
  { key: 'reports', label: 'Reports', help: 'Made since the pilot started', group: 'Safety' },
  { key: 'blocks', label: 'Blocks', help: 'Made since the pilot started', group: 'Safety' },
];

export function counts(d: Dashboard, key: keyof Dashboard): Split {
  const v = d[key];
  return v && typeof v === 'object' ? v : { pilot: 0, test: 0 };
}

/** "3 of 10" style share for the pilot column, or null when there is nothing to divide by. */
export function share(part: number, whole: number): string | null {
  if (!whole) return null;
  return `${Math.round((part / whole) * 100)}%`;
}
