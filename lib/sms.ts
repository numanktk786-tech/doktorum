import 'server-only';

/**
 * SMS delivery. "console" logs messages (development). "http" posts JSON to a gateway:
 * { to, from, text } with "Authorization: Bearer <SMS_API_KEY>". Adapt sendHttp() to your
 * provider's API once one is contracted.
 */
export async function sendSms(to: string, text: string): Promise<void> {
  const provider = process.env.SMS_PROVIDER || 'console';
  if (provider === 'console') {
    console.log(`[sms] to ${to}: ${text}`);
    return;
  }
  if (provider === 'http') return sendHttp(to, text);
  throw new Error(`Unknown SMS_PROVIDER "${provider}"`);
}

async function sendHttp(to: string, text: string) {
  const url = process.env.SMS_API_URL;
  if (!url) throw new Error('SMS_API_URL is not set');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.SMS_API_KEY ?? ''}` },
    body: JSON.stringify({ to: '+92' + to.slice(1), from: process.env.SMS_SENDER_ID || 'DOKTORUM', text })
  });
  if (!res.ok) throw new Error(`SMS gateway returned ${res.status}`);
}
