// UX audit tour of the WEBSITE: a realistic cast on the private test backend, then every page and the main
// interactions, photographed at a phone width (390) and a desktop width (1280). Local only; it writes PNGs to
// audit-shots/web/<width>/ and never fails the job on a single missed step (it logs it instead).
//   SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… SITE_URL=http://localhost:3000 node tests/audit/web-tour.mjs
import { mkdirSync, appendFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const URL_ = process.env.SUPABASE_URL, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY, ANON = process.env.SUPABASE_ANON_KEY;
const SITE = process.env.SITE_URL ?? 'http://localhost:3000';
for (const u of [URL_, SITE]) if (!['localhost', '127.0.0.1'].includes(new URL(u).hostname)) { console.error('Refusing: not local'); process.exit(2); }
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SERVICE, opts);
const ok = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const pw = 'Tour-' + Math.random().toString(36).slice(2) + '!9';
const tag = Date.now().toString(36);
const log = (s) => { console.log(s); appendFileSync('audit-shots/web/log.txt', s + '\n'); };
mkdirSync('audit-shots/web', { recursive: true });

const browser = await chromium.launch();
// Portrait-style placeholder photos (gradient + initial), so layouts show real image proportions.
async function portrait(letter, hue) {
  const p = await browser.newPage({ viewport: { width: 600, height: 800 } });
  await p.setContent(`<body style="margin:0"><div style="width:600px;height:800px;display:grid;place-items:center;
    background:linear-gradient(160deg,hsl(${hue} 45% 62%),hsl(${(hue + 40) % 360} 40% 30%));font:600 260px Georgia;color:#fff8">${letter}</div></body>`);
  const b = await p.screenshot({ type: 'jpeg', quality: 80 }); await p.close(); return b;
}
const CITY = {};
async function city(name) { return (CITY[name] ??= ok(await admin.from('cities').select('id').eq('name', name).limit(1).single(), name).id); }
async function person(key, first, { home = 'Denver', bio = null, role = 'Lighting', title = 'Lighting tech', stops = [], photos = 2, status = 'approve', allow = true, hue = 200 } = {}) {
  const email = `${key}.${tag}@tour.test`;
  const u = ok(await admin.auth.admin.createUser({ email, password: pw, email_confirm: true }), 'user ' + key).user;
  if (allow) ok(await admin.from('app_access').insert({ email, note: 'ux audit tour' }), 'allow ' + key);
  const c = createClient(URL_, ANON, opts);
  ok(await c.auth.signInWithPassword({ email, password: pw }), 'sign in ' + key);
  const P = { key, email, id: u.id, c, first };
  if (status === 'none') return P;
  const rc = ok(await admin.from('role_categories').select('id').eq('name', role).single(), 'role').id;
  ok(await c.from('profiles').insert({ id: u.id, first_name: first, birth_date: '1990-06-0' + (1 + (hue % 8)), home_city_id: await city(home), mode: 'date',
    terms_version: '2026-11-30', bio, role_category_id: rc, role_title: title }), 'profile ' + key);
  for (let i = 0; i < photos; i++) {
    const path = `${u.id}/${crypto.randomUUID()}.jpg`;
    ok(await c.storage.from('photos').upload(path, await portrait(first[0], hue + i * 25), { contentType: 'image/jpeg' }), 'photo');
    ok(await c.from('photos').insert({ user_id: u.id, storage_path: path, position: i }), 'photo row');
  }
  if (stops.length) ok(await c.from('stops').insert(await Promise.all(stops.map(async ([d, cty, t]) => ({ user_id: u.id, stop_date: day(d), city_id: await city(cty), day_type: t })))), 'stops ' + key);
  if (status === 'approve' || status === 'submit') ok(await c.rpc('submit_for_review'), 'submit ' + key);
  return P;
}

