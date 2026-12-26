// The plan card's wording and links (Share My Date, Get a ride, Directions), the same on the website and in the app.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { fmtTime, when, what, acceptLabel, shareText, uberLink, mapsLink, type Plan } from '../../lib/plans.ts';
import { fmtDate } from '../../lib/format.ts';
import { limitMessage } from '../../lib/errors.ts';
import { placeLine } from '../../lib/cityLabel.ts';

const plan = (over: Partial<Plan> = {}): Plan => ({
  id: 'p1', match_id: 'm1', proposer_id: 'u1', plan_date: '2027-03-14', slot: 'evening', start_time: '19:30:00',
  kind: 'food', place: 'Tacos & Co #2', note: null, status: 'accepted', created_at: '2027-03-01T00:00:00Z',
  city: { name: 'Denver', region: 'CO', country: 'US' }, ...over,
});

// Times and dates, including the edges of the 12-hour clock; dates never shift with the phone's time zone.
assert.equal(fmtTime('00:05:00'), '12:05 AM');
assert.equal(fmtTime('12:00:00'), '12:00 PM');
assert.equal(fmtTime('23:59'), '11:59 PM');
assert.equal(fmtTime(null), '');
assert.equal(fmtDate('2027-03-14'), 'Sun, Mar 14');
assert.equal(fmtDate('2027-03-14T23:30:00-08:00'), 'Sun, Mar 14', 'a timestamp keeps its calendar date');
assert.equal(when(plan()), 'Sun, Mar 14 · 7:30 PM');
assert.equal(when(plan({ start_time: null, slot: 'late' })), 'Sun, Mar 14 · Late night');
assert.equal(what(plan()), 'Food · Tacos & Co #2');
assert.equal(acceptLabel(plan()), 'Accept 7:30 PM');
assert.equal(acceptLabel(plan({ start_time: null })), 'Accept');

// Share My Date: first name, place, city and time; nothing else about the other person.
const msg = shareText(plan(), 'Bea');
assert.equal(msg, "Safety check-in: I'm meeting Bea for food at Tacos & Co #2, Denver, CO on Sun, Mar 14 · 7:30 PM. " +
  "I'll text you when I'm heading home. If you don't hear from me, please check in. (Sent from Off Day Dating)");
assert.match(shareText(plan({ kind: 'walk' }), 'Bea'), /for a walk at/);
assert.match(shareText(plan({ city: null }), 'Bea'), /at Tacos & Co #2 on/, 'no stray comma without a city');

// Directions and Get a ride: the place and city are encoded, so "&" and "#" can't break or cut the link.
const maps = new URL(mapsLink(plan()));
assert.equal(maps.hostname, 'www.google.com');
assert.equal(maps.searchParams.get('query'), 'Tacos & Co #2, Denver, CO');
assert.equal(maps.hash, '', 'nothing after # is lost');
const ride = new URL(uberLink(plan()));
assert.equal(ride.hostname, 'm.uber.com');
assert.equal(ride.searchParams.get('action'), 'setPickup');
assert.equal(ride.searchParams.get('pickup'), 'my_location', 'pickup is the phone’s own location, never stored by us');
assert.equal(ride.searchParams.get('dropoff[formatted_address]'), 'Tacos & Co #2, Denver, CO');

// S28: city names repeat (the city list has Portland OR and ME, Paris and Paris TX, London and London ON), so the
// place always carries its state or country. A bare "Crema, Portland" let the map pick the wrong city.
const portlandME = { name: 'Portland', region: 'ME', country: 'US' }, portlandOR = { name: 'Portland', region: 'OR', country: 'US' };
assert.equal(placeLine('Crema', portlandME), 'Crema, Portland, ME');
assert.notEqual(placeLine('Crema', portlandME), placeLine('Crema', portlandOR), 'the two Portlands never read the same');
assert.equal(placeLine('Café de Flore', { name: 'Paris', region: null, country: 'FR' }), 'Café de Flore, Paris, France');
assert.equal(placeLine('Love & War', { name: 'Paris', region: 'TX', country: 'US' }), 'Love & War, Paris, TX');
assert.equal(placeLine('Dishoom', { name: 'London', region: 'ENG', country: 'GB' }), 'Dishoom, London, United Kingdom', 'outside US, CA and AU the country, not a region code');
assert.equal(placeLine('Covent Garden', { name: 'London', region: 'ON', country: 'CA' }), 'Covent Garden, London, ON');
assert.equal(placeLine('Ball Arena, Denver', plan().city), 'Ball Arena, Denver, CO', 'a place that already names the city is not doubled');
assert.equal(placeLine('Ball Arena Denver', plan().city), 'Ball Arena Denver, CO');
assert.equal(placeLine('Hollywood Bowl', plan().city), 'Hollywood Bowl, Denver, CO', 'only a whole word counts as the city');
assert.equal(placeLine('TheDenver', plan().city), 'TheDenver, Denver, CO');
assert.equal(placeLine('  Tacos  ', null), 'Tacos', 'no city: the place alone, no stray comma');
assert.match(new URL(mapsLink(plan({ city: portlandME }))).searchParams.get('query')!, /Portland, ME$/);
assert.match(new URL(uberLink(plan({ city: portlandME }))).searchParams.get('dropoff[formatted_address]')!, /Portland, ME$/);
assert.match(shareText(plan({ city: portlandME }), 'Bea'), /at Tacos & Co #2, Portland, ME on/, 'the friend is told which Portland');

// Database messages meant for members pass through; anything else stays hidden.
assert.equal(limitMessage({ message: 'rate_limited: Slow down a little.' }), 'Slow down a little.');
assert.equal(limitMessage({ message: 'content_blocked: That message can’t be sent.\nSecond line' }), 'That message can’t be sent.\nSecond line');
assert.equal(limitMessage({ message: 'duplicate key value violates unique constraint' }), null);
assert.equal(limitMessage(null), null);

// The app's plan card uses these same helpers for its four actions.
const card = readFileSync(new URL('../../mobile/src/components/PlanCard.tsx', import.meta.url), 'utf8');
for (const x of ['sendToFriend(shareText(plan, name))', 'googleCalLink(plan, name)', 'uberLink(plan)', 'mapsLink(plan)'])
  assert.ok(card.includes(x), `app plan card uses ${x}`);
// The website's plan card too, and nothing outside lib/plans builds its own map or ride link (it would skip S28).
const webCard = readFileSync(new URL('../../components/PlanCard.tsx', import.meta.url), 'utf8');
for (const x of ['uberLink(plan)', 'mapsLink(plan)']) assert.ok(webCard.includes(x), `web plan card uses ${x}`);
import { readdirSync, statSync } from 'node:fs';
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const x = `${d}/${f}`; return statSync(x).isDirectory() ? (f === 'node_modules' ? [] : walk(x)) : /\.tsx?$/.test(f) ? [x] : []; });
const root = new URL('../../', import.meta.url).pathname;
const own = ['app', 'components', 'mobile/src'].flatMap((d) => walk(root + d))
  .filter((f) => /google\.com\/maps|maps\.apple\.com|uber\.com/.test(readFileSync(f, 'utf8')));
assert.deepEqual(own, [], 'map and ride links come only from lib/plans');
console.log('planLinks: all checks passed');
