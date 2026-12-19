'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createBookingAction } from '@/app/actions';
import type { PublicDoctor } from '@/lib/queries';
import {
  addDays, doctorLines, feeFor, fmtDate, fmtTime, labLines, MODE_LABEL, PAY_LABEL, PAY_NOTE, pktInstant, rs, sum, WINDOWS,
  type Line, type Mode, type PayMethod
} from '@/lib/rules';

type Kind = 'DOCTOR' | 'NURSING' | 'LAB';
type Item = { id: string; name: string; description: string; price: number; needsFast: boolean };
type Props = {
  open: Record<Kind, boolean>;
  doctors: PublicDoctor[];
  nursing: Item[];
  tests: Item[];
  areas: string[];
  family: { id: string; name: string; relation: string }[];
  loggedIn: boolean;
  userName: string | null;
  today: string;
  cfg: { homeSurcharge: number; collectionFee: number; cancelFreeHours: number; cancelLatePercent: number; bookingDaysAhead: number };
  initial: { kind?: string; doctor?: string; item?: string; area?: string };
};

type State = {
  kind: Kind; step: number; doctorId: string; mode: Mode | ''; date: string; startsAt: string; windowIndex: number | null;
  itemIds: string[]; area: string; address: string; patient: string; patientName: string; notes: string; pay: PayMethod; consent: boolean;
};
const KEY = 'doktorum-booking-draft';
const KIND_LABEL: Record<Kind, string> = { DOCTOR: 'Doctor consultation', NURSING: 'Home nursing', LAB: 'Home sample collection' };

