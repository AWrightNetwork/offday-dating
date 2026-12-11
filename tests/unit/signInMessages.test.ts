import assert from 'node:assert/strict';
import { signInErrorMessage, cleanCode, sendErrorMessage } from '../../lib/signInMessages.ts';

assert.match(signInErrorMessage('browser')!, /different browser/);
assert.match(signInErrorMessage('expired')!, /expired/);
assert.match(signInErrorMessage('link')!, /new one/);
assert.equal(signInErrorMessage(null), null);
assert.equal(signInErrorMessage('<script>'), null, 'unknown codes show nothing');

assert.equal(cleanCode('123 456'), '123456');
assert.equal(cleanCode(' 12345678 '), '12345678');
assert.equal(cleanCode('12345'), null);
assert.equal(cleanCode('123456789'), null);
assert.equal(cleanCode('abc'), null);
assert.match(sendErrorMessage('Signups not allowed for otp'), /waitlist/);
assert.equal(sendErrorMessage('Email rate limit exceeded'), 'Email rate limit exceeded');
assert.match(sendErrorMessage(undefined), /Try again/);
console.log('signInMessages: all checks passed');