// ---- the cast ----
const boss = await person('boss', 'Rhea', { status: 'submit', hue: 10 });
ok(await admin.from('admins').insert({ user_id: boss.id }), 'admin');
const approve = async (p) => ok(await boss.c.rpc('admin_approve', { target: p.id, note: 'ux audit tour' }), 'approve ' + p.key);
const route = [[0, 'Denver', 'off'], [1, 'Denver', 'show'], [3, 'Austin', 'show'], [4, 'Austin', 'off'], [9, 'Nashville', 'off'], [10, 'Nashville', 'show'], [24, 'New York', 'off'], [40, 'Denver', 'off']];
const ari = await person('ari', 'Ari', { bio: 'Lighting on the road since 2014. Coffee first, then the record shops.', stops: route, hue: 220 });
const bea = await person('bea', 'Bea', { bio: 'Monitor engineer. Rooftops, vinyl and a good walk.', role: 'Audio', title: 'Monitor engineer', stops: [[0, 'Denver', 'off'], [4, 'Austin', 'show'], [24, 'New York', 'off']], hue: 330 });
const cal = await person('cal', 'Cal', { bio: 'Backline. Will talk guitars for hours.', role: 'Backline', title: 'Backline tech', stops: [[0, 'Denver', 'show'], [9, 'Nashville', 'off']], hue: 140 });
const dee = await person('dee', 'Dee', { bio: 'Tour manager. Planner of excellent off days.', role: 'Tour management', title: 'Tour manager', stops: [[4, 'Austin', 'off']], hue: 30 });
const eli = await person('eli', 'Eli', { bio: null, role: 'Video', title: 'Video director', stops: [[0, 'Denver', 'off'], [40, 'Denver', 'off']], photos: 1, hue: 270 });
const empty = await person('empty', 'Noa', { stops: [], hue: 180 });
for (const p of [ari, bea, cal, dee, eli, empty]) await approve(p);
const pending = await person('pending', 'Pia', { status: 'submit', stops: [[2, 'Denver', 'off']], hue: 60 });
const fresh = await person('fresh', 'Finn', { status: 'none', hue: 90 });            // allowed, no profile: onboarding
const waiting = await person('waitlisted', 'Wren', { status: 'none', allow: false });  // not allowed: waitlist
// Relationships: Ari ↔ Bea matched with a conversation and an open plan; Cal and Dee already like Ari (match moment).
ok(await bea.c.rpc('like_member', { target: ari.id }), 'bea likes ari');
ok(await ari.c.rpc('like_member', { target: bea.id }), 'ari likes bea → match');
const m = ok(await ari.c.rpc('my_matches'), 'matches').find((x) => x.other_id === bea.id);
for (const [who, body] of [[bea, 'Hey! Looks like we’re both off in Denver today 👋'], [ari, 'We are! Coffee somewhere near Union Station?'], [bea, 'Perfect. I know a spot.']])
  ok(await who.c.from('messages').insert({ match_id: m.match_id, body }), 'message');
ok(await bea.c.rpc('propose_plan', { target_match: m.match_id, on_date: day(0), at_slot: 'afternoon', at_time: '14:00', what: 'coffee', at_place: 'Union Station café', plan_note: 'Window seats if we’re early' }), 'plan');
ok(await cal.c.rpc('like_member', { target: ari.id }), 'cal likes ari');
ok(await dee.c.rpc('like_member', { target: ari.id }), 'dee likes ari');
log(`cast ready: match ${m.match_id}`);

