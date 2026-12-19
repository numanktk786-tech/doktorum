import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmationMessage } from '../lib/whatsapp';
import { pktInstant } from '../lib/rules';

test('WhatsApp confirmation for a home visit includes ref, time, address and total', () => {
  const m = confirmationMessage({
    number: 42, kind: 'DOCTOR', mode: 'HOME', patientName: 'Sara Ahmed', startsAt: pktInstant('2026-12-21', 17), windowEnd: null,
    area: 'F-11', address: 'House 12, Street 34', total: 4300, payMethod: 'CASH', provider: { name: 'Dr. Ayesha Malik', clinicAddress: null }
  });
  assert.match(m, /DK-000042 is confirmed/);
  assert.match(m, /Home visit with Dr\. Ayesha Malik/);
  assert.match(m, /Mon 21 Dec at 5:00 pm/);
  assert.match(m, /Address: House 12, Street 34, F-11/);
  assert.match(m, /Total: Rs 4,300 \(Cash/);
});

test('WhatsApp confirmation for a lab visit lists tests and the arrival window', () => {
  const m = confirmationMessage({
    number: 7, kind: 'LAB', mode: null, patientName: 'Ali', startsAt: pktInstant('2026-12-22', 8), windowEnd: pktInstant('2026-12-22', 10),
    area: 'G-11', address: 'Flat 3', total: 3000, payMethod: 'JAZZCASH', lines: [{ label: 'Lipid profile' }, { label: 'Home sample collection fee' }]
  });
  assert.match(m, /Lipid profile, Home sample collection fee/);
  assert.match(m, /arrival between 8:00 am–10:00 am/);
});
