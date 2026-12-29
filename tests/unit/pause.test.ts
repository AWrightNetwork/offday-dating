// Emergency pause words and readings (29 Dec 2026), shared by web, app and the push sender.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAUSED_ACTION, isPausedError, pauseBanner, pushHeldByPause, readPauseState } from '../../lib/pause';
import { limitMessage } from '../../lib/errors';

test('banner: the definition’s words, with the admin’s message in the middle', () => {
  assert.equal(pauseBanner(null), 'Off Day is paused for a moment. Your matches, messages and plans are safe. You can still report, block and manage your account.');
  assert.equal(pauseBanner('  We are checking some new profiles.  '), 'Off Day is paused for a moment. We are checking some new profiles. You can still report, block and manage your account.');
  assert.equal(pauseBanner('   '), pauseBanner(null));
});

test('a refusal from the database is recognised from a function (hint) or a direct write (message)', () => {
  const db = 'Off Day is paused for a moment. You can still report, block and manage your account.';
  assert.equal(isPausedError({ message: db, hint: 'paused' }), true);
  assert.equal(isPausedError({ message: db }), true);
  assert.equal(isPausedError({ message: 'new row violates row-level security policy' }), false);
  assert.equal(isPausedError(null), false);
  assert.equal(limitMessage({ message: db, hint: 'paused' }), PAUSED_ACTION);
  assert.equal(limitMessage({ message: "rate_limited: You're sending messages very fast." }), "You're sending messages very fast.");
});

test('state: not paused unless the database says so (also before the database change is live)', () => {
  assert.deepEqual(readPauseState([{ paused: true, member_message: 'Back soon.' }], null), { paused: true, memberMessage: 'Back soon.' });
  assert.deepEqual(readPauseState([{ paused: false, member_message: null }], null), { paused: false, memberMessage: null });
  assert.deepEqual(readPauseState(null, { message: 'Could not find the function public.app_pause_state' }), { paused: false, memberMessage: null });
  assert.deepEqual(readPauseState([], null), { paused: false, memberMessage: null });
  assert.deepEqual(readPauseState([{ paused: 'yes' }], null), { paused: false, memberMessage: null });
});

test('pushes: member notifications are held while paused; admin alerts and urgent reports are not', () => {
  const on = { paused: true, memberMessage: null }, off = { paused: false, memberMessage: null };
  for (const k of ['match', 'message', 'plan', 'crossroad', 'checkin', 'approved', 'verified']) {
    assert.equal(pushHeldByPause(k, on), true, k); assert.equal(pushHeldByPause(k, off), false, k);
  }
  assert.equal(pushHeldByPause('admin_alert', on), false);
  assert.equal(pushHeldByPause('urgent_report', on), false);
});
