import 'server-only';
import type { ConsultMode, Provider } from '@prisma/client';
import { db } from './db';
import { addDays, pktDateOf, pktInstant, slotsForDate } from './rules';

export const SPECIALTIES = [
  'General physician', 'Paediatrics', 'Gynaecology', 'Cardiology', 'Dermatology', 'Orthopaedics', 'ENT', 'Psychiatry',
  'Gastroenterology', 'Urology', 'General surgery', 'Plastic surgery', 'Rheumatology', 'Diabetes and endocrinology', 'Dentistry',
  'Physiotherapy', 'Clinical psychology', 'Homeopathy'
];

/** A hospital link is shown publicly only once the partnership is switched on. */
const hospitalLink = { select: { name: true, slug: true, partner: true } } as const;

/** Doctors visible to the public: verified with an unexpired registration. */
export async function publicDoctors(f: { q?: string; specialty?: string; area?: string; mode?: ConsultMode; hospital?: string } = {}) {
  return db.provider.findMany({
    where: {
      type: 'DOCTOR',
      verification: 'VERIFIED',
      registrationValidUntil: { gt: new Date() },
      ...(f.q ? { name: { contains: f.q, mode: 'insensitive' as const } } : {}),
      ...(f.specialty ? { specialty: f.specialty } : {}),
      ...(f.area ? { areas: { has: f.area } } : {}),
      ...(f.mode ? { modes: { has: f.mode } } : {}),
      ...(f.hospital ? { hospital: { slug: f.hospital, partner: true } } : {})
    },
    include: { hospital: hospitalLink },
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
export const publicDoctor = (d: Provider & { hospital?: { name: string; slug: string; partner: boolean } | null }) => ({
  hospital: d.hospital?.partner ? { name: d.hospital.name, slug: d.hospital.slug } : null,
  id: d.id, name: d.name, specialty: d.specialty, qualifications: d.qualifications, yearsExperience: d.yearsExperience,
  areas: d.areas, modes: d.modes, feeClinic: d.feeClinic, feeHome: d.feeHome, feeRemote: d.feeRemote, clinicAddress: d.clinicAddress
});
export type PublicDoctor = ReturnType<typeof publicDoctor>;

/** A partner hospital's public page data, or null while the partnership is not switched on. */
export async function partnerHospital(slug: string) {
  const h = await db.hospital.findUnique({ where: { slug }, include: { services: { orderBy: { sortOrder: 'asc' } } } });
  if (!h || !h.partner) return null;
  const now = new Date();
  const providers = await db.provider.findMany({
    where: {
      hospitalId: h.id,
      verification: 'VERIFIED',
      // Licensed professions need an unexpired registration; others are listed once verified.
      OR: [{ type: { in: ['PHYSIOTHERAPIST', 'PSYCHOLOGIST'] } }, { registrationValidUntil: { gt: now } }]
    },
    orderBy: [{ specialty: 'asc' }, { name: 'asc' }]
  });
  // The hospital's own roster, not yet checked by DOKTORUM: shown by name only, call to book.
  // Rejected profiles are never shown; no phone, CNIC or review notes leave the server.
  const listed = await db.provider.findMany({
    where: { hospitalId: h.id, verification: 'UNDER_REVIEW' },
    select: { id: true, name: true, specialty: true, qualifications: true, bio: true, timingsNote: true, sourceUrl: true },
    orderBy: [{ specialty: 'asc' }, { name: 'asc' }]
  });
  return { ...h, providers, listed };
}

export const partnerHospitals = () => db.hospital.findMany({ where: { partner: true }, select: { name: true, slug: true, tagline: true, branches: true }, orderBy: { name: 'asc' } });
