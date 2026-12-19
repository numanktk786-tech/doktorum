import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOCTORS, HOSPITAL, SERVICES } from '../prisma/partners/saeed';

test('Saeed International Hospital import data is well formed', () => {
  assert.equal(DOCTORS.length, 26);
  assert.equal(new Set(DOCTORS.map(d => d.name)).size, DOCTORS.length, 'no duplicate doctors');
  for (const d of DOCTORS) {
    assert.ok(d.specialty && d.qualifications, `${d.name} has specialty and qualifications`);
    assert.ok(d.path.startsWith('/'), `${d.name} has a source page`);
    if (d.schedule) {
      assert.ok(d.schedule.days.every(n => n >= 0 && n <= 6));
      assert.ok(d.schedule.end > d.schedule.start);
    }
  }
  assert.match(HOSPITAL.slug, /^[a-z0-9-]+$/);
  assert.ok(SERVICES.length > 0);
});
