import { db } from './db';

/** Defaults used until an administrator stores a different value. Amounts are PKR. */
export const DEFAULTS = {
  homeSurcharge: 800,
  collectionFee: 500,
  cancelFreeHours: 4,
  cancelLatePercent: 30,
  bookingDaysAhead: 14
} as const;
export type SettingKey = keyof typeof DEFAULTS;

export async function getSettings(): Promise<Record<SettingKey, number>> {
  const rows = await db.setting.findMany();
  const out: Record<string, number> = { ...DEFAULTS };
  for (const r of rows) if (r.key in DEFAULTS) out[r.key] = r.value;
  return out as Record<SettingKey, number>;
}

export async function bookableKinds() {
  const rows = await db.serviceSetting.findMany();
  return { DOCTOR: false, NURSING: false, LAB: false, ...Object.fromEntries(rows.map(r => [r.kind, r.bookable])) } as Record<'DOCTOR' | 'NURSING' | 'LAB', boolean>;
}
