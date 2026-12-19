import 'server-only';
import type { ConsultMode, Provider } from '@prisma/client';
import { db } from './db';
import { addDays, pktDateOf, pktInstant, slotsForDate } from './rules';

export const SPECIALTIES = ['General physician', 'Paediatrics', 'Gynaecology', 'Cardiology', 'Dermatology', 'Orthopaedics', 'ENT', 'Psychiatry', 'Physiotherapy'];

/** Doctors visible to the public: verified with an unexpired registration. */
export async function publicDoctors(f: { q?: string; specialty?: string; area?: string; mode?: ConsultMode } = {}) {
  return db.provider.findMany({
    where: {
      type: 'DOCTOR',
      verification: 'VERIFIED',
      registrationValidUntil: { gt: new Date() },
      ...(f.q ? { name: { contains: f.q, mode: 'insensitive' as const } } : {}),
      ...(f.specialty ? { specialty: f.specialty } : {}),
      ...(f.area ? { areas: { has: f.area } } : {}),
      ...(f.mode ? { modes: { has: f.mode } } : {})
    },
    orderBy: { name: 'asc' }
  });
}

/** First open slot per doctor within `days` days, keyed by provider id. */
export async function nextFreeSlots(doctors: Provider[], days: number) {
  const now = new Date();
  const today = pktDateOf(now);
  const claims = await db.slotClaim.findMany({
    where: { providerId: { in: doctors.map(d => d.id) }, startsAt: { gte: now, lt: pktInstant(addDays(today, days + 1), 0) } },
    select: { providerId: true, startsAt: true }
  });
  const out = new Map<string, Date | null>();
  for (const d of doctors) {
    const taken = new Set(claims.filter(c => c.providerId === d.id).map(c => c.startsAt.getTime()));
    let found: Date | null = null;
    for (let i = 0; i <= days && !found; i++) found = slotsForDate(d, addDays(today, i), now, taken).find(s => !s.taken)?.startsAt ?? null;
    out.set(d.id, found);
  }
  return out;
}

/** Public fields only; never send CNIC, phone or review notes to the browser. */
export const publicDoctor = (d: Provider) => ({
  id: d.id, name: d.name, specialty: d.specialty, qualifications: d.qualifications, yearsExperience: d.yearsExperience,
  areas: d.areas, modes: d.modes, feeClinic: d.feeClinic, feeHome: d.feeHome, feeRemote: d.feeRemote, clinicAddress: d.clinicAddress
});
export type PublicDoctor = ReturnType<typeof publicDoctor>;