export function Wizard(p: Props) {
  const router = useRouter();
  const firstKind = (['DOCTOR', 'NURSING', 'LAB'] as Kind[]).find(k => k === p.initial.kind && p.open[k]) ?? (['DOCTOR', 'NURSING', 'LAB'] as Kind[]).find(k => p.open[k]) ?? 'DOCTOR';
  const blank = (kind: Kind): State => ({
    kind, step: 1, doctorId: '', mode: '', date: '', startsAt: '', windowIndex: null, itemIds: [], area: p.initial.area && p.areas.includes(p.initial.area) ? p.initial.area : '',
    address: '', patient: 'self', patientName: '', notes: '', pay: 'CASH', consent: false
  });
  const [s, setS] = useState<State>(() => {
    const st = blank(firstKind);
    const doc = p.doctors.find(d => d.id === p.initial.doctor);
    if (firstKind === 'DOCTOR' && doc) Object.assign(st, { doctorId: doc.id, mode: doc.modes[0] });
    const pool = firstKind === 'NURSING' ? p.nursing : firstKind === 'LAB' ? p.tests : [];
    if (p.initial.item && pool.some(i => i.id === p.initial.item)) st.itemIds = [p.initial.item];
    return st;
  });
  const set = (patch: Partial<State>) => setS(prev => ({ ...prev, ...patch }));
  const [slots, setSlots] = useState<{ startsAt: string; taken: boolean }[] | null>(null);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  // Restore a draft saved before the login redirect.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw && p.loggedIn) {
        sessionStorage.removeItem(KEY);
        setS(JSON.parse(raw));
      }
    } catch { /* storage unavailable */ }
  }, [p.loggedIn]);

  const doctor = p.doctors.find(d => d.id === s.doctorId);
  const days = useMemo(() => Array.from({ length: p.cfg.bookingDaysAhead }, (_, i) => addDays(p.today, i)), [p.today, p.cfg.bookingDaysAhead]);

  useEffect(() => {
    if (s.kind !== 'DOCTOR' || !s.doctorId || !s.date) return setSlots(null);
    let live = true;
    setSlots(null);
    fetch(`/api/slots?providerId=${encodeURIComponent(s.doctorId)}&date=${s.date}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(j => live && setSlots(j.slots ?? []))
      .catch(() => live && setSlots([]));
    return () => { live = false; };
  }, [s.kind, s.doctorId, s.date]);

  const lines: Line[] = useMemo(() => {
    try {
      if (s.kind === 'DOCTOR') return doctor && s.mode ? doctorLines(doctor, s.mode, p.cfg) : [];
      if (s.kind === 'NURSING') return p.nursing.filter(n => s.itemIds.includes(n.id)).map(n => ({ label: n.name, amount: n.price }));
      const chosen = p.tests.filter(t => s.itemIds.includes(t.id));
      return chosen.length ? labLines(chosen, p.cfg) : [];
    } catch { return []; }
  }, [s.kind, s.mode, s.itemIds, doctor, p.cfg, p.nursing, p.tests]);

  const needsAddress = s.kind !== 'DOCTOR' || s.mode === 'HOME';
  const when = s.kind === 'DOCTOR' ? (s.startsAt ? `${fmtDate(new Date(s.startsAt))}, ${fmtTime(new Date(s.startsAt))}` : '')
    : s.date && s.windowIndex !== null ? `${fmtDate(pktInstant(s.date, 12))}, ${WINDOWS[s.windowIndex][0]}:00–${WINDOWS[s.windowIndex][1]}:00` : '';
  const title = s.kind === 'DOCTOR' ? (doctor ? `${s.mode ? MODE_LABEL[s.mode] : 'Consultation'} with ${doctor.name}` : 'Doctor consultation')
    : s.kind === 'NURSING' ? (p.nursing.find(n => n.id === s.itemIds[0])?.name ?? 'Home nursing') : `Home sample collection${s.itemIds.length ? ` (${s.itemIds.length} test${s.itemIds.length > 1 ? 's' : ''})` : ''}`;

  const next = () => {
    setError('');
    if (s.step === 1) {
      if (s.kind === 'DOCTOR' && (!doctor || !s.mode)) return setError('Choose a doctor and a consultation type.');
      if (s.kind !== 'DOCTOR' && !s.itemIds.length) return setError(s.kind === 'LAB' ? 'Choose at least one test.' : 'Choose a nursing service.');
      const firstDay = s.kind === 'DOCTOR' ? days[0] : days[1] ?? days[0];
      return set({ step: 2, date: s.date || firstDay, startsAt: '', windowIndex: null });
    }
    if (s.step === 2) {
      if (s.kind === 'DOCTOR' ? !s.startsAt : s.windowIndex === null) return setError('Choose a time.');
      return set({ step: 3 });
    }
    if (s.step === 3) {
      if (needsAddress && (!s.area || s.address.trim().length < 5)) return setError('Choose your sector and enter your address.');
      if (s.patient === 'other' && s.patientName.trim().length < 2) return setError("Enter the patient's name.");
      return set({ step: 4 });
    }
  };

  const confirm = () => {
    setError('');
    if (!s.consent) return setError('Please accept the consent statement.');
    if (!p.loggedIn) {
      try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
      router.push('/login?next=/book');
      return;
    }
    start(async () => {
      const r = await createBookingAction({
        kind: s.kind, providerId: s.doctorId || undefined, mode: s.mode || undefined, startsAt: s.startsAt || undefined,
        date: s.kind === 'DOCTOR' ? undefined : s.date, windowIndex: s.windowIndex ?? undefined, catalogIds: s.itemIds,
        area: needsAddress ? s.area : undefined, address: needsAddress ? s.address : undefined, patient: s.patient,
        patientName: s.patientName, notes: s.notes, payMethod: s.pay, consent: true
      });
      if (r.ok) router.push(`/bookings/${r.ref}?new=1`);
      else {
        setError(r.error);
        if (/slot|time|window/i.test(r.error)) set({ step: 2, startsAt: '', windowIndex: null, date: s.date });
      }
    });
  };

  const steps = ['Service', 'Date and time', 'Details', 'Review and confirm'];
  const doctorAreas = doctor ? p.areas.filter(a => doctor.areas.includes(a)) : p.areas;

  return (
    <div className="wrap wizard">
      <div>
        <ol className="progress">{steps.map((label, i) => <li key={label} className={i + 1 === s.step ? 'on' : i + 1 < s.step ? 'done' : ''}>{label}</li>)}</ol>
        <div className="card" style={{ padding: 'clamp(18px,3vw,28px)' }}>
          {s.step === 1 && (
            <>
              <div className="tabs" role="tablist">
                {(['DOCTOR', 'NURSING', 'LAB'] as Kind[]).filter(k => p.open[k]).map(k => (
                  <button key={k} type="button" role="tab" aria-selected={s.kind === k} onClick={() => setS(blank(k))}>{KIND_LABEL[k]}</button>
                ))}
              </div>
              {!p.open[s.kind] && <p className="notice warn">This service is not bookable at the moment.</p>}
              {s.kind === 'DOCTOR' && (
                <>
                  <div className="field">
                    <label htmlFor="doc">Doctor</label>
                    <select id="doc" value={s.doctorId} onChange={e => { const d = p.doctors.find(x => x.id === e.target.value); set({ doctorId: e.target.value, mode: d?.modes[0] as Mode ?? '', date: '', startsAt: '' }); }}>
                      <option value="">Choose a doctor</option>
                      {p.doctors.map(d => <option key={d.id} value={d.id}>{d.name} — {d.specialty}</option>)}
                    </select>
                  </div>
                  {doctor && (
                    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                      <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Consultation type</legend>
                      {(doctor.modes as Mode[]).map(m => (
                        <label className="opt" key={m}>
                          <input type="radio" name="mode" checked={s.mode === m} onChange={() => set({ mode: m })} />
                          <span>{MODE_LABEL[m]} — {rs(feeFor(doctor, m) ?? 0)}
                            <small>{m === 'HOME' ? `+ ${rs(p.cfg.homeSurcharge)} travel surcharge` : m === 'REMOTE' ? 'The doctor calls you at the booked time.' : doctor.clinicAddress}</small>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  )}
                </>
              )}
              {s.kind === 'NURSING' && (
                <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Nursing service</legend>
                  {p.nursing.map(n => (
                    <label className="opt" key={n.id}>
                      <input type="radio" name="svc" checked={s.itemIds[0] === n.id} onChange={() => set({ itemIds: [n.id] })} />
                      <span>{n.name} — {rs(n.price)}<small>{n.description}</small></span>
                    </label>
                  ))}
                </fieldset>
              )}
              {s.kind === 'LAB' && (
                <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Tests (choose one or more)</legend>
                  {p.tests.map(t => (
                    <label className="opt" key={t.id}>
                      <input type="checkbox" checked={s.itemIds.includes(t.id)} onChange={e => set({ itemIds: e.target.checked ? [...s.itemIds, t.id] : s.itemIds.filter(x => x !== t.id) })} />
                      <span>{t.name} — {rs(t.price)}<small>{t.description}</small></span>
                    </label>
                  ))}
                </fieldset>
              )}
            </>
          )}

          {s.step === 2 && (
            <>
              <div className="field">
                <label>Date</label>
                <div className="chips">
                  {days.map(d => <button key={d} type="button" className="slot" aria-pressed={s.date === d} onClick={() => set({ date: d, startsAt: '', windowIndex: null })}>{fmtDate(pktInstant(d, 12))}</button>)}
                </div>
              </div>
              <div className="field">
                <label>{s.kind === 'DOCTOR' ? 'Time' : 'Arrival window'}</label>
                {s.kind === 'DOCTOR' ? (
                  slots === null ? <p className="meta">Loading times…</p>
                    : slots.length === 0 ? <p className="meta">The doctor has no times on this day. Choose another date.</p>
                      : <div className="chips">{slots.map(x => (
                        <button key={x.startsAt} type="button" className="slot" aria-pressed={s.startsAt === x.startsAt} disabled={x.taken} aria-label={x.taken ? `${fmtTime(new Date(x.startsAt))} taken` : undefined} onClick={() => set({ startsAt: x.startsAt })}>{fmtTime(new Date(x.startsAt))}</button>
                      ))}</div>
                ) : (
                  <>
                    <div className="chips">
                      {WINDOWS.map(([a, b], i) => {
                        const past = pktInstant(s.date, a).getTime() - Date.now() < 3600_000;
                        return <button key={a} type="button" className="slot" disabled={past} aria-pressed={s.windowIndex === i} onClick={() => set({ windowIndex: i })}>{`${a}:00–${b}:00`}</button>;
                      })}
                    </div>
                    <p className="meta" style={{ marginTop: 8 }}>We assign a staff member and send you their name by SMS before the visit.</p>
                  </>
                )}
              </div>
              {s.kind === 'LAB' && p.tests.some(t => s.itemIds.includes(t.id) && t.needsFast) && <p className="notice">One or more tests need fasting. An early-morning window is best.</p>}
            </>
          )}

          {s.step === 3 && (
            <>
              {needsAddress && (
                <div className="grid2">
                  <div className="field">
                    <label htmlFor="area">Sector</label>
                    <select id="area" value={s.area} onChange={e => set({ area: e.target.value })}>
                      <option value="">Choose your sector</option>
                      {(s.kind === 'DOCTOR' ? doctorAreas : p.areas).map(a => <option key={a}>{a}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="addr">House, street and landmark</label>
                    <input id="addr" value={s.address} maxLength={200} onChange={e => set({ address: e.target.value })} placeholder="House 12, Street 34, near the park" />
                  </div>
                </div>
              )}
              <div className="field">
                <label htmlFor="who">Who is the patient?</label>
                <select id="who" value={s.patient} onChange={e => set({ patient: e.target.value })}>
                  <option value="self">{p.userName ? `Myself (${p.userName})` : 'Myself'}</option>
                  {p.family.map(f => <option key={f.id} value={`family:${f.id}`}>{f.name} ({f.relation})</option>)}
                  <option value="other">Someone else</option>
                </select>
              </div>
              {s.patient === 'other' && (
                <div className="field"><label htmlFor="pname">Patient&apos;s full name</label><input id="pname" value={s.patientName} maxLength={80} onChange={e => set({ patientName: e.target.value })} /></div>
              )}
              <div className="field">
                <label htmlFor="notes">Symptoms or notes (optional)</label>
                <textarea id="notes" value={s.notes} maxLength={1000} onChange={e => set({ notes: e.target.value })} />
              </div>
              <p className="notice warn">If symptoms are severe or sudden, such as chest pain, difficulty breathing or fainting, do not book: call Rescue 1122 or Edhi 115.</p>
            </>
          )}

          {s.step === 4 && (
            <>
              <h3>How would you like to pay?</h3>
              {(Object.keys(PAY_LABEL) as PayMethod[]).map(k => (
                <label className="opt" key={k}>
                  <input type="radio" name="pay" checked={s.pay === k} onChange={() => set({ pay: k })} />
                  <span>{PAY_LABEL[k]}<small>{PAY_NOTE[k]}</small></span>
                </label>
              ))}
              <h3 style={{ marginTop: 20 }}>Cancellation policy</h3>
              <p className="meta">Free cancellation or rescheduling up to {p.cfg.cancelFreeHours} hours before the visit. Later cancellations are charged {p.cfg.cancelLatePercent}% of the total.</p>
              <label className="opt">
                <input type="checkbox" checked={s.consent} onChange={e => set({ consent: e.target.checked })} />
                <span>I agree to the terms and consent to DOKTORUM sharing my booking details with the assigned provider for this visit.</span>
              </label>
              {!p.loggedIn && <p className="notice">You will log in with your mobile number before the booking is confirmed.</p>}
            </>
          )}

          {error && <p className="err" role="alert">{error}</p>}
          <div className="between" style={{ marginTop: 16 }}>
            {s.step > 1 ? <button type="button" className="ghost" onClick={() => { setError(''); set({ step: s.step - 1 }); }}>Back</button> : <span />}
            {s.step < 4
              ? <button type="button" onClick={next} disabled={!p.open[s.kind]}>Continue</button>
              : <button type="button" onClick={confirm} disabled={pending}>{pending ? 'Confirming…' : p.loggedIn ? `Confirm booking · ${rs(sum(lines))}` : 'Log in to confirm'}</button>}
          </div>
        </div>
      </div>
      <aside className="card summary">
        <h3>Your booking</h3>
        <p className="meta">{title}{when && <><br />{when}</>}{needsAddress && s.area && <><br />Sector {s.area}</>}</p>
        {lines.length ? (
          <table className="lines"><tbody>
            {lines.map(l => <tr key={l.label}><td>{l.label}</td><td>{rs(l.amount)}</td></tr>)}
            <tr className="total"><td>Total</td><td>{rs(sum(lines))}</td></tr>
          </tbody></table>
        ) : <p className="meta">Charges appear here as you choose.</p>}
        <p className="meta" style={{ marginTop: 12 }}>The price is checked again when you confirm. Nothing is added afterwards.</p>
      </aside>
    </div>
  );
}
