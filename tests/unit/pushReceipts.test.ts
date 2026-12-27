import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { gonePhones, ticketPhones, RECEIPT_DELAY_MS, type ExpoTicket } from '../../lib/pushReceipts.ts';

// Tickets line up with the phones they were sent to; only accepted tickets have a receipt to read.
const phones = [{ id: 11, token: 'a' }, { id: 12, token: 'b' }, { id: 13, token: 'c' }, { id: 14, token: 'd' }];
const tickets: ExpoTicket[] = [
  { status: 'ok', id: 't-a' },
  { status: 'error', details: { error: 'DeviceNotRegistered' } },   // forgotten straight away by the ticket check
  { status: 'ok', id: 't-c' },
  { status: 'ok' },                                                 // no id: nothing to ask about
];
const byTicket = ticketPhones(tickets, phones);
assert.deepEqual([...byTicket.entries()], [['t-a', 11], ['t-c', 13]]);
assert.equal(ticketPhones([{ status: 'ok', id: 'x' }], []).size, 0, 'a ticket with no phone behind it is ignored');
assert.equal(ticketPhones([], phones).size, 0);

// Only "the app is gone" forgets a phone. Rate limits, size errors, Expo trouble and missing receipts leave it.
assert.deepEqual(gonePhones({ 't-a': { status: 'ok' }, 't-c': { status: 'error', details: { error: 'DeviceNotRegistered' } } }, byTicket), [13]);
assert.deepEqual(gonePhones({ 't-a': { status: 'error', details: { error: 'MessageRateExceeded' } } }, byTicket), []);
assert.deepEqual(gonePhones({ 't-a': { status: 'error', details: { error: 'MessageTooBig' } } }, byTicket), []);
assert.deepEqual(gonePhones({ 't-a': { status: 'error' } }, byTicket), []);
assert.deepEqual(gonePhones({}, byTicket), [], 'receipts not ready yet: nothing forgotten');
assert.deepEqual(gonePhones(undefined, byTicket), []);
assert.deepEqual(gonePhones(null, byTicket), []);
assert.deepEqual(gonePhones({ 'someone-else': { status: 'error', details: { error: 'DeviceNotRegistered' } } }, byTicket), [], 'a receipt we did not ask about');
// Two tickets for one phone forget it once.
assert.deepEqual(gonePhones({ x: { status: 'error', details: { error: 'DeviceNotRegistered' } }, y: { status: 'error', details: { error: 'DeviceNotRegistered' } } }, new Map([['x', 5], ['y', 5]])), [5]);

// The wait stays short: it runs inside the website's function after it has answered the database.
assert.ok(RECEIPT_DELAY_MS >= 1000 && RECEIPT_DELAY_MS <= 10_000, `receipt wait ${RECEIPT_DELAY_MS} ms`);

// The dispatch route reads receipts after answering, at the receipts address, and deletes only what they name.
const route = readFileSync(new URL('../../app/api/push/dispatch/route.ts', import.meta.url), 'utf8');
assert.match(route, /after\(\(\) => forgetGonePhones\(/);
assert.match(route, /fetch\(expoReceiptsUrl\(\)/);
assert.match(route, /gonePhones\(data, byTicket\)/);
assert.match(route, /\.delete\(\)\.in\('id', gone\)/);
console.log('pushReceipts: ok');
