import 'server-only';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Role } from '@prisma/client';
import { db } from './db';
import { sendSms } from './sms';
import { sendEmail } from './email';
import { adminList } from './admins';

const COOKIE = 'dk_session';
const SESSION_DAYS = 30;
const OTP_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_HOUR = 5;

export type CurrentUser = { id: string; phone: string | null; email: string | null; contactPhone: string | null; name: string | null; role: Role };

/** A login code goes to a verified mobile number or a verified email address. */
export type LoginTarget = { kind: 'phone'; value: string } | { kind: 'email'; value: string };

/** How staff screens and audit logs name a person. */
export const who = (u: { name: string | null; phone: string | null; email?: string | null }) => u.name || u.phone || u.email || 'Unknown';
/** The account's login (mobile number or email). */
export const loginId = (u: { phone: string | null; email?: string | null }) => u.phone || u.email || '';
/** The number to text booking updates to: the verified mobile, else the one an email user gave. */
export const reachPhone = (u: { phone: string | null; contactPhone?: string | null }) => u.phone || u.contactPhone || '';

const toUser = (u: CurrentUser): CurrentUser => ({ id: u.id, phone: u.phone, email: u.email, contactPhone: u.contactPhone, name: u.name, role: u.role });

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s === 'change-me') throw new Error('AUTH_SECRET must be set to a long random value');
  return s;
}
const hash = (value: string) => createHash('sha256').update(`${secret()}:${value}`).digest('hex');

export async function requestOtp(to: LoginTarget): Promise<{ devCode?: string }> {
  const target = to.value;
  const recent = await db.otpCode.count({ where: { target, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= OTP_MAX_PER_HOUR) throw new Error('Too many codes requested. Please try again in an hour.');
  const code = String(randomInt(100000, 1000000));
  await db.otpCode.create({ data: { target, codeHash: hash(`${target}:${code}`), expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000) } });
  try {
    if (to.kind === 'phone') await sendSms(target, `Your DOKTORUM code is ${code}. It expires in ${OTP_MINUTES} minutes. Do not share it.`);
    else await sendEmail(target, `Your DOKTORUM code is ${code}`,
      `Your DOKTORUM login code is ${code}.\n\nIt expires in ${OTP_MINUTES} minutes. Do not share it with anyone, including DOKTORUM staff.\n\nIf you did not try to log in, you can ignore this email.`);
  } catch (e) {
    console.error('Login code delivery failed', e);
    throw new Error(to.kind === 'phone'
      ? 'We could not send the code just now. Check the number and try again in a minute.'
      : 'We could not send the code just now. Check the email address and try again in a minute.');
  }
  return process.env.OTP_DEV_ECHO === 'true' && process.env.NODE_ENV !== 'production' ? { devCode: code } : {};
}

export async function verifyOtp(to: LoginTarget, code: string, name: string, contactPhone = ''): Promise<CurrentUser> {
  const target = to.value;
  const otp = await db.otpCode.findFirst({
    where: { target, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' }
  });
  if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) throw new Error('That code has expired. Request a new one.');
  // Admin rights come only from a verified login: ADMIN_PHONES for mobile, ADMIN_EMAILS for email.
  const isAdmin = to.kind === 'phone' ? adminList('ADMIN_PHONES').includes(target) : adminList('ADMIN_EMAILS').includes(target);
  const same = (x: string, y: string) => {
    const a = Buffer.from(x, 'hex'), b = Buffer.from(y, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const codeOk = /^\d{6}$/.test(code) && same(otp.codeHash, hash(`${target}:${code}`));
  // Break-glass: before SMS or email is connected, an admin listed above may enter ADMIN_LOGIN_KEY
  // instead of the code. Off unless the key is set, and only 16+ characters. Wrong keys use up the
  // same limited attempts as wrong codes.
  const clean = (v: string) => v.trim().replace(/^["'`]+|["'`]+$/g, '').trim();
  const key = clean(process.env.ADMIN_LOGIN_KEY || '');
  const typedKey = clean(code);
  const keyOn = key.length >= 16;
  const keyOk = !codeOk && isAdmin && keyOn && same(hash(key), hash(typedKey));
  if (!codeOk && !keyOk) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    if (/^\d{6}$/.test(code)) throw new Error('That code is not correct.');
    // Someone tried an admin key. Say which part is wrong so the site owner can fix it in Vercel.
    if (!keyOn) throw new Error('Admin key login is not switched on yet. In Vercel, add ADMIN_LOGIN_KEY (16 or more characters) to the doktorum project, then Redeploy and try again.');
    throw new Error(`Admin key not accepted. Check that ${to.kind === 'phone' ? 'this number is in ADMIN_PHONES' : 'this email is in ADMIN_EMAILS'} in Vercel and that the key matches ADMIN_LOGIN_KEY exactly (capital letters count). After changing either, Redeploy.`);
  }

  const where = to.kind === 'phone' ? { phone: target } : { email: target };
  const existing = await db.user.findUnique({ where });
  if (!existing && to.kind === 'email' && !contactPhone) {
    // Keep the code usable so the person can add their number and try again.
    throw new Error('Enter your mobile number so we can send you booking updates.');
  }
  await db.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
  const user = existing
    ? await db.user.update({ where, data: { name: name || existing.name, ...(isAdmin ? { role: 'ADMIN' } : {}) } })
    : await db.user.create({
        data: {
          ...where,
          ...(to.kind === 'email' ? { contactPhone } : {}),
          name: name || null,
          role: isAdmin ? 'ADMIN' : 'PATIENT',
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
  return toUser(user);
}

export async function getUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { tokenHash: hash(token) }, include: { user: true } });
  if (!s || s.expiresAt < new Date()) return null;
  return toUser(s.user);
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
