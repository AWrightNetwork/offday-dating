import type { Entry } from './types';
import { when } from './types';

const ACTION: Record<string, string> = {
  safety_hold: 'Safety hold on', lift_hold: 'Safety hold lifted', no_auto_hold: 'Alert only (no match)', suspend: 'Suspended',
  reinstate: 'Reinstated', approve: 'Approved', remove: 'Removed permanently', report_reviewing: 'Review started',
  report_actioned: 'Report actioned', report_dismissed: 'Report dismissed', report_open: 'Report reopened', create_invite: 'Invite created',
  verification_verified: 'Marked verified', verification_unverified: 'Verification removed',
  email_blocked: 'Email blocked from rejoining', email_not_blocked: 'No email to block', email_unblocked: 'Email unblocked',
  revoke_invite: 'Invite revoked', invites_paused: 'Invitations paused', invites_resumed: 'Invitations resumed',
  invite_allowance: 'Invite allowance changed', mark_test: 'Marked as test account', unmark_test: 'No longer a test account',
};

/** The append-only record of every admin and automatic decision. */
export default function DecisionLog({ log }: { log: Entry[] }) {
  return (
    <>
      <h2>Decision log</h2>
      <p className="meta" style={{ marginTop: -6 }}>Every action is recorded here with who did it and why. Entries can&apos;t be edited or deleted.</p>
      {log.length === 0 ? <p className="meta">No entries yet.</p> : (
        <ul className="audit">
          {log.map((e, i) => (
            <li key={i}><small>{when(e.at)} · {e.actor_name}</small>
              <div><b>{ACTION[e.action] ?? e.action}</b>{e.member_name && <> · {e.member_name}</>}</div>
              {e.note && <small className="meta">{e.note}</small>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
