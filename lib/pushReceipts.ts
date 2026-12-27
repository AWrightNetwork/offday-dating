// Expo answers a phone push twice: a ticket straight away, and a delivery receipt a little later. A phone whose app
// was deleted is often reported only in the receipt (Apple tells Expo after the send), so reading tickets alone kept
// dead phones on the list and every later push to them was wasted. /api/push/dispatch keeps each ticket id with the
// phone it was sent to, asks Expo for the receipts a few seconds after answering the database, and forgets the phones
// a receipt says are gone. Receipts that aren't ready yet are simply skipped: the ticket check still runs on every send.

export type ExpoTicket = { status: string; id?: string; details?: { error?: string } };
export type ExpoReceipt = { status: string; details?: { error?: string } };

// How long after a send to ask for receipts. Expo usually has them within seconds; this stays well inside the
// website's function time limit.
export const RECEIPT_DELAY_MS = 4000;

// Ticket id -> the phone row it was sent to, for tickets Expo accepted (only those get a receipt).
export function ticketPhones<P extends { id: number | string }>(tickets: ExpoTicket[], phones: P[]): Map<string, P['id']> {
  const out = new Map<string, P['id']>();
  tickets.forEach((t, i) => {
    if (t?.status === 'ok' && typeof t.id === 'string' && t.id && phones[i]) out.set(t.id, phones[i].id);
  });
  return out;
}

// Phone rows whose receipt says the app is no longer on the phone. Every other error (rate limits, too big, Expo's
// own trouble) leaves the phone alone: it may work next time.
export function gonePhones<Id>(receipts: Record<string, ExpoReceipt> | undefined | null, byTicket: Map<string, Id>): Id[] {
  const gone: Id[] = [];
  for (const [ticket, phone] of byTicket) {
    const r = receipts?.[ticket];
    if (r?.status === 'error' && r.details?.error === 'DeviceNotRegistered' && !gone.includes(phone)) gone.push(phone);
  }
  return gone;
}
