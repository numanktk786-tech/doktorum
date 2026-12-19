import { STATUS_LABEL } from '@/lib/rules';

export function StatusBadge({ status }: { status: string }) {
  const cls = /CANCELLED|NO_SHOW|REJECTED/.test(status) ? 'bad' : /COMPLETED|DELIVERED|VERIFIED|PAID|RESOLVED|REFUNDED/.test(status) ? 'ok' : status === 'REPORT_READY' ? 'acc' : 'warn';
  const label = STATUS_LABEL[status] ?? status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, ' ');
  return <span className={`badge ${cls}`}>{label}</span>;
}

export function PageHead({ title, lead }: { title: string; lead?: string }) {
  return (
    <section className="phead band">
      <div className="wrap">
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
      </div>
    </section>
  );
}

export function Track({ flow, status }: { flow: readonly string[]; status: string }) {
  const idx = flow.indexOf(status);
  if (idx < 0) return null;
  return (
    <ul className="track">
      {flow.map((s, i) => (
        <li key={s} className={i <= idx ? 'done' : ''}>{STATUS_LABEL[s]}</li>
      ))}
    </ul>
  );
}

export const Icon = {
  doctor: (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M9 4v8a6 6 0 0 0 12 0V4" /><path d="M15 18v3a6 6 0 0 0 12 0v-3" /><circle cx="27" cy="15" r="2.5" /></svg>
  ),
  nursing: (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><path d="M4 15 16 5l12 10v13H4Z" /><path d="M14 14h4v4h4v4h-4v4h-4v-4h-4v-4h4Z" /></svg>
  ),
  lab: (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 4h8M13 4v9L6 25a2 2 0 0 0 2 3h16a2 2 0 0 0 2-3l-7-12V4" /><path d="M9 20h14" /></svg>
  ),
  empty: (
    <svg viewBox="0 0 80 80" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><rect x="14" y="16" width="52" height="52" rx="8" /><path d="M14 30h52M28 10v12M52 10v12" /></svg>
  )
};
