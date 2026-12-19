import 'server-only';
import { db } from './db';

export const CONTACT_KEYS = ['whatsapp', 'helpline'] as const;
export type ContactKey = (typeof CONTACT_KEYS)[number];

/** Used until an admin saves a different number (or clears it) in Settings. */
export const DEFAULT_CONTACT: Record<ContactKey, string> = { whatsapp: '03459804593', helpline: '' };

/** Public contact numbers set in Admin → Services and settings, as 03XXXXXXXXX (empty if cleared). */
export async function getContact(): Promise<Record<ContactKey, string>> {
  const rows = await db.textSetting.findMany({ where: { key: { in: [...CONTACT_KEYS] } } });
  const out: Record<ContactKey, string> = { ...DEFAULT_CONTACT };
  for (const r of rows) out[r.key as ContactKey] = r.value;
  return out;
}
