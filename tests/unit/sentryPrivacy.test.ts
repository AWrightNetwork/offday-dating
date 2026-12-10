import assert from 'node:assert/strict';
import { scrubText, scrubPath, scrubEvent, scrubBreadcrumb, SENTRY_BASE } from '../../lib/sentryPrivacy.ts';

// Personal data never survives.
const dirty = 'Login failed for jess@example.com code 48215573 token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijkl key sb_publishable_BytOjWOUv6t9e';
const clean = scrubText(dirty);
for (const bad of ['jess@example.com', '48215573', 'eyJhbGci', 'sb_publishable']) assert.ok(!clean.includes(bad), `scrubbed ${bad}`);
assert.equal(scrubPath('/people/3f2a1b4c-1111-4222-8333-444455556666?ref=x#top'), '/people/:id');
assert.equal(scrubPath('/auth/confirm?token_hash=abc123&type=email'), '/auth/confirm');
assert.ok(!scrubText('https://x.supabase.co/storage/v1/object/sign/photos/u1/a.jpg?token=zzz').includes('a.jpg'), 'signed photo links scrubbed');

// Events: no user, request body, headers, cookies, extra or free-form context; messages scrubbed.
const ev = scrubEvent({
  message: 'Message to ana@x.co failed',
  user: { id: 'u1', email: 'a@b.c', ip_address: '1.2.3.4' },
  extra: { body: 'see you in Nashville on the 14th' },
  request: { url: 'https://app.offdaydating.com/matches/3f2a1b4c-1111-4222-8333-444455556666?x=1', data: 'hi', headers: { cookie: 'sb=1' }, cookies: 'sb=1', query_string: 'x=1' },
  exception: { values: [{ value: 'stop Chicago 2026-12-18 for 3f2a1b4c-1111-4222-8333-444455556666' }] },
  contexts: { os: { name: 'iOS' }, state: { message: 'private' } },
  breadcrumbs: [
    { category: 'console', message: 'chat text: see you there' },
    { category: 'fetch', data: { url: 'https://x.supabase.co/rest/v1/messages?body=hello' } },
    { category: 'ui.input', message: 'typed' },
    { category: 'navigation', data: { from: '/discover', to: '/people/3f2a1b4c-1111-4222-8333-444455556666?y=2' } },
  ],
  server_name: 'host',
});
assert.equal(ev.user, undefined); assert.equal(ev.extra, undefined); assert.equal(ev.server_name, undefined);
assert.deepEqual(ev.request, { url: 'https://app.offdaydating.com/matches/:id' });
assert.ok(!ev.message!.includes('ana@x.co'));
assert.ok(!ev.exception!.values![0].value!.includes('3f2a1b4c'));
assert.deepEqual(Object.keys(ev.contexts!), ['os']);
assert.deepEqual(ev.breadcrumbs, [{ category: 'navigation', type: undefined, data: { from: '/discover', to: '/people/:id' } }]);
assert.equal(scrubBreadcrumb({ category: 'xhr' }), null);

// Settings: errors only, no personal data, no tracing or logs.
assert.equal(SENTRY_BASE.sendDefaultPii, false); assert.equal(SENTRY_BASE.tracesSampleRate, 0); assert.equal(SENTRY_BASE.enableLogs, false);
console.log('sentryPrivacy: all checks passed');
