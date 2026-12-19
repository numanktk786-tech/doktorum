import 'server-only';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Role } from '@prisma/client';
import { db } from './db';
import { sendSms } from './sms';

const COOKIE = 'dk_session';
const SESSION_DAYS = 30;
const OTP_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_HOUR = 5;

export type CurrentUser = { id: string; phone: string; name: string | null; role: Role };

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s === 'change-me') throw new Error('AUTH_SECRET must be set to a long random value');
  return s;
}
const hash = (value: string) => createHash('sha256').update(`${secret()}:${value}`).digest('hex');

export async function requestOtp(phone: string): Promise<{ devCode?: string }> {
  const recent = await db.otpCode.count({ where: { phone, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= OTP_MAX_PER_HOUR) throw new Error('Too many codes requested. Please try again in an hour.');
  const code = String(randomInt(100000, 1000000));
  await db.otpCode.create({ data: { phone, codeHash: hash(`${phone}:${code}`), expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000) } });
  try {
    await sendSms(phone, `Your DOKTORUM code is ${code}. It expires in ${OTP_MINUTES} minutes. Do not share it.`);
  } catch (e) {
    console.error('Login code SMS failed', e);
    throw new Error('We could not send the code just now. Check the number and try again in a minute.');
  }
  return process.env.OTP_DEV_ECHO === 'true' && process.env.NODE_ENV !== 'production' ? { devCode: code } : {};
}

export async function verifyOtp(phone: string, code: string, name: string): Promise<CurrentUser> {
  const otp = await db.otpCode.findFirst({
    where: { phone, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' }
  });
  if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) throw new Error('That code has expired. Request a new one.');
  const a = Buffer.from(otp.codeHash, 'hex');
  const b = Buffer.from(hash(`${phone}:${code}`), 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw new Error('That code is not correct.');
  }
  await db.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });

  const admins = (process.env.ADMIN_PHONES || '').split(',').map(s => s.trim()).filter(Boolean);
  const existing = await db.user.findUnique({ where: { phone } });
  const user = existing
    ? await db.user.update({ where: { phone }, data: { name: name || existing.name, ...(admins.includes(phone) ? { role: 'ADMIN' } : {}) } })
    : await db.user.create({
        data: {
          phone,
          name: name || null,
          role: admins.includes(phone) ? 'ADMIN' : 'PATIENT',
          consents: { create: [{ type: 'SMS_UPDATES', granted: true }] }
        }
      });

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.session.create({ data: { tokenHash: hash(token), userId: user.id, expiresAt } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt
  });
  return { id: user.id, phone: user.phone, name: user.name, role: user.role };
}

export async function getUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { tokenHash: hash(token) }, include: { user: true } });
  if (!s || s.expiresAt < new Date()) return null;
  return { id: s.user.id, phone: s.user.phone, name: s.user.name, role: s.user.role };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hash(token) } });
  jar.delete(COOKIE);
}

/** For pages: send visitors to log in and come back. */
export async function requireUser(next: string): Promise<CurrentUser> {
  const u = await getUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}

export const STAFF_ROLES: Role[] = ['ADMIN', 'DISPATCHER', 'FINANCE'];

/** For server actions: throws unless the user has one of the roles. */
export async function requireRole(roles: Role[]): Promise<CurrentUser> {
  const u = await getUser();
  if (!u || !roles.includes(u.role)) throw new Error('You do not have permission to do that.');
  return u;
}