// ---- photographing ----
async function signedIn(ctx, p) {
  const link = ok(await admin.auth.admin.generateLink({ type: 'magiclink', email: p.email }), 'link');
  const page = await ctx.newPage();
  await page.goto(`${SITE}/auth/confirm?token_hash=${encodeURIComponent(link.properties.hashed_token)}&type=magiclink`);
  return page;
}
async function shot(page, dir, name, path) {
  try {
    if (path) await page.goto(SITE + path, { waitUntil: 'networkidle', timeout: 20000 });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
    log(`  ✓ ${name}${path ? ' ' + path + ' → ' + new URL(page.url()).pathname : ''}`);
  } catch (e) { log(`  ✗ ${name}: ${String(e.message).split('\n')[0]}`); }
}
async function tryClick(page, dir, name, locator) {
  try { await locator.first().click({ timeout: 5000 }); await shot(page, dir, name); }
  catch (e) { log(`  ✗ ${name} (click): ${String(e.message).split('\n')[0]}`); }
}
for (const [w, h] of [[390, 844], [1280, 900]]) {
  const dir = `audit-shots/web/${w}`; mkdirSync(dir, { recursive: true });
  log(`## width ${w}`);
  const out = await browser.newContext({ viewport: { width: w, height: h } });
  const op = await out.newPage();
  for (const [n, p] of [['00-home', '/'], ['01-login', '/login'], ['01b-waitlist', '/waitlist'], ['01c-safety', '/safety'], ['01d-privacy', '/privacy'], ['01e-terms', '/terms'], ['01f-crossroads-signed-out', '/crossroads']]) await shot(op, dir, n, p);
  try { await op.goto(SITE + '/login'); await op.getByRole('textbox').first().fill('someone@example.com'); await tryClick(op, dir, '01g-login-code-sent', op.getByRole('button', { name: /code|continue|send/i })); } catch {}
  await out.close();

  for (const [p, pages] of [
    [fresh, [['10-onboarding-start', '/onboarding']]],
    [waiting, [['11-waitlisted-signed-in', '/crossroads']]],
    [pending, [['12-pending-review', '/crossroads'], ['12b-pending-edit-profile', '/me/profile'], ['12c-pending-travel', '/me/travel']]],
    [empty, [['13-empty-crossroads', '/crossroads'], ['13b-empty-discover', '/discover'], ['13c-empty-matches', '/matches'], ['13d-empty-me', '/me']]],
  ]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await signedIn(ctx, p);
    for (const [n, path] of pages) await shot(page, dir, n, path);
    if (p === fresh) {   // walk onboarding as far as it goes with the first fields
      try { await page.getByRole('textbox').first().fill('Finn'); await shot(page, dir, '10b-onboarding-name'); } catch {}
      await tryClick(page, dir, '10c-onboarding-next', page.getByRole('button', { name: /continue|next/i }));
    }
    await ctx.close();
  }

  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await signedIn(ctx, ari);
  await shot(page, dir, '20-crossroads', '/crossroads');
  await shot(page, dir, '21-day-today', `/day/${day(0)}`);
  await shot(page, dir, '21b-day-austin', `/day/${day(4)}`);
  await shot(page, dir, '22-discover', '/discover');
  await shot(page, dir, '23-profile-bea', `/people/${bea.id}`);
  await shot(page, dir, '23b-profile-eli-one-photo-no-bio', `/people/${eli.id}`);
  await tryClick(page, dir, '23c-profile-options', page.getByRole('button', { name: /options|more|report|block/i }));
  await shot(page, dir, '24-matches', '/matches');
  await shot(page, dir, '25-chat-with-plan', `/matches/${m.match_id}`);
  await tryClick(page, dir, '25b-plan-sheet', page.getByRole('button', { name: /plan|suggest a time|make a plan/i }));
  await page.keyboard.press('Escape').catch(() => {});
  await shot(page, dir, '26-me', '/me');
  // Me screens (31 Dec): the hub opens one screen per topic, as in the app.
  for (const [n, path] of [['26b-me-edit-profile', '/me/profile'], ['26c-me-travel', '/me/travel'], ['26d-me-privacy', '/me/privacy'],
    ['26e-me-blocked', '/me/blocked'], ['26f-me-account', '/me/account']]) await shot(page, dir, n, path);
  if (w === 390) {   // the match moment: Cal already likes Ari, so liking Cal on his profile makes the match
    await page.goto(SITE + `/people/${cal.id}`, { waitUntil: 'networkidle' });
    await tryClick(page, dir, '27-match-moment', page.getByRole('button', { name: /^like/i }));
    await page.waitForTimeout(1500); await shot(page, dir, '27b-match-moment-settled');
  }
  await ctx.close();
  const actx = await browser.newContext({ viewport: { width: w, height: h } });
  const ap = await signedIn(actx, boss);
  await shot(ap, dir, '30-admin', '/admin');
  await actx.close();
}
// ---- performance (20 Dec): measured, not judged. Three connection speeds; each page cold (empty cache) and warm. ----
// "ready" = the network has gone quiet after the page opened (nothing in flight for 500 ms), which is when a member
// can use it; also the browser's own largest-paint time. Requests to the backend and photos are counted and timed.
const PERF = [];
const NETS = { normal: null, '4g': { latency: 60, down: 9e6 / 8, up: 3e6 / 8 }, 'slow-4g': { latency: 150, down: 1.6e6 / 8, up: 0.75e6 / 8 } };
const PAGES = [['crossroads', '/crossroads'], ['discover', '/discover'], ['messages', '/matches'], ['chat', `/matches/${m.match_id}`],
  ['profile', `/people/${cal.id}`], ['me', '/me'], ['day', `/day/${day(0)}`]];
