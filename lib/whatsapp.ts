import { fmtDate, fmtTime, fmtWindow, MODE_LABEL, PAY_LABEL, rs, bookingRef, type Mode } from './rules';

type B = {
  number: number; kind: string; mode: string | null; patientName: string; startsAt: Date; windowEnd: Date | null;
  area: string | null; address: string | null; total: number; payMethod: string;
  provider?: { name: string; clinicAddress: string | null } | null; lines?: { label: string }[];
};

/** Ready-to-send booking confirmation an operator can send from their own WhatsApp. */
export function confirmationMessage(b: B) {
  const service = b.kind === 'DOCTOR'
    ? `${b.mode ? MODE_LABEL[b.mode as Mode] : 'Consultation'} with ${b.provider?.name ?? 'your doctor'}`
    : (b.lines ?? []).map(l => l.label).join(', ') || (b.kind === 'LAB' ? 'Home sample collection' : 'Home nursing');
  const when = b.windowEnd ? `${fmtDate(b.startsAt)}, arrival between ${fmtWindow(b.startsAt, b.windowEnd)}` : `${fmtDate(b.startsAt)} at ${fmtTime(b.startsAt)}`;
  const where = b.mode === 'CLINIC' && b.provider?.clinicAddress ? `Place: ${b.provider.clinicAddress}`
    : b.mode === 'REMOTE' ? 'The doctor will call you on this number.'
    : b.address ? `Address: ${b.address}${b.area ? `, ${b.area}` : ''}` : '';
  return [
    `Assalam o Alaikum ${b.patientName}.`,
    `Your DOKTORUM booking ${bookingRef(b.number)} is confirmed.`,
    service,
    when,
    where,
    `Total: ${rs(b.total)} (${PAY_LABEL[b.payMethod as keyof typeof PAY_LABEL] ?? b.payMethod}).`,
    'Reply here if you need to change anything.'
  ].filter(Boolean).join('\n');
}
