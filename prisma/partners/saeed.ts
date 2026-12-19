/**
 * Saeed International Hospital, Islamabad: hospital profile and doctor roster as published on
 * https://saeedhospital.com (doctors page and individual profiles, read December 2026).
 *
 * The site does not publish PM&DC numbers or (for most doctors) fees and clinic timings, so
 * every doctor is imported UNDER_REVIEW and stays hidden until an admin enters those details,
 * checks the registration and verifies them. The hospital page, badge and filter stay hidden
 * until an admin switches the partnership on in Admin → Hospitals.
 *
 * Run: npm run db:import:saeed   (safe to re-run: existing records are not overwritten)
 */
import { PrismaClient, type ProviderType } from '@prisma/client';

const SITE = 'https://saeedhospital.com';
const HOSPITAL_PHONE = '03311110675';
const ADDRESS = 'Saeed International Hospital, G-8 Markaz, Islamabad';

export const HOSPITAL = {
  slug: 'saeed-international-hospital',
  name: 'Saeed International Hospital',
  tagline: 'Quality with Economy',
  about:
    'A private hospital in Islamabad founded by Dr. Noaman Saeed Khattak to give patients specialist care at modest cost. ' +
    'It runs specialist clinics, radiology, a laboratory, a pharmacy and an ambulance service from its G-8 and G-11 Markaz branches, and is open 24 hours.',
  phone: HOSPITAL_PHONE,
  appointmentPhone: '0518151800',
  email: 'info@saeedhospital.com',
  website: SITE,
  hours: 'Open 24 hours, 7 days. Clinic times vary by doctor.',
  branches: ['G-8 Markaz: 12-D Plaza, General Apartments, Islamabad', 'G-11 Markaz: near Save Mart, Islamabad']
};

export const SERVICES: [string, string][] = [
  ['Specialist clinics', 'Consultants in medicine, surgery, children’s health, heart, digestive and liver disease, urology, orthopaedics, ENT and more.'],
  ['Radiology', 'On-site imaging for diagnosis.'],
  ['Medical laboratory', 'Diagnostic tests processed on site.'],
  ['Pharmacy', 'On-site pharmacy with pharmacists available for advice on medicines.'],
  ['Ambulance', 'Equipped emergency ambulance with trained staff, available 24 hours.'],
  ['Dental care', 'Fillings, crowns and bridges, artificial teeth and cosmetic dentistry.'],
  ['Physiotherapy', 'Rehabilitation and pain management.'],
  ['Homeopathy', 'Homeopathic consultations.'],
  ['Parking and access', 'Free parking, wheelchair-accessible entrances and restrooms.']
];

type Entry = {
  name: string;
  type?: ProviderType;
  specialty: string;
  qualifications: string;
  years: number;
  bio: string;
  path: string;
  /** Only where the hospital's own page gives it. */
  feeClinic?: number;
  schedule?: { days: number[]; start: number; end: number; note: string };
};

