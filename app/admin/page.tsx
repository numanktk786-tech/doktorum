import Link from 'next/link';
import { db } from '@/lib/db';
import { pageRole } from './guard';

export default async function Overview() {
  await pageRole(['ADMIN', 'DISPATCHER', 'FINANCE'], '/admin');
  const [open, unassigned, review, pending, refunds, complaints, areas, hospitals] = await Promise.all([
    db.booking.count({ where: { status: { notIn: ['COMPLETED', 'DELIVERED', 'CANCELLED', 'NO_SHOW'] } } }),
    db.booking.count({ where: { kind: { in: ['NURSING', 'LAB'] }, status: 'CONFIRMED' } }),
    db.provider.count({ where: { verification: 'UNDER_REVIEW' } }),
    db.booking.count({ where: { payStatus: 'PENDING', status: { not: 'CANCELLED' } } }),
    db.booking.count({ where: { payStatus: 'REFUND_PENDING' } }),
    db.complaint.count({ where: { status: { not: 'RESOLVED' } } }),
    db.area.count(),
    db.hospital.count()
  ]);
  const k: [number, string, string][] = [
    [open, 'Open bookings', '/admin/bookings'], [unassigned, 'Home visits awaiting staff', '/admin/bookings'], [review, 'Providers awaiting verification', '/admin/providers'],
    [pending, 'Payments awaiting confirmation', '/admin/payments'], [refunds, 'Refunds to pay', '/admin/payments'], [complaints, 'Open complaints', '/admin/complaints']
  ];
  const kpis = <div className="kpis">{k.map(([n, label, href]) => <Link key={label} href={href} style={{ textDecoration: 'none' }}><div><b>{n}</b><span>{label}</span></div></Link>)}</div>;
  const needsSetup = areas === 0 || hospitals === 0;
  return <>{needsSetup && <p className="notice warn">This database is new. Open <Link href="/admin/hospitals">Hospitals</Link> and use <b>Set up</b> to add the pilot sectors and Saeed International Hospital.</p>}{kpis}</>;
}
