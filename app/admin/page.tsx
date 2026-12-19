import Link from 'next/link';
import { db } from '@/lib/db';
import { pageRole } from './guard';

export default async function Overview() {
  await pageRole(['ADMIN', 'DISPATCHER', 'FINANCE'], '/admin');
  const [open, unassigned, review, pending, refunds, complaints] = await Promise.all([
    db.booking.count({ where: { status: { notIn: ['COMPLETED', 'DELIVERED', 'CANCELLED', 'NO_SHOW'] } } }),
    db.booking.count({ where: { kind: { in: ['NURSING', 'LAB'] }, status: 'CONFIRMED' } }),
    db.provider.count({ where: { verification: 'UNDER_REVIEW' } }),
    db.booking.count({ where: { payStatus: 'PENDING', status: { not: 'CANCELLED' } } }),
    db.booking.count({ where: { payStatus: 'REFUND_PENDING' } }),
    db.complaint.count({ where: { status: { not: 'RESOLVED' } } })
  ]);
  const k: [number, string, string][] = [
    [open, 'Open bookings', '/admin/bookings'], [unassigned, 'Home visits awaiting staff', '/admin/bookings'], [review, 'Providers awaiting verification', '/admin/providers'],
    [pending, 'Payments awaiting confirmation', '/admin/payments'], [refunds, 'Refunds to pay', '/admin/payments'], [complaints, 'Open complaints', '/admin/complaints']
  ];
  return <div className="kpis">{k.map(([n, label, href]) => <Link key={label} href={href} style={{ textDecoration: 'none' }}><div><b>{n}</b><span>{label}</span></div></Link>)}</div>;
}