// Weekdays: 0 = Sunday … 6 = Saturday.
export const DOCTORS: Entry[] = [
  { name: 'Dr. Muhammad Noaman Saeed Khattak', type: 'HOMEOPATH', specialty: 'Homeopathy', qualifications: 'PhD (Biotechnology), DHMS', years: 1, bio: 'Homeopath and founder of the hospital. Sees patients with liver, kidney and joint problems.', path: '/dr-muhammad-noaman-saeed/', schedule: { days: [1, 2, 3, 4, 5, 6], start: 14, end: 20, note: 'Monday to Saturday, 2:00 pm – 8:00 pm' } },
  { name: 'Dr. Ali Shahbaz', specialty: 'Dentistry', qualifications: 'BDS, RDS', years: 3, bio: 'Dentist offering fillings, crowns and bridges, artificial teeth and cosmetic dentistry.', path: '/dr-ali-shahbaz/', schedule: { days: [1, 2, 3, 4, 5], start: 9, end: 15, note: 'Monday to Friday, 9:00 am – 3:00 pm' } },
  { name: 'Dr. Noor Ul Saba', type: 'PHYSIOTHERAPIST', specialty: 'Physiotherapy', qualifications: 'DPT (Baqai Medical College)', years: 6, bio: 'Physiotherapist for rehabilitation, mobility and pain relief; trained at CMH.', path: '/dr-noor-ul-saba/', feeClinic: 2000, schedule: { days: [1, 2, 3, 4, 5], start: 16, end: 20, note: 'Monday to Friday, 4:00 pm – 8:00 pm' } },
  { name: 'Dr. Sareer Ahmad', specialty: 'General physician', qualifications: 'MBBS', years: 0, bio: 'Family physician.', path: '/doctors/' },
  { name: 'Dr. M. Ghafoor Khan', specialty: 'Urology', qualifications: 'MBBS (KMU), FRCS (Ireland), Diploma in Urology (London), FEBU', years: 35, bio: 'Assistant professor of urology: kidney stones, prostate and urological surgery.', path: '/dr-m-ghafoor-khan-urologist/' },
  { name: 'Dr. Malik Qaiser', specialty: 'Paediatrics', qualifications: 'MBBS, MCPS, DCH, NNR (Turkey), Diploma in Infectious Diseases', years: 12, bio: 'Child specialist and neonatologist: newborn care, vaccination, asthma and allergy.', path: '/dr-malik-qaiser-child-specialist/' },
  { name: 'Dr. Ayesha Nazir', specialty: 'General physician', qualifications: 'MBBS, MS (Obs & Gynae), Sir Ganga Ram Hospital', years: 10, bio: 'General physician with a focus on women’s health, diabetes, blood pressure and preventive check-ups.', path: '/dr-ayesha-nazir-general-physician/' },
  { name: 'Dr. Arif Kaleem', specialty: 'Orthopaedics', qualifications: 'MBBS, FCPS (Orthopaedic Surgery), Fellowship in Arthroplasty', years: 15, bio: 'Assistant professor; orthopaedic, trauma and sports surgeon: joint replacement, knee arthroscopy and fractures.', path: '/dr-arif-kaleem-orthopaedic-trauma-sports-surgeon/' },
  { name: 'Dr. Inayat Ullah Khan', specialty: 'Paediatrics', qualifications: 'MBBS, DCH (PIMS), MCPS (Paediatrics), MPH', years: 20, bio: 'Child specialist and neonatologist: newborn care, vaccination, asthma and allergy.', path: '/dr-inayat-ullah-khan-child-specialist-and-neonatologist' },
  { name: 'Dr. Muhammad Mansor', specialty: 'Gastroenterology', qualifications: 'MBBS, MRCP (UK), MRCP Gastroenterology (UK), FRCP (UK), Liver Transplant Fellowship (Leeds)', years: 25, bio: 'Gastroenterologist, hepatologist and endoscopist for digestive and liver disease.', path: '/dr-muhammad-mansor-gastroenterologist-hepatologist-and-endoscopist/' },
  { name: 'Dr. Iftikhar Ahmed', specialty: 'General surgery', qualifications: 'MBBS, FCPS (Surgery)', years: 15, bio: 'General and laparoscopic surgeon: abdominal surgery, appendix and hernia.', path: '/dr-iftikhar-ahmed-general-and-laparoscopic-surgeon/' },
  { name: 'Dr. Wasiq Zafar Abbasi', specialty: 'Diabetes and endocrinology', qualifications: 'MBBS, FCPS (Medicine), Diploma in Diabetes (UK)', years: 15, bio: 'Diabetologist and medical specialist: diabetes, hormones and thyroid.', path: '/dr-wasiq-zafar-abbasi-diabetologist-and-medical-specialist/' },
  { name: 'Dr. Niaz M. Bakhtair', specialty: 'Gastroenterology', qualifications: 'MBBS, MCPS, FCPS (Gastroenterology)', years: 15, bio: 'Gastroenterologist, hepatologist and GI endoscopist.', path: '/dr-niaz-m-bakhtair-gastroenterologist-hepatologist-and-endoscopist/' },
  { name: 'Prof. Dr. Anjum Ilahi', specialty: 'Cardiology', qualifications: 'MBBS, MRCP, FRCP, SCE in Geriatric Medicine (UK), Diploma in Echocardiography', years: 13, bio: 'Cardiologist: angiography, heart rhythm problems and heart attack care.', path: '/dr-anjum-ilahi-cardiologist/' },
  { name: 'Dr. Jamshed Khattak', specialty: 'General surgery', qualifications: 'MBBS, FCPS (General Surgery)', years: 20, bio: 'General and laparoscopic surgeon.', path: '/dr-jamshed-khattak-general-and-laparoscopic-surgeon/' },
  { name: 'Dr. Nabeel Akhtar Bhatti', specialty: 'General physician', qualifications: 'MBBS, RMP, FCPS', years: 12, bio: 'Family physician, andrologist and sexologist.', path: '/dr-nabeel-akhtar-bhatti-family-physician-andrologist-and-sexologist/' },
  { name: 'Dr. Sohail Rehman', specialty: 'Orthopaedics', qualifications: 'MBBS, FCPS (Orthopaedics & Trauma), Fellowship in Paediatric Orthopaedics', years: 12, bio: 'Orthopaedic, trauma and sports surgeon, including children’s orthopaedics.', path: '/dr-sohail-rehman-orthopaedic-trauma-sports-surgeon/' },
  { name: 'Dr. Zia Ullah Ehsan Kakar', specialty: 'Rheumatology', qualifications: 'MBBS, FCPS (Medicine), FCPS-II (Rheumatology)', years: 15, bio: 'Assistant professor; rheumatologist and medical specialist: arthritis, fibromyalgia, diabetes.', path: '/dr-zia-ullah-ehsan-kakar-rheumatologist-and-medical-specialist/' },
  { name: 'Dr. Farhan Ahmed', specialty: 'ENT', qualifications: 'MBBS, MS (ENT)', years: 13, bio: 'Assistant professor; ENT specialist and surgeon: sinus, tonsils, ear and allergy.', path: '/dr-farhan-ahmed-ent-specialist-and-surgeon-at-saeed-international-hospital/' },
  { name: 'Dr. Naeem Ullah', specialty: 'Urology', qualifications: 'MBBS, FCPS (Urology)', years: 15, bio: 'Urologist and sexologist, including reconstructive urology.', path: '/dr-naeem-ullah-urologist-and-sexologist/' },
  { name: 'Dr. Shah Hamayun', specialty: 'Cardiology', qualifications: 'MBBS, MCPS (Medicine), FCPS (Cardiology), Fellowship in Interventional Cardiology', years: 10, bio: 'Cardiologist: blood pressure, chest pain, heart failure and angioplasty. Senior registrar, PIMS.', path: '/dr-shah-hamayun-cardiologist' },
  { name: 'Dr. Ubaid Ur Rahman', specialty: 'Urology', qualifications: 'MBBS, MS (Urology), Fellowship in Kidney Transplantation', years: 15, bio: 'Urologist and kidney transplant surgeon: stones, prostate and andrology.', path: '/dr-ubaid-ur-rahman-urologist-and-kidney-transplant-surgeon/' },
  { name: 'Dr. Rashid Aslam', specialty: 'General surgery', qualifications: 'MBBS, FCPS', years: 0, bio: 'General and laparoscopic surgeon.', path: '/dr-rashid-aslam-general-surgeon/' },
  { name: 'Dr. Mudassir Mahboob', specialty: 'Plastic surgery', qualifications: 'MBBS, FCPS (Plastic Surgery)', years: 15, bio: 'Plastic surgeon and hair transplant specialist: reconstructive and aesthetic surgery.', path: '/dr-mudassir-mahboob-plastic-surgeon-hair-transplant-specialist/' },
  { name: 'Mr. Shahid Hussain Awan', type: 'PSYCHOLOGIST', specialty: 'Clinical psychology', qualifications: 'MPhil, PGD (Clinical Psychology), MSc', years: 9, bio: 'Psychologist: CBT, depression, anxiety, anger management and career counselling.', path: '/mr-shahid-hussain-awan-psychologist/' },
  { name: 'Dr. Ismail Younis', specialty: 'ENT', qualifications: 'MBBS, MCPS', years: 12, bio: 'ENT specialist and surgeon.', path: '/dr-ismail-younis-ent-specialist-and-surgeon/' }
];

