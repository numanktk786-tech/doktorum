'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { logoutAction, setLangAction, type Result } from '@/app/actions';

export function MenuToggle() {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className="ghost"
      id="menuBtn"
      aria-expanded={open}
      aria-controls="nav"
      onClick={() => {
        const n = document.getElementById('nav');
        n?.classList.toggle('open');
        setOpen(!!n?.classList.contains('open'));
      }}
    >
      Menu
    </button>
  );
}

export function LangToggle({ lang, label }: { lang: 'en' | 'ur'; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="ghost" disabled={pending} onClick={() => start(() => setLangAction(lang === 'en' ? 'ur' : 'en'))}>
      {label}
    </button>
  );
}

export function LogoutButton({ label }: { label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => { await logoutAction(); router.push('/'); router.refresh(); })}>
      {label}
    </button>
  );
}

/** Runs a server action from a button, optionally after an in-page confirmation, then refreshes. */
export function ActionButton({ run, children, confirm, className, done }: {
  run: () => Promise<Result>;
  children: ReactNode;
  confirm?: ReactNode;
  className?: string;
  done?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const go = () =>
    start(async () => {
      const r = await run();
      setAsking(false);
      setMsg(r.ok ? (done ? { ok: true, text: done } : null) : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });
  return (
    <span className="stack-sm" style={{ display: 'inline-block' }}>
      {asking ? (
        <span className="notice" style={{ display: 'block' }}>
          {confirm}
          <span className="row" style={{ marginTop: 10 }}>
            <button type="button" className="small ghost" onClick={() => setAsking(false)} disabled={pending}>Go back</button>
            <button type="button" className="small" onClick={go} disabled={pending}>{pending ? 'Working…' : 'Yes, continue'}</button>
          </span>
        </span>
      ) : (
        <button type="button" className={className ?? 'small'} disabled={pending} onClick={() => (confirm ? setAsking(true) : go())}>
          {pending ? 'Working…' : children}
        </button>
      )}
      {msg && <span className={msg.ok ? 'okmsg' : 'err'} role="status" style={{ display: 'block' }}>{msg.text}</span>}
    </span>
  );
}

/** A form bound to a server action that takes FormData; shows the result and refreshes. */
export function ActionForm({ action, children, className, done, reset = true }: {
  action: (f: FormData) => Promise<Result<{ ref?: string }>>;
  children: ReactNode;
  className?: string;
  done?: string;
  reset?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className={className}
      onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        start(async () => {
          const r = await action(data);
          if (r.ok) {
            setMsg(done ? { ok: true, text: done.replace('{ref}', ('ref' in r && r.ref) || '') } : null);
            if (reset) form.reset();
            router.refresh();
          } else setMsg({ ok: false, text: r.error });
        });
      }}
    >
      <fieldset disabled={pending} style={{ border: 0, padding: 0, margin: 0, display: 'contents' }}>{children}</fieldset>
      {msg && <p className={msg.ok ? 'okmsg' : 'err'} role="status">{msg.text}</p>}
    </form>
  );
}
