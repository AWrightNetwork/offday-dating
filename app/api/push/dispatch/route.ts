import { NextResponse, after } from 'next/server';
import webpush from 'web-push';
import { createAdminClient } from '@/lib/supabase/admin';
import { fmtDate } from '@/lib/format';
import { expoPushUrl, expoReceiptsUrl } from '@/lib/pushUrl';
import { RECEIPT_DELAY_MS, gonePhones, ticketPhones, type ExpoReceipt, type ExpoTicket } from '@/lib/pushReceipts';
import { unreadChats, type UnreadRow } from '@/lib/unread';
import { pushHeldByPause, readPauseState } from '@/lib/pause';

// Called by the database when a notification is created. Carries only an id; everything is re-checked here:
// the notification must exist, be unread, be recent and not already pushed. Each one is pushed at most once.
export async function POST(req: Request) {
  const { id } = await req.json().catch(() => ({ id: null }));
  if (!Number.isInteger(id)) return NextResponse.json({ ok: false }, { status: 400 });
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return NextResponse.json({ ok: false, error: 'push not configured' }, { status: 503 });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:hello@offdaydating.com', pub, priv);

  const db = createAdminClient();
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  // Claim it: only one request can flip pushed_at from null.
  const { data: n } = await db.from('notifications').update({ pushed_at: new Date().toISOString() })
    .eq('id', id).is('pushed_at', null).is('read_at', null).gte('created_at', since)
    .select('id, user_id, kind, match_id, about_date, about_city, alert').maybeSingle();
  if (!n) return NextResponse.json({ ok: true, skipped: true });
  // Emergency pause: nothing about a frozen app buzzes a member's phone, and the claim above means it is never pushed
  // later either (no backlog after the pause). Admin alerts and urgent reports still go out.
  const { data: pauseRow, error: pauseErr } = await db.rpc('app_pause_state');
  if (pushHeldByPause(n.kind, readPauseState(pauseRow, pauseErr))) return NextResponse.json({ ok: true, skipped: true, paused: true });

  let name = 'Someone';
  if (n.match_id) {
    const { data: m } = await db.from('matches').select('user_a, user_b').eq('id', n.match_id).maybeSingle();
    const other = m ? (m.user_a === n.user_id ? m.user_b : m.user_a) : null;
    if (other) { const { data: p } = await db.from('profiles').select('first_name').eq('id', other).maybeSingle(); if (p) name = p.first_name; }
  }
  let title = 'Off Day', body = 'You have something new.', url = '/crossroads';
  if (n.kind === 'match') { title = 'It’s a match'; body = `You and ${name} liked each other. Plan the off day.`; url = `/matches/${n.match_id}`; }
  if (n.kind === 'message') { title = name; body = 'Sent you a message'; url = `/matches/${n.match_id}`; }
  if (n.kind === 'plan') {
    const { data: recent } = await db.from('plans').select('status, created_at, responded_at, replaces').eq('match_id', n.match_id!)
      .order('created_at', { ascending: false }).limit(10);
    const pl = (recent ?? []).sort((a, b) => (b.responded_at ?? b.created_at).localeCompare(a.responded_at ?? a.created_at))[0];
    title = 'Off-day plan';
    body = !pl ? `${name} sent an off-day plan`
      : pl.status === 'accepted' ? `${name} accepted your plan`
      : pl.status === 'declined' ? `${name} can’t make it`
      : pl.status === 'cancelled' ? `${name} cancelled a plan`
      : pl.status === 'countered' || pl.replaces ? `${name} suggested another time`
      : `${name} suggested an off-day plan`;
    url = `/matches/${n.match_id}`;
  }
  if (n.kind === 'crossroad') {
    // No names on the lock screen: only your own city and date.
    const [{ data: c }, { data: st }] = await Promise.all([
      db.from('cities').select('name').eq('id', n.about_city ?? -1).maybeSingle(),
      db.from('stops').select('day_type').eq('user_id', n.user_id).eq('stop_date', n.about_date ?? '').maybeSingle(),
    ]);
    const when = n.about_date ? fmtDate(n.about_date) : 'an upcoming date';
    title = 'New crossroads';
    body = c ? `Someone new will be in ${c.name} on ${when}${st?.day_type === 'off' ? ', your off day' : ''}.`
      : 'Someone new is crossing your route.';
    url = '/crossroads';
  }
  if (n.kind === 'admin_alert') {
    // Admins only. Never an email, name or reason on the lock screen: details are in the admin screen.
    const ALERTS: Record<string, string> = {
      new_account: 'A new account was created by someone on the access list.',
      new_account_unlisted: 'A new account was created by someone NOT on the access list. Check now.',
      access_change: 'App access was granted or revoked.',
      member_removed: 'A member was removed.',
      signin_failures: 'Unusual number of failed sign-ins in the last 15 minutes.',
      app_paused: 'Off Day was paused for every member.',
      app_resumed: 'Off Day is running again for every member.',
      app_still_paused: 'Off Day is still paused for every member.',
    };
    title = 'Off Day security'; body = ALERTS[n.alert ?? ''] ?? 'A security event needs a look.'; url = '/admin';
  }
  if (n.kind === 'urgent_report') {
    // Admins only. No names or details on the lock screen.
    title = 'Urgent safety report'; body = 'A serious report needs a first look within 12 hours.'; url = '/admin';
  }
  if (n.kind === 'checkin') {
    // No names on the lock screen.
    title = 'How was your off day?'; body = 'Did your plan happen? One tap to let us know.'; url = `/matches/${n.match_id}`;
  }
  if (n.kind === 'approved') { title = 'You’re in'; body = 'Welcome to Off Day. Add your schedule to see who’s in your next city.'; url = '/me'; }
  if (n.kind === 'verified') { title = 'Work check complete'; body = 'Your profile now shows that the Off Day team checked your work.'; url = '/me'; }

  // The badge counts what Messages shows as unread (notifications about a match); approval and work-check notices are
  // never marked read, so counting them left a number on the app icon for good.
  const { data: unreadRows } = await db.from('notifications').select('match_id, kind').eq('user_id', n.user_id).is('read_at', null).not('match_id', 'is', null);
  const count = unreadChats(unreadRows as UnreadRow[] | null).size;   // unread conversations, as Messages shows (check-ins aren't)
  // Check-ins get their own tag so one plan's question doesn't replace another's (or a message) on the lock screen.
  const tag = n.kind === 'checkin' ? `checkin-${n.match_id}-${n.about_date}` : (n.match_id ?? n.kind);
  const payload = JSON.stringify({ title, body, url, tag, badge: count ?? 0 });
  const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', n.user_id);
  let sent = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, urgency: 'high' });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('id', s.id); // device unsubscribed
    }
  }));
  sent += await sendToPhones(db, n.user_id, { title, body, url, tag, badge: count ?? 0 });
  return NextResponse.json({ ok: true, sent });
}

