import { notFound } from 'next/navigation';
import { requireUser, STAFF_ROLES } from '@/lib/auth';
import { PageHead } from '@/components/ui';
import { AdminNav } from './AdminNav';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/admin');
  if (!STAFF_ROLES.includes(user.role)) notFound();
  const links: [string, string][] = [['/admin', 'Overview']];
  if (user.role !== 'FINANCE') links.push(['/admin/bookings', 'Bookings and dispatch'], ['/admin/lab', 'Lab samples'], ['/admin/complaints', 'Complaints']);
  if (user.role !== 'DISPATCHER') links.push(['/admin/payments', 'Payments']);
  if (user.role === 'ADMIN') links.push(['/admin/providers', 'Provider verification'], ['/admin/hospitals', 'Hospitals'], ['/admin/settings', 'Services and settings'], ['/admin/audit', 'Audit log']);
  links.push(['/admin/guide', 'How to use']);
  return (
    <>
      <PageHead title="Operations" lead={`Signed in as ${user.name || user.phone} · ${user.role.toLowerCase()}`} />
      <section className="band"><div className="wrap"><AdminNav links={links} />{children}</div></section>
    </>
  );
}
