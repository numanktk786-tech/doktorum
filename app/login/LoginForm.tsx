'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { requestCodeAction, verifyCodeAction } from '@/app/actions';

type Kind = 'phone' | 'email';

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>('phone');
  const [target, setTarget] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [sent, setSent] = useState(false);
  const [useKey, setUseKey] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [devCode, setDevCode] = useState<string | undefined>();
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  const choose = (k: Kind) => {
    if (k === kind) return;
    setKind(k); setTarget(''); setError(''); setSent(false); setCode(''); setDevCode(undefined);
  };

  return (
    <form
      className="card"
      style={{ maxWidth: 480 }}
      onSubmit={e => {
        e.preventDefault();
        setError('');
        start(async () => {
          if (!sent) {
            const r = await requestCodeAction(kind, target);
            if (!r.ok) return setError(r.error);
            setSent(true);
            setDevCode(r.devCode);
          } else {
            const r = await verifyCodeAction(kind, target, code.trim(), name, contact);
            if (!r.ok) return setError(r.error);
            router.push(next);
            router.refresh();
          }
        });
      }}
    >
      {!sent ? (
        <>
          <div className="seg" role="radiogroup" aria-label="Log in with">
            <button type="button" role="radio" aria-checked={kind === 'phone'} className={kind === 'phone' ? 'on' : ''} onClick={() => choose('phone')}>Mobile</button>
            <button type="button" role="radio" aria-checked={kind === 'email'} className={kind === 'email' ? 'on' : ''} onClick={() => choose('email')}>Email</button>
          </div>
          {kind === 'phone' ? (
            <div className="field">
              <label htmlFor="phone">Mobile number</label>
              <input id="phone" key="phone" inputMode="numeric" autoComplete="tel" placeholder="03XXXXXXXXX" required value={target} onChange={e => setTarget(e.target.value)} />
            </div>
          ) : (
            <div className="field">
              <label htmlFor="email">Email address</label>
              <input id="email" key="email" type="email" inputMode="email" autoComplete="email" placeholder="name@gmail.com" required value={target} onChange={e => setTarget(e.target.value)} />
            </div>
          )}
        </>
      ) : (
        <>
          <p className="meta">
            We sent a 6-digit code to {target}{kind === 'email' ? '. Check your inbox and spam folder' : ''}. It expires in 5 minutes.{' '}
            <button type="button" className="link" onClick={() => { setSent(false); setCode(''); setDevCode(undefined); }}>{kind === 'email' ? 'Change email' : 'Change number'}</button>
          </p>
          {devCode && <p className="notice">Development mode: your code is <b>{devCode}</b>.</p>}
          {useKey ? (
            <div className="field">
              <label htmlFor="code">Admin key</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input id="code" key="key" type={showKey ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={code} onChange={e => setCode(e.target.value)} />
                <button type="button" className="small ghost" style={{ flex: 'none' }} onClick={() => setShowKey(v => !v)}>{showKey ? 'Hide' : 'Show'}</button>
              </div>
              <p className="meta">The ADMIN_LOGIN_KEY saved in Vercel. Works only for admin numbers and emails. <button type="button" className="link" onClick={() => { setUseKey(false); setCode(''); }}>Use the code instead</button></p>
            </div>
          ) : (
            <div className="field">
              <label htmlFor="code">6-digit code</label>
              <input id="code" key="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={e => setCode(e.target.value)} />
              <p className="meta"><button type="button" className="link" onClick={() => { setUseKey(true); setCode(''); }}>Admin? Use your admin key</button></p>
            </div>
          )}
          <div className="field">
            <label htmlFor="name">Your name</label>
            <input id="name" autoComplete="name" maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="As it should appear on bookings" />
          </div>
          {kind === 'email' && (
            <div className="field">
              <label htmlFor="contact">Mobile number for booking updates</label>
              <input id="contact" inputMode="numeric" autoComplete="tel" placeholder="03XXXXXXXXX" value={contact} onChange={e => setContact(e.target.value)} />
              <p className="meta">Needed the first time you log in with this email. Our team uses it to reach you about your visits.</p>
            </div>
          )}
        </>
      )}
      {error && <p className="err" role="alert">{error}</p>}
      <button type="submit" disabled={pending}>{pending ? 'Please wait…' : sent ? 'Verify and log in' : 'Send code'}</button>
    </form>
  );
}
