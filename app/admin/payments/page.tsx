import { db } from '@/lib/db';
import { markRefundedAction, reconcilePaymentAction } from '../actions';
import { ActionButton, ActionForm } from '@/components/client';
import { StatusBadge } from '@/components/ui';
import { bookingRef, fmtDate, PAY_LABEL, rs } from '@/lib/rules';
import { pageRole } from '../guard';

export default async function AdminPayments() {
  await pageRole(['ADMIN', 'FINANCE'], '/admin/payments');
  // Finance sees money fields only: no notes, addresses or reports.
  const rows = await db.booking.findMany({
    where: { OR: [{ payStatus: { in: ['PENDING', 'REFUND_PENDING'] }, status: { not: 'CANCELLED' } }, { payStatus: 'REFUND_PENDING' }] },
    orderBy: { startsAt: 'asc' }, take: 300,
    select: { id: true, number: true, patientName: true, startsAt: true, payMethod: true, payStatus: true, total: true, refundAmount: true, status: true }
  });
  return (
    <>
      <p className="meta">A payment is marked paid only here, after checking the receipt or statement, or by a signed confirmation from the payment provider.</p>
      <div className="scroll">
        <table className="data stack">
          <thead><tr><th>Ref</th><th>Patient</th><th>Visit</th><th>Method</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="meta">Nothing awaiting payment or refund.</td></tr>}
            {rows.map(b => {
              const ref = bookingRef(b.number);
              return (
                <tr key={b.id}>
                  <td>{ref}</td>
                  <td>{b.patientName}</td>
                  <td>{fmtDate(b.startsAt)}<br /><StatusBadge status={b.status} /></td>
                  <td>{PAY_LABEL[b.payMethod]}</td>
                  <td>{rs(b.total)}{b.refundAmount ? <><br /><span className="meta">Refund {rs(b.refundAmount)}</span></> : null}</td>
                  <td><StatusBadge status={b.payStatus} /></td>
                  <td>
                    {b.payStatus === 'PENDING' && (
                      <ActionForm action={reconcilePaymentAction} className="inline" done="Marked paid.">
                        <input type="hidden" name="ref" value={ref} />
                        <input name="evidence" aria-label="Receipt or transaction reference" placeholder="Receipt / transaction ref" required />
                        <button type="submit" className="small">Confirm paid</button>
                      </ActionForm>
                    )}
                    {b.payStatus === 'REFUND_PENDING' && <ActionButton run={markRefundedAction.bind(null, ref)} confirm={<>Confirm the refund of {rs(b.refundAmount ?? 0)} has been sent?</>}>Mark refunded</ActionButton>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
