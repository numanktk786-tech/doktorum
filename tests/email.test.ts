import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidEmail, normaliseEmail } from '../lib/email';

test('email addresses are stored in lower case without spaces', () => {
  assert.equal(normaliseEmail('  Sara.Ahmed@Gmail.COM '), 'sara.ahmed@gmail.com');
});

test('only plausible email addresses are accepted', () => {
  for (const ok of ['a@b.co', 'dr.noaman+clinic@gmail.com']) assert.ok(isValidEmail(ok), ok);
  for (const bad of ['', 'not-an-email', 'a@b', 'a @b.com', '@gmail.com', 'a@b.c']) assert.ok(!isValidEmail(bad), bad);
});
