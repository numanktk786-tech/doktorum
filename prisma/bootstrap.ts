/**
 * Runs during each Vercel build, after migrations. On a brand-new database it loads the pilot
 * sectors and Saeed International Hospital (services and doctors, all "under review") and lists
 * the hospital as a partner, so the site has its information without anyone running Set up.
 *
 * It runs once: a marker row records that it ran, and later deploys never touch the data again,
 * even if an admin removes or changes things. Nothing here makes a doctor bookable; doctors still
 * need their PM&DC registration checked and to be verified in Admin.
 */
import { PrismaClient } from '@prisma/client';
import { seedBase } from './base';
import { HOSPITAL, importSaeed } from './partners/saeed';

const MARKER = 'auto_setup_done';

export async function bootstrap(db: PrismaClient) {
  if (await db.textSetting.findUnique({ where: { key: MARKER } })) return { ran: false as const };
  await seedBase(db);
  const r = await importSaeed(db);
  if (r.hospitalAdded) await db.hospital.update({ where: { slug: HOSPITAL.slug }, data: { partner: true, partnerSince: new Date() } });
  await db.textSetting.create({ data: { key: MARKER, value: new Date().toISOString() } });
  return { ran: true as const, ...r };
}

async function main() {
  const db = new PrismaClient();
  try {
    const r = await bootstrap(db);
    console.log(r.ran ? `First-time setup: sectors added; hospital ${r.hospitalAdded ? 'added as partner' : 'already present'}; ${r.added} of ${r.total} doctors added (under review).` : 'First-time setup already done; data left as it is.');
  } catch (e) {
    // Never block a deploy over this; Admin → Hospitals → Set up does the same by hand.
    console.error('First-time setup skipped:', e instanceof Error ? e.message : e);
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1]?.endsWith('bootstrap.ts')) main();
