'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { cancelBookingAction, feedbackAction, rescheduleBookingAction } from '@/app/actions';
import { addDays, fmtDate, fmtTime, pktInstant, rs } from '@/lib/rules';
import { ActionButton } from '@/components/client';

export function CancelControl({ refId, fee }: { refId: string; fee: number }) {
  return (
    <ActionButton
      className="small ghost"
      run={() => cancelBookingAction(refId)}
      done="Booking cancelled."
      confirm={<>Cancel this booking? {fee ? <>A cancellation charge of <b>{rs(fee)}</b> applies because the visit is soon.</> : 'Cancellation is free.'}</>}
    >
      Cancel booking
    </ActionButton>
  );
}

export function RescheduleControl({ refId, providerId, today, days }: { refId: string; providerId: string; today: string; days: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [slots, setSlots] = useState<{ startsAt: string; taken: boolean }[] | null>(null);
  const [pick, setPick] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!open) return;
    let live = true;
    setSlots(null);
    fetch(`/api/slots?providerId=${providerId}&date=${date}`, { cache: 'no-store' }).then(r => r.json()).then(j => live && setSlots(j.slots ?? [])).catch(() => live && setSlots([]));
    return () => { live = false; };
  }, [open, date, providerId]);
  if (!open) return <button type="button" className="small ghost" onClick={() => setOpen(true)}>Reschedule</button>;
  return (
    <div className="notice" style={{ width: '100%' }}>
      <div className="field">
        <label>New date</label>
        <div className="chips">{Array.from({ length: days }, (_, i) => addDays(today, i)).map(d => <button key={d} type="button" className="slot" aria-pressed={d === date} onClick={() => { setDate(d); setPick(''); }}>{fmtDate(pktInstant(d, 12))}</button>)}</div>
      </div>
      <div className="field">
        <label>New time</label>
        {slots === null ? <p className="meta">Loading…</p> : slots.length === 0 ? <p className="meta">No times on this day.</p> : (
          <div className="chips">{slots.map(s => <button key={s.startsAt} type="button" className="slot" disabled={s.taken} aria-pressed={pick === s.startsAt} onClick={() => setPick(s.startsAt)}>{fmtTime(new Date(s.startsAt))}</button>)}</div>
        )}
      </div>
      {error && <p className="err">{error}</p>}
      <div className="row">
        <button type="button" className="small ghost" onClick={() => setOpen(false)}>Close</button>
        <button type="button" className="small" disabled={!pick || pending} onClick={() => start(async () => { const r = await rescheduleBookingAction(refId, pick); if (r.ok) { setOpen(false); router.refresh(); } else setError(r.error); })}>Move booking</button>
      </div>
    </div>
  );
}

export function FeedbackControl({ refId }: { refId: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  return (
    <form className="notice" onSubmit={e => { e.preventDefault(); start(async () => { const r = await feedbackAction(refId, rating, text); if (r.ok) router.refresh(); else setError(r.error); }); }}>
      <b>How was your visit?</b>
      <div className="chips" style={{ margin: '10px 0' }}>
        {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" className="slot" aria-pressed={rating === n} onClick={() => setRating(n)}>{n} ★</button>)}
      </div>
      <div className="field"><label htmlFor="fb">Comments (optional)</label><textarea id="fb" value={text} maxLength={1000} onChange={e => setText(e.target.value)} /></div>
      {error && <p className="err">{error}</p>}
      <button type="submit" className="small" disabled={pending}>Send feedback</button>
    </form>
  );
}
