import 'server-only';
import { db } from './db';
import type { CurrentUser } from './auth';

/**
 * The verified provider profile linked to a logged-in user's mobile number.
 * A number shared by several profiles (for example a hospital helpline) is refused,
 * so one login can never see another clinician's patients.
 */
export async function myProvider(user: CurrentUser | null) {
  if (!user) return { state: 'none' as const };
  const list = await db.provider.findMany({ where: { phone: user.phone, verification: 'VERIFIED' }, take: 2 });
  if (list.length === 0) return { state: 'none' as const };
  if (list.length > 1) return { state: 'shared' as const };
  return { state: 'ok' as const, provider: list[0] };
}
