export type Member = { id: string; first_name: string; age: number; role_title: string | null; tour_name: string | null; company: string | null;
  status: string; verification: string; created_at: string; open_reports: number };
export type Report = { id: string; created_at: string; level: 1 | 2 | 3; due_at: string; first_look_at: string | null; status: string;
  reason: string; details: string | null; admin_note: string | null; reporter_name: string | null; reported_id: string | null;
  reported_name: string | null; reported_status: string | null; reported_on_hold: boolean; reported_removed: boolean;
  other_reports: number; had_match: boolean };
export type Entry = { at: string; actor_name: string; action: string; member_name: string | null; note: string | null };
export type DecisionKind = 'dismiss' | 'actioned' | 'suspend' | 'hold' | 'lift' | 'remove' | 'changes' | 'decline';
export type Decision = { kind: DecisionKind; report?: Report; memberId: string | null; name: string };
/** Ask for a decision: opens the sheet that collects the reason. */
export type Ask = (kind: DecisionKind, memberId: string | null, name: string, report?: Report) => void;

export const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
