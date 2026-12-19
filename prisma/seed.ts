/**
 * Seeds reference data. Sample providers, catalogue prices and bookable services are added
 * only with SEED_SAMPLE_DATA=true, so a production database starts with nothing bookable
 * until an administrator confirms staffing, coverage and pricing.
 */
import { PrismaClient, type ConsultMode, type ProviderType } from '@prisma/client';

const db = new PrismaClient();
const AREAS = ['G-11', 'G-10', 'G-9', 'F-11', 'F-10', 'F-8', 'F-7', 'E-11', 'I-8', 'I-10'];

type Doc = { name: string; specialty: string; qualifications: string; yearsExperience: number; areas: string[]; modes: ConsultMode[]; feeClinic?: number; feeHome?: number; feeRemote?: number; clinicAddress?: string; workDays: number[]; startHour: number; endHour: number };
const DOCTORS: Doc[] = [
  { name: 'Dr. Ayesha Malik', specialty: 'General physician', qualifications: 'MBBS, FCPS (Medicine)', yearsExperience: 12, areas: ['G-11', 'G-10', 'G-9', 'F-11'], modes: ['CLINIC', 'HOME', 'REMOTE'], feeClinic: 2000, feeHome: 3500, feeRemote: 1500, clinicAddress: 'G-11 Markaz clinic', workDays: [1, 2, 3, 4, 5, 6], startHour: 17, endHour: 21 },
  { name: 'Dr. Hamza Qureshi', specialty: 'Paediatrics', qualifications: 'MBBS, FCPS (Paediatrics)', yearsExperience: 9, areas: ['F-10', 'F-11', 'F-8', 'E-11'], modes: ['CLINIC', 'HOME'], feeClinic: 2500, feeHome: 4000, clinicAddress: 'F-10 Markaz clinic', workDays: [1, 3, 5, 6], startHour: 10, endHour: 14 },
  { name: 'Dr. Sana Iqbal', specialty: 'Gynaecology', qualifications: 'MBBS, MCPS, FCPS (Obs & Gynae)', yearsExperience: 15, areas: ['G-11', 'G-10', 'I-8'], modes: ['CLINIC', 'REMOTE'], feeClinic: 3000, feeRemote: 2000, clinicAddress: 'G-11 Markaz clinic', workDays: [2, 4, 6], startHour: 16, endHour: 20 },
  { name: 'Dr. Bilal Ahmed', specialty: 'Cardiology', qualifications: 'MBBS, FCPS (Cardiology)', yearsExperience: 18, areas: ['F-7', 'F-8', 'E-11', 'F-10'], modes: ['CLINIC', 'REMOTE'], feeClinic: 4000, feeRemote: 2500, clinicAddress: 'F-8 Markaz clinic', workDays: [1, 2, 3, 4], startHour: 18, endHour: 21 },
  { name: 'Dr. Mehwish Raza', specialty: 'Dermatology', qualifications: 'MBBS, FCPS (Dermatology)', yearsExperience: 7, areas: ['F-11', 'E-11', 'G-11'], modes: ['CLINIC', 'REMOTE'], feeClinic: 2500, feeRemote: 1800, clinicAddress: 'E-11 clinic', workDays: [1, 2, 4, 5], startHour: 15, endHour: 19 },
  { name: 'Dr. Usman Tariq', specialty: 'Orthopaedics', qualifications: 'MBBS, FCPS (Orthopaedics)', yearsExperience: 11, areas: ['I-8', 'I-10', 'G-9'], modes: ['CLINIC', 'HOME'], feeClinic: 3000, feeHome: 5000, clinicAddress: 'I-8 Markaz clinic', workDays: [1, 3, 5], startHour: 17, endHour: 20 },
  { name: 'Dr. Farah Siddiqui', specialty: 'General physician', qualifications: 'MBBS, MRCGP', yearsExperience: 6, areas: ['I-8', 'I-10', 'G-9', 'G-10'], modes: ['HOME', 'REMOTE'], feeHome: 3000, feeRemote: 1200, workDays: [0, 1, 2, 3, 4, 5, 6], startHour: 9, endHour: 13 },
  { name: 'Dr. Imran Javed', specialty: 'ENT', qualifications: 'MBBS, FCPS (ENT)', yearsExperience: 14, areas: ['G-11', 'F-11', 'F-10'], modes: ['CLINIC'], feeClinic: 2800, clinicAddress: 'F-11 Markaz clinic', workDays: [2, 3, 5, 6], startHour: 16, endHour: 20 }
];
const STAFF: [string, ProviderType][] = [['Rabia Khan', 'NURSE'], ['Adeel Mirza', 'NURSE'], ['Shazia Noor', 'LHV'], ['Kamran Shah', 'PHLEBOTOMIST'], ['Nida Faisal', 'PHLEBOTOMIST']];
const NURSING = [
  ['Injection or IV drip at home', 1500, 'Prescription required. The nurse brings sterile supplies; the patient supplies the medicine.'],
  ['Wound dressing', 1800, 'Includes dressing materials for one change.'],
  ['Post-operative care visit', 2500, 'Vitals, wound check and care notes shared with your doctor.'],
  ['Catheter care', 2200, 'Insertion or change by a qualified nurse, with consent.'],
  ['Elderly care, 12-hour shift', 6500, 'Caregiver support with personal care and medication reminders.'],
  ['Vital signs monitoring', 1200, 'Blood pressure, sugar, temperature and oxygen, recorded in your account.']
] as const;
const TESTS = [
  ['Complete blood count (CBC)', 1200, 'No fasting needed.', false],
  ['Lipid profile', 2500, 'Fast for 10–12 hours; water is fine.', true],
  ['HbA1c', 2200, 'No fasting needed.', false],
  ['Fasting blood sugar', 400, 'Fast for 8–10 hours; water is fine.', true],
  ['Liver function tests (LFT)', 2000, 'Fasting for 8 hours is preferred.', true],
  ['Renal function tests (RFT)', 1800, 'No fasting needed.', false],
  ['Thyroid (TSH)', 1900, 'Give the sample before your thyroid medicine.', false],
  ['Vitamin D', 3500, 'No fasting needed.', false],
  ['Urine routine examination', 600, 'First morning sample preferred; container provided.', false]
] as const;

