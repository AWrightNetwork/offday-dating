'use client';
import { useEffect, useState } from 'react';
import Sheet from '../Sheet';
import { createClient } from '@/lib/supabase/client';
import type { Decision, DecisionKind } from './types';

export const DECIDE: Record<DecisionKind, { title: string; button: string; danger?: boolean; hint: string }> = {
  dismiss: { title: 'Dismiss this report', button: 'Dismiss report', hint: 'Not credible after review. If this report caused a safety hold, the hold lifts.' },
  actioned: { title: 'Close as actioned', button: 'Close report', hint: 'Use after you have suspended, removed or warned the member.' },
  suspend: { title: 'Suspend temporarily', button: 'Suspend', danger: true, hint: 'They can’t use Discover, Crossroads or chats and are told their account is under review. You can reinstate them.' },
  hold: { title: 'Put on safety hold', button: 'Put on hold', danger: true, hint: 'Hidden from everyone and chats paused, without a suspension.' },
  lift: { title: 'Lift the safety hold', button: 'Lift hold', hint: 'They become visible again and their chats reopen.' },
  changes: { title: 'Ask for changes', button: 'Send back for changes', hint: 'They go back to finishing their profile and can send it again. Your note goes in the log only, so tell them what to fix by email. Nothing is final.' },
  decline: { title: 'Decline this application', button: 'Decline', danger: true, hint: 'They are told we can’t offer membership right now, with no reason given. They can apply again after 90 days.' },
  remove: { title: 'Remove permanently', button: 'Remove permanently', danger: true, hint: 'Final. Their chats end and they are told the decision is final. Their email is only blocked if you tick the box below.' },
};

const BLOCK_REASONS: [string, string][] = [
  ['safety', 'Safety: violence, threats or assault'], ['abuse', 'Abuse or harassment'], ['scam', 'Scam or fraud'],
  ['underage', 'Under 18'], ['ban_evasion', 'Came back after a removal'],
];

const REMOVE_OUTCOME: Record<string, string> = {
  removed_email_blocked: 'Removed and logged. Their email is blocked from rejoining.',
  removed_key_missing: 'Removed and logged. Their email was NOT blocked: the ban key is missing (see Setup).',
  removed_no_email: 'Removed and logged. There was no email on the account to block.',
};

/** Collects the reason for a decision (it goes in the log) and carries it out. */
export default function DecisionSheet({ decision, onClose, onDone }: {
  decision: Decision | null; onClose: () => void; onDone: (message: string) => void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [block, setBlock] = useState(false);
  const [blockWhy, setBlockWhy] = useState('');
  useEffect(() => { setNote(''); setBlock(false); setBlockWhy(''); }, [decision]); // each decision starts empty
  async function decide(e: React.FormEvent) {
    e.preventDefault(); if (!decision) return;
    setBusy(true);
    const sb = createClient(); const why = note.trim(); const d = decision;
    let error: { message: string } | null = null;
    if (d.kind === 'dismiss' || d.kind === 'actioned') ({ error } = await sb.rpc('admin_resolve_report', { report: d.report!.id, new_status: d.kind === 'dismiss' ? 'dismissed' : 'actioned', note: why }));
    if (d.kind === 'suspend') ({ error } = await sb.rpc('admin_set_member', { target: d.memberId, new_status: 'suspended', new_verification: null, note: why }));
    if (d.kind === 'hold' || d.kind === 'lift') ({ error } = await sb.rpc('admin_hold', { target: d.memberId, put_on: d.kind === 'hold', note: why }));
    if (d.kind === 'changes') ({ error } = await sb.rpc('admin_request_changes', { target: d.memberId, note: why }));
    if (d.kind === 'decline') ({ error } = await sb.rpc('admin_reject', { target: d.memberId, note: why }));
    let outcome: unknown = null;
    if (d.kind === 'remove') {
      // Block arguments are sent only when the box is ticked, so a plain removal matches every version of the function.
      const args = block ? { target: d.memberId, note: why, block_email: true, block_reason: blockWhy } : { target: d.memberId, note: why };
      ({ data: outcome, error } = await sb.rpc('admin_remove_member', args));
    }
    setBusy(false);
    if (error) { onDone(error.message === 'add a short reason' ? 'Add a short reason (it goes in the log).' : error.message); return; }
    setNote(''); onDone(REMOVE_OUTCOME[String(outcome)] ?? `${DECIDE[d.kind].button}: done and logged.`); onClose();
  }
  return (
    <Sheet open={!!decision} onClose={onClose} title={decision ? DECIDE[decision.kind].title : ''}>
      {decision && (
        <form onSubmit={decide}>
          <p className="meta" style={{ marginTop: -4 }}><b>{decision.name}.</b> {DECIDE[decision.kind].hint}</p>
          <label className="field" htmlFor="why"><span>Reason (goes in the decision log)</span>
            <textarea id="why" required minLength={5} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)}
              placeholder="One or two sentences: what you saw and why you decided this" /></label>
          {decision.kind === 'remove' && (
            <div className="block-email">
              <label className="toggle" htmlFor="block-email"><div><b>Also block this email from rejoining</b>
                <small>Only for safety or abuse. The email isn&apos;t stored, only a protected fingerprint. You can unblock it later.</small></div>
                <input id="block-email" type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} /></label>
              {block && (
                <label className="field" htmlFor="block-why"><span>Why block the email?</span>
                  <select id="block-why" required value={blockWhy} onChange={(e) => setBlockWhy(e.target.value)}>
                    <option value="">Choose one</option>
                    {BLOCK_REASONS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                  </select></label>
              )}
            </div>
          )}
          <button className={`btn${DECIDE[decision.kind].danger ? ' danger' : ''}`} disabled={busy || note.trim().length < 5 || (block && !blockWhy)}>{DECIDE[decision.kind].button}</button>
        </form>
      )}
    </Sheet>
  );
}
