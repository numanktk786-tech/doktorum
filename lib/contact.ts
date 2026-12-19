import 'server-only';
import { db } from './db';

export const CONTACT_KEYS = ['whatsapp', 'helpline'] as const;
export type ContactKey = (typeof CONTACT_KEYS)[number];

/** Public contact numbers set in Admin → Services and settings, as 03XXXXXXXXX (empty if not set). */
export async function getContact(): Promise<Record<ContactKey, string>> {
  const rows = await db.textSetting.findMany({ where: { key: { in: [...CONTACT_KEYS] } } });
  const out: Record<ContactKey, string> = { whatsapp: '', helpline: '' };
  for (const r of rows) out[r.key as ContactKey] = r.value;
  return out;
}