async function main() {
  for (const code of AREAS) await db.area.upsert({ where: { code }, update: {}, create: { code } });
  for (const kind of ['DOCTOR', 'NURSING', 'LAB'] as const) await db.serviceSetting.upsert({ where: { kind }, update: {}, create: { kind, bookable: false } });

  if (process.env.SEED_SAMPLE_DATA !== 'true') {
    console.log('Seeded areas and service switches (all services off). Set SEED_SAMPLE_DATA=true for sample providers and prices.');
    return;
  }
  if ((await db.provider.count()) === 0) {
    const valid = new Date(Date.UTC(new Date().getUTCFullYear() + 2, 11, 31));
    for (const [i, d] of DOCTORS.entries()) {
      await db.provider.create({ data: { ...d, type: 'DOCTOR', phone: `0300000${String(1000 + i)}`, registrationNo: `SAMPLE-${10000 + i}-P`, registrationValidUntil: valid, verification: 'VERIFIED', verifiedAt: new Date(), verifiedBy: 'Seed data' } });
    }
    for (const [i, [name, type]] of STAFF.entries()) {
      await db.provider.create({ data: { name, type, phone: `0300000${2000 + i}`, qualifications: type === 'PHLEBOTOMIST' ? 'Certificate in phlebotomy' : 'BSc Nursing', registrationNo: type === 'PHLEBOTOMIST' ? null : `SAMPLE-PNC-${i}`, registrationValidUntil: valid, verification: 'VERIFIED', verifiedAt: new Date(), verifiedBy: 'Seed data', areas: AREAS, modes: ['HOME'], workDays: [0, 1, 2, 3, 4, 5, 6], startHour: 8, endHour: 18 } });
    }
  }
  if ((await db.catalogItem.count()) === 0) {
    for (const [i, [name, price, description]] of NURSING.entries()) await db.catalogItem.create({ data: { kind: 'NURSING', name, price, description, sortOrder: i } });
    for (const [i, [name, price, description, needsFast]] of TESTS.entries()) await db.catalogItem.create({ data: { kind: 'LAB', name, price, description, needsFast, sortOrder: i } });
  }
  await db.serviceSetting.updateMany({ data: { bookable: true, updatedBy: 'Seed data' } });
  console.log('Seeded sample providers, catalogue and bookable services.');
}

main().finally(() => db.$disconnect());
