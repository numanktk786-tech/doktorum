import 'server-only';
import { notFound } from 'next/navigation';
import type { Role } from '@prisma/client';
import { requireUser } from '@/lib/auth';

export async function pageRole(roles: Role[], path: string) {
  const u = await requireUser(path);
  if (!roles.includes(u.role)) notFound();
  return u;
}