/** Adds the hospital and any of its doctors not already present. Never overwrites edits. */
export async function importSaeed(db: PrismaClient) {
  const existing = await db.hospital.findUnique({ where: { slug: HOSPITAL.slug } });
  const hospital = existing ?? (await db.hospital.create({ data: { ...HOSPITAL, services: { create: SERVICES.map(([name, description], i) => ({ name, description, sortOrder: i })) } } }));
  let added = 0;
  for (const d of DOCTORS) {
    if (await db.provider.findFirst({ where: { hospitalId: hospital.id, name: d.name } })) continue;
    await db.provider.create({
      data: {
        hospitalId: hospital.id,
        type: d.type ?? 'DOCTOR',
        name: d.name,
        phone: HOSPITAL_PHONE,
        specialty: d.specialty,
        qualifications: d.qualifications,
        yearsExperience: d.years,
        bio: d.bio,
        sourceUrl: SITE + d.path,
        clinicAddress: ADDRESS,
        modes: ['CLINIC'],
        areas: [],
        feeClinic: d.feeClinic ?? null,
        workDays: d.schedule?.days ?? [],
        startHour: d.schedule?.start ?? 17,
        endHour: d.schedule?.end ?? 21,
        timingsNote: d.schedule?.note ?? null,
        verification: 'UNDER_REVIEW',
        reviewNote: 'Imported from the hospital website. Add PM&DC (or council) number, fee and timings, then verify.'
      }
    });
    added++;
  }
  return { hospitalAdded: !existing, added, total: DOCTORS.length };
}

async function main() {
  const db = new PrismaClient();
  try {
    const r = await importSaeed(db);
    console.log(`${r.hospitalAdded ? 'Hospital added' : 'Hospital already present'}; ${r.added} of ${r.total} doctors added (under review).`);
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1]?.endsWith('saeed.ts')) main();
