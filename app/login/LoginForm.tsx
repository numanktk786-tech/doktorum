'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { requestCodeAction, verifyCodeAction } from '@/app/actions';

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState<string | undefined>();
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  return (
    <form
      className="card"
      style={{ maxWidth: 480 }}
      onSubmit={e => {
        e.preventDefault();
        setError('');
        start(async () => {
          if (!sent) {
            const r = await requestCodeAction(phone);
            if (!r.ok) return setError(r.error);
            setSent(true);
            setDevCode(r.devCode);
          } else {
            const r = await verifyCodeAction(phone, code.trim(), name);
            if (!r.ok) return setError(r.error);
            router.push(next);
            router.refresh();
          }
        });
      }}
    >
      {!sent ? (
        <div className="field">
          <label htmlFor="phone">Mobile number</label>
          <input id="phone" inputMode="numeric" autoComplete="tel" placeholder="03XXXXXXXXX" required value={phone} onChange={e => setPhone(e.target.value)} />
        </div>
      ) : (
        <>
          <p className="meta">We sent a 6-digit code to {phone}. It expires in 5 minutes. <button type="button" className="link" onClick={() => { setSent(false); setCode(''); setDevCode(undefined); }}>Change number</button></p>
          {devCode && <p className="notice">Development mode: your code is <b>{devCode}</b>.</p>}
          <div className="field">
            <label htmlFor="code">6-digit code</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={e => setCode(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="name">Your name</label>
            <input id="name" autoComplete="name" maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="As it should appear on bookings" />
          </div>
        </>
      )}
      {error && <p className="err" role="alert">{error}</p>}
      <button type="submit" disabled={pending}>{pending ? 'Please wait…' : sent ? 'Verify and log in' : 'Send code'}</button>
    </form>
  );
}
