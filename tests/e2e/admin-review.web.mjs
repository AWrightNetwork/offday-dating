// Admin review on the WEBSITE, in a real browser, against the private test backend (board E1: review needs no SQL).
// An admin signs in, opens Admin, and for two applicants presses Ask for changes and Decline with a reason. The
// database must show the decision, the log must record it, and each applicant must see the right screen.
//
// Run after `supabase start` and `next start` (see e2e.yml):
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… SITE_URL=http://localhost:3000 node tests/e2e/admin-review.web.mjs
// Sign-in uses a one-time link made by the local test backend (no email is sent), through the site's /auth/confirm.
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const URL_ = process.env.SUPABASE_URL, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY, ANON = process.env.SUPABASE_ANON_KEY;
const SITE = process.env.SITE_URL ?? 'http://localhost:3000';
if (!URL_ || !SERVICE || !ANON) { console.error('Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY'); process.exit(2); }
for (const u of [URL_, SITE]) {
  const h = new URL(u).hostname;
  if (!['localhost', '127.0.0.1', '::1'].includes(h)) { console.error(`Refusing to run against ${h}: tests only run on a local test backend.`); process.exit(2); }
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SERVICE, opts);
const ok = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const results = [];
const state = {};
async function t(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false, error: String(e?.message ?? e).slice(0, 400) }); console.log(`  ✗ ${name}\n      ${String(e?.message ?? e).split('\n')[0]}`); }
}
const pw = 'Test-' + Math.random().toString(36).slice(2) + '!9';
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');

