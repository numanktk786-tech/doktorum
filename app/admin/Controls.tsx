'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { assignStaffAction, complaintAssignAction, complaintResolveAction, reviewProviderAction } from './actions';
import type { Result } from '../actions';

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const run = (fn: () => Promise<Result>) => start(async () => { setError(''); const r = await fn(); if (r.ok) router.refresh(); else setError(r.error); });
  return { pending, error, run };
}

export function AssignStaff({ refId, staff, current }: { refId: string; staff: { id: string; name: string; type: string }[]; current?: string | null }) {
  const [id, setId] = useState(current ?? '');
  const { pending, error, run } = useRun();
  return (
    <span className="stack-sm" style={{ display: 'block' }}>
      <span className="row">
        <select aria-label="Staff" value={id} onChange={e => setId(e.target.value)} style={{ width: 'auto', minHeight: 36 }}>
          <option value="">Choose staff…</option>
          {staff.map(s => <option key={s.id} value={s.id}>{s.name} ({s.type.toLowerCase().replace('_', ' ')})</option>)}
        </select>
        <button type="button" className="small" disabled={!id || pending} onClick={() => run(() => assignStaffAction(refId, id))}>{current ? 'Reassign' : 'Assign'}</button>
      </span>
      {error && <span className="err" style={{ display: 'block' }}>{error}</span>}
    </span>
  );
}

export function ReviewProvider({ id }: { id: string }) {
  const [note, setNote] = useState('');
  const { pending, error, run } = useRun();
  return (
    <span className="stack-sm" style={{ display: 'block', minWidth: 220 }}>
      <textarea aria-label="Review note" placeholder="What you checked: PM&DC lookup, documents seen, interview…" value={note} onChange={e => setNote(e.target.value)} style={{ minHeight: 70 }} />
      <span className="row">
        <button type="button" className="small" disabled={pending} onClick={() => run(() => reviewProviderAction(id, 'VERIFIED', note))}>Verify</button>
        <button type="button" className="small ghost" disabled={pending} onClick={() => run(() => reviewProviderAction(id, 'REJECTED', note))}>Reject</button>
      </span>
      {error && <span className="err" style={{ display: 'block' }}>{error}</span>}
    </span>
  );
}

export function ComplaintControls({ id, status }: { id: string; status: string }) {
  const [assignee, setAssignee] = useState('');
  const [resolution, setResolution] = useState('');
  const { pending, error, run } = useRun();
  if (status === 'RESOLVED') return null;
  return (
    <span className="stack-sm" style={{ display: 'block', minWidth: 220 }}>
      {status === 'OPEN' ? (
        <span className="row">
          <select aria-label="Assign to" value={assignee} onChange={e => setAssignee(e.target.value)} style={{ width: 'auto', minHeight: 36 }}>
            <option value="">Assign to…</option>
            {['Support agent', 'Operations lead', 'Clinical governance lead', 'Finance'].map(a => <option key={a}>{a}</option>)}
          </select>
          <button type="button" className="small" disabled={!assignee || pending} onClick={() => run(() => complaintAssignAction(id, assignee))}>Assign</button>
        </span>
      ) : (
        <>
          <textarea aria-label="Resolution" placeholder="How it was resolved" value={resolution} onChange={e => setResolution(e.target.value)} style={{ minHeight: 70 }} />
          <button type="button" className="small" disabled={pending} onClick={() => run(() => complaintResolveAction(id, resolution))}>Resolve</button>
        </>
      )}
      {error && <span className="err" style={{ display: 'block' }}>{error}</span>}
    </span>
  );
}
