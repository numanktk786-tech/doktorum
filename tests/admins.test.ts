import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminList } from '../lib/admins';

test('admin numbers match however they were typed in Vercel', () => {
  assert.deepEqual(adminList('ADMIN_PHONES', '"03459804593"'), ['03459804593']);
  assert.deepEqual(adminList('ADMIN_PHONES', '+923459804593, 0345 9804593;923348688933'), ['03459804593', '03459804593', '03348688933']);
  assert.deepEqual(adminList('ADMIN_PHONES', '0334-8688933'), ['03348688933']);
  assert.deepEqual(adminList('ADMIN_PHONES', ''), []);
});

test('admin emails match in any letter case, with any separator', () => {
  assert.deepEqual(adminList('ADMIN_EMAILS', ' "Dr.Noaman@Gmail.com" ; boss@x.pk  other@y.com'), ['dr.noaman@gmail.com', 'boss@x.pk', 'other@y.com']);
});