type Admin = ReturnType<typeof createAdminClient>;

type PushMessage = { title: string; body: string; url: string; tag: string; badge: number };

// iOS and Android apps: Expo push tokens (Apple APNs / Google FCM underneath). Same words as web push, same
// lock-screen privacy. If the device_push_tokens table doesn't exist yet (database not updated), nothing is sent
// and web push is unaffected.
async function sendToPhones(db: Admin, userId: string, m: PushMessage): Promise<number> {
  const { data: phones, error } = await db.from('device_push_tokens').select('id, token').eq('user_id', userId);
  if (error || !phones?.length) return 0;
  const res = await fetch(expoPushUrl(), {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(phones.map((p) => ({
      to: p.token, title: m.title, body: m.body, sound: 'default', badge: m.badge,
      data: { url: m.url }, collapseId: m.tag, threadId: m.tag, priority: 'high', ttl: 60 * 60 * 24,
    }))),
  }).catch(() => null);
  if (!res?.ok) return 0;
  const { data: tickets } = (await res.json().catch(() => ({ data: [] }))) as { data?: ExpoTicket[] };
  let sent = 0;
  await Promise.all((tickets ?? []).map(async (t, i) => {
    if (t.status === 'ok') sent++;
    else if (t.details?.error === 'DeviceNotRegistered' && phones[i]) await db.from('device_push_tokens').delete().eq('id', phones[i].id);
  }));
  // Delivery receipts: a deleted app is often only reported here. Read after the database has its answer.
  const byTicket = ticketPhones(tickets ?? [], phones);
  if (byTicket.size) after(() => forgetGonePhones(db, byTicket));
  return sent;
}

async function forgetGonePhones(db: Admin, byTicket: Map<string, number | string>): Promise<void> {
  await new Promise((r) => setTimeout(r, RECEIPT_DELAY_MS));
  const res = await fetch(expoReceiptsUrl(), {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ ids: [...byTicket.keys()] }),
  }).catch(() => null);
  if (!res?.ok) return;
  const { data } = (await res.json().catch(() => ({ data: {} }))) as { data?: Record<string, ExpoReceipt> };
  const gone = gonePhones(data, byTicket);
  if (gone.length) await db.from('device_push_tokens').delete().in('id', gone);
}