async function measure(page, path) {
  const reqs = [];
  const onReq = (r) => reqs.push({ url: r.url(), t0: Date.now() });
  page.on('request', onReq);
  const t0 = Date.now();
  await page.goto(SITE + path, { waitUntil: 'networkidle', timeout: 60000 });
  const ready = Date.now() - t0 - 500;
  page.off('request', onReq);
  const lcp = await page.evaluate(() => new Promise((res) => {
    let v = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) v = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    setTimeout(() => res(Math.round(v)), 50);
  }));
  const res = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => ({ n: e.name, d: Math.round(e.duration), b: e.transferSize })));
  const api = res.filter((e) => e.n.includes(':54321') && !e.n.includes('/storage/'));
  const img = res.filter((e) => e.n.includes('/storage/v1/object'));
  const key = (u) => { const x = new URL(u); return x.pathname + (x.pathname.includes('/rest/') ? '?' + [...x.searchParams.keys()].join(',') : ''); };
  const counts = {}; for (const e of api) counts[key(e.n)] = (counts[key(e.n)] ?? 0) + 1;
  const dup = Object.entries(counts).filter(([, n]) => n > 1).map(([k, n]) => `${k.replace(/^\/(rest|auth)\/v1\//, '')}×${n}`);
  const slow = api.filter((e) => e.d > 300).map((e) => `${key(e.n).replace(/^\/(rest|auth)\/v1\//, '')} ${e.d}ms`);
  return { ready, lcp, api: api.length, apiMs: api.reduce((a, e) => Math.max(a, e.d), 0), imgs: img.length,
    imgMs: img.reduce((a, e) => Math.max(a, e.d), 0), kb: Math.round(res.reduce((a, e) => a + (e.b || 0), 0) / 1024), dup, slow, total: reqs.length };
}
for (const [net, cond] of Object.entries(NETS)) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await signedIn(ctx, ari);
  await page.waitForLoadState('networkidle').catch(() => {});
  const cdp = await ctx.newCDPSession(page);
  if (cond) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: cond.latency, downloadThroughput: cond.down, uploadThroughput: cond.up });
  for (const pass of ['cold', 'warm']) {
    if (pass === 'cold') await cdp.send('Network.clearBrowserCache');
    for (const [name, path] of PAGES) {
      try { const r = await measure(page, path); PERF.push({ net, pass, name, ...r }); log(`perf ${net} ${pass} ${name}: ${JSON.stringify(r)}`); }
      catch (e) { log(`perf ${net} ${pass} ${name}: failed ${String(e.message).split('\n')[0]}`); }
    }
  }
  // Tab to tab, as a member moves around (client-side navigation, warm).
  for (const [from, to, label] of [['/crossroads', /discover/i, 'tab crossroads→discover'], ['/discover', /messages|matches/i, 'tab discover→messages'], ['/matches', /^me$/i, 'tab messages→me']]) {
    try {
      await page.goto(SITE + from, { waitUntil: 'networkidle' });
      const t0 = Date.now();
      await page.getByRole('link', { name: to }).first().click();
      await page.waitForLoadState('networkidle');
      log(`perf ${net} ${label}: ${Date.now() - t0 - 500}ms`); PERF.push({ net, pass: 'nav', name: label, ready: Date.now() - t0 - 500 });
    } catch (e) { log(`perf ${net} ${label}: failed ${String(e.message).split('\n')[0]}`); }
  }
  // Sending a message: tap Send to the message showing in the conversation.
  try {
    await page.goto(SITE + `/matches/${m.match_id}`, { waitUntil: 'networkidle' });
    const body = `perf ${net} ${Date.now()}`;
    await page.locator('#msg').fill(body);
    const t0 = Date.now();
    await page.keyboard.press('Enter');
    await page.getByText(body).first().waitFor({ timeout: 20000 });
    const shown = Date.now() - t0;
    await page.waitForLoadState('networkidle');
    log(`perf ${net} send: shown ${shown}ms, saved ${Date.now() - t0 - 500}ms`); PERF.push({ net, pass: 'send', name: 'send', ready: shown });
  } catch (e) { log(`perf ${net} send: failed ${String(e.message).split('\n')[0]}`); }
  if (net === 'normal') {   // dropped connection and recovery
    try {
      await ctx.setOffline(true);
      const body = 'sent while offline';
      await page.locator('#msg').fill(body); await page.keyboard.press('Enter'); await page.waitForTimeout(3000);
      await page.screenshot({ path: 'audit-shots/web/390/40-offline-send.png', fullPage: true });
      log('offline send, visible text: ' + JSON.stringify((await page.locator('main').innerText()).split('\n').slice(-6)));
      await ctx.setOffline(false); await page.waitForTimeout(4000);
      await page.screenshot({ path: 'audit-shots/web/390/41-back-online.png', fullPage: true });
      const saved = ok(await admin.from('messages').select('id').eq('match_id', m.match_id).eq('body', body), 'offline msg');
      log(`back online: offline message saved on server = ${saved.length > 0}`);
      await page.goto(SITE + '/crossroads', { waitUntil: 'networkidle' }); log('back online: crossroads loads again');
    } catch (e) { log(`offline test: ${String(e.message).split('\n')[0]}`); }
  }
  await ctx.close();
}
appendFileSync('audit-shots/web/perf.json', JSON.stringify(PERF, null, 1));

const unread = ok(await admin.from('notifications').select('kind, match_id').eq('user_id', ari.id).is('read_at', null), 'unread');
log('Ari unread notifications: ' + JSON.stringify(unread));
await browser.close();
log('done');