async function person(email, first, city, { submit = true } = {}) {
  const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (error) throw error;
  ok(await admin.from('app_access').insert({ email, note: 'e2e admin review' }), 'allowlist');
  const c = createClient(URL_, ANON, opts);
  ok(await c.auth.signInWithPassword({ email, password: pw }), 'sign in');
  const id = data.user.id;
  ok(await c.from('profiles').insert({ id, first_name: first, birth_date: '1991-03-03', home_city_id: city, mode: 'date', terms_version: '2026-11-30' }), 'profile');
  const path = `${id}/${crypto.randomUUID()}.jpg`;
  ok(await c.storage.from('photos').upload(path, JPEG, { contentType: 'image/jpeg' }), 'photo');
  ok(await c.from('photos').insert({ user_id: id, storage_path: path, position: 0 }), 'photo row');
  if (submit) ok(await c.rpc('submit_for_review'), 'submit');
  return { id, email, first, c };
}
async function signIn(browser, email) {
  const link = ok(await admin.auth.admin.generateLink({ type: 'magiclink', email }), 'one-time link');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/auth/confirm?token_hash=${encodeURIComponent(link.properties.hashed_token)}&type=magiclink`);
  assert.ok(!page.url().includes('/login'), `signed in (landed on ${page.url()})`);
  return page;
}
const status = async (id) => ok(await admin.from('profiles').select('status, reapply_after, rejected_at').eq('id', id).single(), 'status');
const lastAudit = async (id) => ok(await admin.from('admin_audit').select('action, note').eq('member_id', id).order('at', { ascending: false }).limit(1).single(), 'audit');

(async () => {
  const DEN = ok(await admin.from('cities').select('id').eq('name', 'Denver').limit(1).single(), 'Denver').id;
  const tag = Date.now().toString(36);
  const boss = await person(`reviewer.${tag}@e2e.test`, 'Rhea', DEN);
  const second = await person(`second.${tag}@e2e.test`, 'Sol', DEN, { submit: false });
  ok(await admin.from('admins').insert([{ user_id: boss.id }, { user_id: second.id }]), 'admins');
  ok(await second.c.rpc('admin_approve', { target: boss.id, note: 'second admin approves the reviewer' }), 'approve reviewer');
  const gil = await person(`gil.${tag}@e2e.test`, 'Gilda', DEN);
  const hal = await person(`hal.${tag}@e2e.test`, 'Hollis', DEN);

  const browser = await chromium.launch();
  let page;
  console.log('\nAdmin review on the website');
  await t('The admin signs in and opens Admin; both applicants are listed first, as In review', async () => {
    page = await signIn(browser, boss.email);
    await page.goto(`${SITE}/admin`);
    await page.getByRole('heading', { name: 'Admin', exact: true }).waitFor({ timeout: 20000 });
    const rows = page.locator('table[data-table="members"] tbody tr');
    const firstTwo = [await rows.nth(0).getAttribute('data-member'), await rows.nth(1).getAttribute('data-member')];
    assert.deepEqual(new Set(firstTwo), new Set([gil.id, hal.id]), 'people waiting for review are at the top');
    for (const m of [gil, hal]) assert.match(await page.locator(`tr[data-member="${m.id}"]`).innerText(), /In review/);
  });
  await t('Pilot dashboard: Waiting for approval counts the applicants in review (it showed 0 before)', async () => {
    const d = ok(await boss.c.rpc('admin_pilot_dashboard'), 'dashboard');
    const waiting = ok(await admin.from('profiles').select('id, is_test').in('status', ['in_review', 'pending']).is('removed_at', null), 'waiting');
    assert.equal(d.pending.pilot + d.pending.test, waiting.length, `dashboard ${JSON.stringify(d.pending)} vs ${waiting.length} in review`);
    assert.ok(waiting.length >= 2, 'Gilda and Hollis are waiting');
    const table = page.locator('table.pilot-table tr', { hasText: 'Waiting for approval' });
    assert.equal(Number((await table.locator('td.num').first().innerText()).trim()), d.pending.pilot, 'the page shows the same number');
  });
  await t('Ask for changes needs a reason, then sends Gilda back to setup and logs it', async () => {
    const row = page.locator(`tr[data-member="${gil.id}"]`);
    await row.getByRole('button', { name: 'Ask for changes' }).click();
    const sheet = page.getByRole('dialog', { name: 'Ask for changes' });
    await sheet.waitFor();
    const send = sheet.getByRole('button', { name: 'Send back for changes' });
    await sheet.locator('#why').fill('nope');
    assert.equal(await send.isDisabled(), true, 'a reason under 5 characters is not enough');
    await sheet.locator('#why').fill('Photos are of a stage, not of you. Add one of yourself.');
    await send.click();
    await page.getByRole('status').filter({ hasText: 'Send back for changes: done and logged.' }).waitFor({ timeout: 15000 });
    assert.equal((await status(gil.id)).status, 'profile_setup');
    const a = await lastAudit(gil.id);
    assert.equal(a.action, 'changes_requested'); assert.match(a.note, /stage/);
    await page.locator(`tr[data-member="${gil.id}"]`).filter({ hasText: 'Profile setup' }).waitFor({ timeout: 10000 });
    assert.equal(await page.locator(`tr[data-member="${gil.id}"]`).getByRole('button', { name: 'Approve' }).count(), 0, 'no review buttons once sent back');
  });
  await t('Decline sets a 90-day reapply date for Hollis and logs it', async () => {
    const row = page.locator(`tr[data-member="${hal.id}"]`);
    await row.getByRole('button', { name: 'Decline' }).click();
    const sheet = page.getByRole('dialog', { name: 'Decline this application' });
    await sheet.locator('#why').fill('Work details could not be matched to any production.');
    await sheet.getByRole('button', { name: 'Decline' }).click();
    await page.getByRole('status').filter({ hasText: 'Decline: done and logged.' }).waitFor({ timeout: 15000 });
    const s = await status(hal.id);
    assert.equal(s.status, 'rejected');
    assert.equal(Math.round((Date.parse(s.reapply_after) - Date.parse(s.rejected_at)) / 864e5), 90);
    assert.equal((await lastAudit(hal.id)).action, 'reject');
    await page.locator(`tr[data-member="${hal.id}"]`).filter({ hasText: 'Declined' }).waitFor({ timeout: 10000 });
  });
  await t('The decision log on the page shows both decisions', async () => {
    const body = await page.locator('body').innerText();
    assert.match(body, /Gilda/); assert.match(body, /Hollis/);
  });
  await t('Gilda sees Finish your profile and can send it again; she is back in review', async () => {
    const g = await signIn(browser, gil.email);
    await g.goto(`${SITE}/pending`);
    await g.getByRole('heading', { name: 'Finish your profile' }).waitFor({ timeout: 15000 });
    ok(await gil.c.rpc('submit_for_review'), 'resubmit');
    assert.equal((await status(gil.id)).status, 'in_review');
  });
  await t('Hollis sees the decline wording, with no reason given, and cannot apply again yet', async () => {
    const h = await signIn(browser, hal.email);
    await h.goto(`${SITE}/pending`);
    await h.getByText('We can’t offer membership right now.').or(h.getByText("We can't offer membership right now.")).first().waitFor({ timeout: 15000 });
    const text = await h.locator('body').innerText();
    assert.doesNotMatch(text, /production/, 'the private reason is never shown');
    assert.equal(await h.getByRole('button', { name: 'Apply again' }).count(), 0, 'no Apply again before 90 days');
    const r = await hal.c.rpc('submit_for_review');
    assert.ok(r.error && /reapply from/.test(r.error.message), 'early reapply refused by the database');
  });
  await t('Access list: the admin gives a new email access without SQL; that person can then set up a profile', async () => {
    const email = `newcomer.${tag}@e2e.test`;
    const { data: u, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
    if (error) throw error;
    const c = createClient(URL_, ANON, opts);
    ok(await c.auth.signInWithPassword({ email, password: pw }), 'newcomer signs in');
    assert.equal(ok(await c.rpc('has_app_access'), 'access before'), false, 'no access before');
    const form = page.getByRole('form', { name: 'Give access' });
    await form.getByLabel('Email').fill(email);
    await form.getByLabel('Reason (goes in the decision log)').fill('ok');
    assert.equal(await form.getByRole('button', { name: 'Give access' }).isDisabled(), true, 'a reason is required');
    await form.getByLabel('Reason (goes in the decision log)').fill('Pilot member, lighting tech on a touring show');
    await form.getByRole('button', { name: 'Give access' }).click();
    await page.getByRole('status').filter({ hasText: `${email} can now sign in.` }).waitFor({ timeout: 15000 })
      .catch(async (e) => { throw new Error(`${e.message.split('\n')[0]}; page says: ${await page.getByRole('status').allInnerTexts().catch(() => '?')}`); });
    await page.locator(`tr[data-email="${email}"]`).filter({ hasText: 'Signed up' }).waitFor({ timeout: 10000 });
    assert.equal(ok(await c.rpc('has_app_access'), 'access after'), true, 'access granted');
    ok(await c.from('profiles').insert({ id: u.user.id, first_name: 'Nia', birth_date: '1992-02-02', home_city_id: DEN, mode: 'date', terms_version: '2026-11-30' }), 'newcomer creates a profile');
    // No profile existed when access was given, so the log names the email instead of linking a profile.
    const a = ok(await admin.from('admin_audit').select('action, member_id, note').eq('action', 'access_granted').order('at', { ascending: false }).limit(1).single(), 'audit');
    assert.match(a.note, /lighting/); assert.ok(a.note.includes(email), 'the email is in the log note'); assert.equal(a.member_id, null);
    state.newcomer = { email, c };
  });
  await t('Access list: removing access needs a reason and cuts the person off at once', async () => {
    const { email, c } = state.newcomer;
    page.once('dialog', (d) => d.accept('End of the pilot test window'));
    await page.locator(`tr[data-email="${email}"]`).getByRole('button', { name: 'Remove access' }).click();
    await page.getByRole('status').filter({ hasText: `${email} no longer has access.` }).waitFor({ timeout: 15000 });
    assert.equal(await page.locator(`tr[data-email="${email}"]`).count(), 0, 'gone from the active list');
    assert.equal(ok(await c.rpc('has_app_access'), 'access'), false, 'cut off at once');
    const r = await c.rpc('crossroads');
    assert.ok(r.error, 'member functions refused');
  });
  await t('A member who is not an admin sees nothing on Admin', async () => {
    const g = await signIn(browser, gil.email);
    await g.goto(`${SITE}/admin`);
    await g.waitForTimeout(1500);
    assert.equal(await g.locator('table.admin').count(), 0, 'no member table');
  });
  await browser.close();

  const passed = results.filter((r) => r.ok).length;
  console.log(`\nadmin review: ${passed}/${results.length} passed`);
  writeFileSync('admin-review-results.json', JSON.stringify(results, null, 2));
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
