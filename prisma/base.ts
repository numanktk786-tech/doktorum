import type { PrismaClient } from '@prisma/client';

/** Pilot sectors from the SRS. */
export const AREAS = ['G-11', 'G-10', 'G-9', 'F-11', 'F-10', 'F-8', 'F-7', 'E-11', 'I-8', 'I-10'];

/** Reference data every installation needs: pilot sectors and service switches (all off). Safe to re-run. */
export async function seedBase(db: PrismaClient) {
  for (const code of AREAS) await db.area.upsert({ where: { code }, update: {}, create: { code } });
  for (const kind of ['DOCTOR', 'NURSING', 'LAB'] as const) await db.serviceSetting.upsert({ where: { kind }, update: {}, create: { kind, bookable: false } });
}
