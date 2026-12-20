import { normalisePhone } from './rules';

/**
 * The admin lists from Vercel, read forgivingly: entries may be separated by commas, semicolons or
 * spaces, wrapped in quotes, and numbers may be written as +92 300 1234567, 92300…, 0300-1234567.
 */
export function adminList(name: 'ADMIN_PHONES' | 'ADMIN_EMAILS', raw = process.env[name] || ''): string[] {
  const parts = raw.replace(/["'`]/g, ' ').split(name === 'ADMIN_EMAILS' ? /[,;\s]+/ : /[,;]+/).map(s => s.trim()).filter(Boolean);
  return name === 'ADMIN_EMAILS' ? parts.map(s => s.toLowerCase()) : parts.map(normalisePhone);
}
