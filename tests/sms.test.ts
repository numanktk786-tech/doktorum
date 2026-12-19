import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendTwilio, toE164 } from '../lib/sms';

test('Pakistani mobiles are converted to international format', () => {
  assert.equal(toE164('03001234567'), '+923001234567');
});

test('Twilio request: URL, auth, number and sender', async () => {
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'AC123', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: '+15005550006' });
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{}', { status: 201 }); }) as unknown as typeof fetch;
  await sendTwilio('03001234567', 'Hello', fake);
  assert.equal(calls.length, 1);
  const { url, init } = calls[0];
  assert.equal(url, 'https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json');
  assert.equal((init.headers as Record<string, string>).authorization, 'Basic ' + Buffer.from('AC123:tok').toString('base64'));
  const body = new URLSearchParams(String(init.body));
  assert.equal(body.get('To'), '+923001234567');
  assert.equal(body.get('From'), '+15005550006');
  assert.equal(body.get('Body'), 'Hello');
});

test('Twilio Messaging Service SID is sent as MessagingServiceSid', async () => {
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'AC123', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: 'MG999' });
  const bodies: URLSearchParams[] = [];
  const fake = (async (_u: string, init: RequestInit) => { bodies.push(new URLSearchParams(String(init.body))); return new Response('{}', { status: 201 }); }) as unknown as typeof fetch;
  await sendTwilio('03001234567', 'Hi', fake);
  assert.equal(bodies[0].get('MessagingServiceSid'), 'MG999');
  assert.equal(bodies[0].get('From'), null);
});

test('Twilio errors are reported with the Twilio message', async () => {
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'AC123', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: '+15005550006' });
  const fake = (async () => new Response(JSON.stringify({ code: 21608, message: 'Unverified number' }), { status: 400 })) as unknown as typeof fetch;
  await assert.rejects(sendTwilio('03001234567', 'Hi', fake), /Twilio 21608: Unverified number/);
});

test('missing Twilio settings give a clear error', async () => {
  delete process.env.TWILIO_AUTH_TOKEN;
  await assert.rejects(sendTwilio('03001234567', 'Hi', fetch), /Twilio is not configured/);
});
